# Migrations — M5 Pharmacy and Inventory Management

**Tool:** Flyway  
**Schema:** `pharmacy_db`  
**Migration prefix:** `M005`  
**Location:** `src/migrations/`

---

## Migration Files

### M005-001 — Create Drug Formulary Table

**File:** `V005.001__create_drug_formulary.sql`

```sql
CREATE SCHEMA IF NOT EXISTS pharmacy_db;

CREATE TABLE pharmacy_db.drug (
    drug_id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_name            VARCHAR(200)  NOT NULL,
    brand_name           VARCHAR(200),
    unit                 VARCHAR(50)   NOT NULL,
    category             VARCHAR(100)  NOT NULL,
    dosage_forms         VARCHAR(200)  NOT NULL,
    is_controlled_substance BOOLEAN    NOT NULL DEFAULT FALSE,
    minimum_stock_level  INTEGER       NOT NULL DEFAULT 0
        CHECK (minimum_stock_level >= 0),
    is_active            BOOLEAN       NOT NULL DEFAULT TRUE,
    created_by           UUID          NOT NULL,
    created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_drug_name_active
    ON pharmacy_db.drug (LOWER(drug_name))
    WHERE is_active = TRUE;

CREATE INDEX idx_drug_category ON pharmacy_db.drug (category);
CREATE INDEX idx_drug_is_active ON pharmacy_db.drug (is_active);

COMMENT ON TABLE pharmacy_db.drug IS 'Drug formulary. Soft-delete only (is_active=false). Never hard-delete — referenced by stock_movement and dispense_record.';
```

---

### M005-002 — Create Inventory and Stock Movement Tables

**File:** `V005.002__create_inventory_stock.sql`

```sql
CREATE TABLE pharmacy_db.drug_inventory (
    inventory_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id        UUID         NOT NULL UNIQUE
        REFERENCES pharmacy_db.drug(drug_id),
    current_stock  INTEGER      NOT NULL DEFAULT 0
        CHECK (current_stock >= 0),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_drug_inventory_drug_id ON pharmacy_db.drug_inventory (drug_id);

-- Trigger: auto-create inventory record when drug is added
CREATE OR REPLACE FUNCTION pharmacy_db.create_drug_inventory()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO pharmacy_db.drug_inventory (drug_id, current_stock)
    VALUES (NEW.drug_id, 0)
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_drug_create_inventory
    AFTER INSERT ON pharmacy_db.drug
    FOR EACH ROW EXECUTE FUNCTION pharmacy_db.create_drug_inventory();

-- -------------------------------------------------------

CREATE TYPE pharmacy_db.movement_type AS ENUM (
    'RECEIVED',
    'DISPENSED',
    'ADJUSTED',
    'EXPIRED',
    'DAMAGED'
);

CREATE TABLE pharmacy_db.stock_movement (
    movement_id    UUID                        PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id        UUID                        NOT NULL
        REFERENCES pharmacy_db.drug(drug_id),
    movement_type  pharmacy_db.movement_type   NOT NULL,
    quantity       INTEGER                     NOT NULL CHECK (quantity != 0),
    reason         VARCHAR(500)                NOT NULL,
    user_id        UUID                        NOT NULL,
    moved_at       TIMESTAMPTZ                 NOT NULL DEFAULT NOW(),
    reference_id   UUID
);

-- Immutability trigger
CREATE OR REPLACE FUNCTION pharmacy_db.prevent_stock_movement_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'stock_movement rows are immutable (append-only)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_movement_immutable
    BEFORE UPDATE OR DELETE ON pharmacy_db.stock_movement
    FOR EACH ROW EXECUTE FUNCTION pharmacy_db.prevent_stock_movement_mutation();

CREATE INDEX idx_stock_movement_drug_id  ON pharmacy_db.stock_movement (drug_id);
CREATE INDEX idx_stock_movement_moved_at ON pharmacy_db.stock_movement (moved_at DESC);
CREATE INDEX idx_stock_movement_type     ON pharmacy_db.stock_movement (movement_type);

COMMENT ON TABLE pharmacy_db.stock_movement IS 'Append-only stock movement ledger. No UPDATE or DELETE permitted.';
```

---

### M005-003 — Create Prescription and Dispense Tables

**File:** `V005.003__create_prescription_dispense.sql`

```sql
CREATE TYPE pharmacy_db.prescription_status AS ENUM (
    'PENDING',
    'DISPENSED',
    'PARTIALLY_DISPENSED',
    'CANCELLED'
);

CREATE TABLE pharmacy_db.prescription (
    prescription_id  UUID                              PRIMARY KEY,
    encounter_id     UUID                              NOT NULL,
    patient_id       UUID                              NOT NULL,
    patient_name     VARCHAR(200)                      NOT NULL,
    prescribed_by    UUID                              NOT NULL,
    prescribed_at    TIMESTAMPTZ                       NOT NULL,
    items            JSONB                             NOT NULL,
    status           pharmacy_db.prescription_status  NOT NULL DEFAULT 'PENDING',
    received_at      TIMESTAMPTZ                       NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prescription_status      ON pharmacy_db.prescription (status);
CREATE INDEX idx_prescription_patient_id  ON pharmacy_db.prescription (patient_id);
CREATE INDEX idx_prescription_received_at ON pharmacy_db.prescription (received_at DESC);

COMMENT ON COLUMN pharmacy_db.prescription.patient_id   IS 'PHI — do not expose in error responses or logs';
COMMENT ON COLUMN pharmacy_db.prescription.patient_name IS 'PHI — do not expose in error responses or logs';
COMMENT ON COLUMN pharmacy_db.prescription.items        IS 'PHI — clinical items; do not expose in error responses or logs';

-- -------------------------------------------------------

CREATE TABLE pharmacy_db.dispense_record (
    dispense_id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    prescription_id      UUID         NOT NULL
        REFERENCES pharmacy_db.prescription(prescription_id),
    drug_id              UUID         NOT NULL
        REFERENCES pharmacy_db.drug(drug_id),
    quantity_dispensed   INTEGER      NOT NULL CHECK (quantity_dispensed > 0),
    dispensed_by         UUID         NOT NULL,
    dispensed_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    batch_number         VARCHAR(100)
);

CREATE INDEX idx_dispense_record_prescription_id ON pharmacy_db.dispense_record (prescription_id);
CREATE INDEX idx_dispense_record_drug_id         ON pharmacy_db.dispense_record (drug_id);
CREATE INDEX idx_dispense_record_dispensed_at    ON pharmacy_db.dispense_record (dispensed_at DESC);

COMMENT ON TABLE pharmacy_db.dispense_record IS 'Immutable record of each individual drug dispense action.';
```

---

### M005-004 — Make prescription.patient_name optional

**File:** `migrations/004_prescription_patient_name_optional.sql` (OD-PHA-007)

```sql
ALTER TABLE prescription ALTER COLUMN patient_name DROP NOT NULL;
```

- **Why:** `prescription.created.v1` from clinical-svc may carry no `patientName` (clinical-svc stores only the patient id; OD-CLN-006).
- **Type:** expand-only, repeat-safe; existing rows unchanged. Deploy before clinical-svc starts sending prescriptions.
- **Rollback:** `SET NOT NULL` only after every NULL is backfilled; otherwise forward-recover by leaving the column nullable.

## Running Migrations

```bash
# Check pending migrations
flyway info -url=jdbc:postgresql://localhost:5432/pharmacy_db \
            -user=$DB_USER -password=$DB_PASSWORD \
            -schemas=pharmacy_db \
            -locations=filesystem:src/migrations

# Apply migrations
flyway migrate -url=jdbc:postgresql://localhost:5432/pharmacy_db \
               -user=$DB_USER -password=$DB_PASSWORD \
               -schemas=pharmacy_db \
               -locations=filesystem:src/migrations

# Validate checksums (CI gate)
flyway validate ...
```

---

## Migration Rules

1. **Never modify an applied migration file.** Checksums are stored in `flyway_schema_history`; changing an applied file breaks validation.
2. **New changes = new file.** Bump the version number: `V005.004__description.sql`.
3. **Additive changes preferred.** Add columns with DEFAULT values or nullable. Avoid DROP in a single migration; use a two-phase deploy (add → migrate data → remove old).
4. **Test in staging before production.** Run `flyway validate` in CI against the production schema.
5. **Rollback:** Flyway OSS does not support undo migrations. Plan reversals as a new forward migration.
