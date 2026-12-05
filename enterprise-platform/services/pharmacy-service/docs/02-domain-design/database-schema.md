# Database Schema — M5 Pharmacy and Inventory Management

**Database:** PostgreSQL  
**Schema:** `pharmacy_db`  
**Migration tool:** Flyway (prefix M005)

---

## Tables

### `drug`

```sql
CREATE TABLE pharmacy_db.drug (
    drug_id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_name            VARCHAR(200)  NOT NULL,
    brand_name           VARCHAR(200),
    unit                 VARCHAR(50)   NOT NULL,
    category             VARCHAR(100)  NOT NULL,
    dosage_forms         VARCHAR(200)  NOT NULL,
    is_controlled_substance BOOLEAN    NOT NULL DEFAULT FALSE,
    minimum_stock_level  INTEGER       NOT NULL DEFAULT 0 CHECK (minimum_stock_level >= 0),
    is_active            BOOLEAN       NOT NULL DEFAULT TRUE,
    created_by           UUID          NOT NULL,  -- FK → identity_db.user
    created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active drug names
CREATE UNIQUE INDEX idx_drug_name_active
    ON pharmacy_db.drug (LOWER(drug_name))
    WHERE is_active = TRUE;

CREATE INDEX idx_drug_category ON pharmacy_db.drug (category);
CREATE INDEX idx_drug_is_active ON pharmacy_db.drug (is_active);
```

---

### `drug_inventory`

```sql
CREATE TABLE pharmacy_db.drug_inventory (
    inventory_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id        UUID         NOT NULL UNIQUE REFERENCES pharmacy_db.drug(drug_id),
    current_stock  INTEGER      NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_drug_inventory_drug_id ON pharmacy_db.drug_inventory (drug_id);
```

---

### `stock_movement`

```sql
CREATE TYPE pharmacy_db.movement_type AS ENUM (
    'RECEIVED',
    'DISPENSED',
    'ADJUSTED',
    'EXPIRED',
    'DAMAGED'
);

CREATE TABLE pharmacy_db.stock_movement (
    movement_id    UUID                        PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id        UUID                        NOT NULL REFERENCES pharmacy_db.drug(drug_id),
    movement_type  pharmacy_db.movement_type   NOT NULL,
    quantity       INTEGER                     NOT NULL CHECK (quantity != 0),
    reason         VARCHAR(500)                NOT NULL,
    user_id        UUID                        NOT NULL,  -- FK → identity_db.user
    moved_at       TIMESTAMPTZ                 NOT NULL DEFAULT NOW(),
    reference_id   UUID                        -- FK → dispense_record.dispense_id when DISPENSED
);

-- Immutability enforced at application layer AND via trigger
CREATE OR REPLACE FUNCTION pharmacy_db.prevent_stock_movement_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'stock_movement rows are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_movement_immutable
    BEFORE UPDATE OR DELETE ON pharmacy_db.stock_movement
    FOR EACH ROW EXECUTE FUNCTION pharmacy_db.prevent_stock_movement_mutation();

CREATE INDEX idx_stock_movement_drug_id  ON pharmacy_db.stock_movement (drug_id);
CREATE INDEX idx_stock_movement_moved_at ON pharmacy_db.stock_movement (moved_at DESC);
CREATE INDEX idx_stock_movement_type     ON pharmacy_db.stock_movement (movement_type);
```

---

### `prescription`

```sql
CREATE TYPE pharmacy_db.prescription_status AS ENUM (
    'PENDING',
    'DISPENSED',
    'PARTIALLY_DISPENSED',
    'CANCELLED'
);

CREATE TABLE pharmacy_db.prescription (
    prescription_id  UUID                              PRIMARY KEY,  -- received from Clinical Svc event
    encounter_id     UUID                              NOT NULL,
    patient_id       UUID                              NOT NULL,
    patient_name     VARCHAR(200),                                   -- PHI; nullable since migration 004 (OD-PHA-007)
    prescribed_by    UUID                              NOT NULL,     -- FK → identity_db.user
    prescribed_at    TIMESTAMPTZ                       NOT NULL,
    items            JSONB                             NOT NULL,     -- PHI: [{drugId, drugName, dosage, ...}]
    status           pharmacy_db.prescription_status  NOT NULL DEFAULT 'PENDING',
    received_at      TIMESTAMPTZ                       NOT NULL DEFAULT NOW()
);

-- Idempotency: duplicate events do not create duplicate rows
-- ON CONFLICT DO NOTHING on INSERT enforces this at app layer

CREATE INDEX idx_prescription_status      ON pharmacy_db.prescription (status);
CREATE INDEX idx_prescription_patient_id  ON pharmacy_db.prescription (patient_id);
CREATE INDEX idx_prescription_received_at ON pharmacy_db.prescription (received_at DESC);
```

---

### `dispense_record`

```sql
CREATE TABLE pharmacy_db.dispense_record (
    dispense_id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    prescription_id      UUID         NOT NULL REFERENCES pharmacy_db.prescription(prescription_id),
    drug_id              UUID         NOT NULL REFERENCES pharmacy_db.drug(drug_id),
    quantity_dispensed   INTEGER      NOT NULL CHECK (quantity_dispensed > 0),
    dispensed_by         UUID         NOT NULL,  -- FK → identity_db.user
    dispensed_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    batch_number         VARCHAR(100)
);

CREATE INDEX idx_dispense_record_prescription_id ON pharmacy_db.dispense_record (prescription_id);
CREATE INDEX idx_dispense_record_drug_id         ON pharmacy_db.dispense_record (drug_id);
CREATE INDEX idx_dispense_record_dispensed_at    ON pharmacy_db.dispense_record (dispensed_at DESC);
```

---

## Critical Stored Procedure: Atomic Dispense

```sql
-- Called by POST /api/prescriptions/{id}/dispense
-- Implements SRS-BRL-05: zero-stock rejection + atomic decrement
CREATE OR REPLACE FUNCTION pharmacy_db.dispense_drug(
    p_prescription_id  UUID,
    p_drug_id          UUID,
    p_quantity         INTEGER,
    p_dispensed_by     UUID,
    p_batch_number     VARCHAR(100)
) RETURNS TABLE (
    success        BOOLEAN,
    error_code     VARCHAR(50),
    stock_before   INTEGER,
    stock_after    INTEGER
) AS $$
DECLARE
    v_current_stock  INTEGER;
    v_dispense_id    UUID;
BEGIN
    -- Lock the inventory row for this drug
    SELECT current_stock INTO v_current_stock
    FROM pharmacy_db.drug_inventory
    WHERE drug_id = p_drug_id
    FOR UPDATE;

    -- SRS-BRL-05: Reject if stock is 0
    IF v_current_stock = 0 THEN
        RETURN QUERY SELECT FALSE, 'ERR_OUT_OF_STOCK'::VARCHAR(50), 0, 0;
        RETURN;
    END IF;

    -- Insert dispense record
    INSERT INTO pharmacy_db.dispense_record
        (prescription_id, drug_id, quantity_dispensed, dispensed_by, batch_number)
    VALUES
        (p_prescription_id, p_drug_id, p_quantity, p_dispensed_by, p_batch_number)
    RETURNING dispense_id INTO v_dispense_id;

    -- Append stock movement (DISPENSED = negative quantity)
    INSERT INTO pharmacy_db.stock_movement
        (drug_id, movement_type, quantity, reason, user_id, reference_id)
    VALUES
        (p_drug_id, 'DISPENSED', -p_quantity, 'Dispensed via prescription', p_dispensed_by, v_dispense_id);

    -- Decrement current_stock atomically
    UPDATE pharmacy_db.drug_inventory
    SET current_stock = current_stock - p_quantity,
        updated_at    = NOW()
    WHERE drug_id = p_drug_id;

    RETURN QUERY SELECT TRUE, NULL::VARCHAR(50), v_current_stock, v_current_stock - p_quantity;
END;
$$ LANGUAGE plpgsql;
```

---

## Row-Level Security (PHI Protection)

```sql
-- Enable RLS on PHI-containing tables
ALTER TABLE pharmacy_db.prescription ENABLE ROW LEVEL SECURITY;

-- Only authenticated application role can read prescriptions
CREATE POLICY prescription_app_read
    ON pharmacy_db.prescription
    FOR SELECT
    TO pharmacy_app_role
    USING (TRUE);

-- Application role (not superuser) is used by the service
GRANT SELECT, INSERT, UPDATE ON pharmacy_db.prescription TO pharmacy_app_role;
GRANT SELECT, INSERT ON pharmacy_db.dispense_record TO pharmacy_app_role;
GRANT SELECT, INSERT, UPDATE ON pharmacy_db.drug TO pharmacy_app_role;
GRANT SELECT, UPDATE ON pharmacy_db.drug_inventory TO pharmacy_app_role;
GRANT SELECT, INSERT ON pharmacy_db.stock_movement TO pharmacy_app_role;
```

---

## Indexes Summary

| Table | Index | Columns | Purpose |
|-------|-------|---------|---------|
| drug | `idx_drug_name_active` | `LOWER(drug_name)` WHERE active | Duplicate name prevention |
| drug | `idx_drug_category` | category | Category filter |
| drug_inventory | `idx_drug_inventory_drug_id` | drug_id | Stock lookup by drug |
| stock_movement | `idx_stock_movement_drug_id` | drug_id | Stock history by drug |
| stock_movement | `idx_stock_movement_moved_at` | moved_at DESC | Recent movements |
| prescription | `idx_prescription_status` | status | PENDING queue |
| prescription | `idx_prescription_patient_id` | patient_id | Patient lookup |
| dispense_record | `idx_dispense_record_prescription_id` | prescription_id | Dispense history |
