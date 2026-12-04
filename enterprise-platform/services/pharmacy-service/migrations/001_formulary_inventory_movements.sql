-- ClinicCare M5 — migration 001: formulary, inventory and stock movements
-- (FR-PHA-03, FR-PHA-04, FR-PHA-06; database-schema.md; SRS-BRL-12, SRS-BRL-13).
--
-- Deviations from database-schema.md, all recorded in docs/02-domain-design/database-schema.md:
--   * objects are created unqualified in the service schema (pharmacy_svc, set by the migrator) instead of
--     the literal "pharmacy_db." prefix, so the isolated test schema works the same way;
--   * stock_movement gains batch_number (POST /inventory/receive carries one) and a statement-level
--     TRUNCATE guard (row triggers do not fire on TRUNCATE);
--   * drug gains updated_by.
-- Forward-only: new tables, nothing references them yet.

CREATE TYPE movement_type AS ENUM ('RECEIVED', 'DISPENSED', 'ADJUSTED', 'EXPIRED', 'DAMAGED');

CREATE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE drug (
    drug_id                 UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_name               VARCHAR(200)  NOT NULL CHECK (btrim(drug_name) <> ''),
    brand_name              VARCHAR(200),
    unit                    VARCHAR(50)   NOT NULL CHECK (btrim(unit) <> ''),
    category                VARCHAR(100)  NOT NULL CHECK (btrim(category) <> ''),
    dosage_forms            VARCHAR(200)  NOT NULL CHECK (btrim(dosage_forms) <> ''),
    is_controlled_substance BOOLEAN       NOT NULL DEFAULT FALSE,
    minimum_stock_level     INTEGER       NOT NULL DEFAULT 0 CHECK (minimum_stock_level >= 0),
    is_active               BOOLEAN       NOT NULL DEFAULT TRUE,
    created_by              UUID          NOT NULL,   -- identity-svc user (logical reference, no cross-service FK)
    updated_by              UUID,
    created_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Two ACTIVE drugs cannot share a name (case-insensitive); inactive duplicates are history.
CREATE UNIQUE INDEX idx_drug_name_active ON drug (LOWER(drug_name)) WHERE is_active;
CREATE INDEX idx_drug_category ON drug (category);
CREATE INDEX idx_drug_is_active ON drug (is_active);

CREATE TRIGGER trg_drug_updated_at BEFORE UPDATE ON drug FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- One row per drug, created with the drug. current_stock is the running total of stock_movement
-- and is only changed in the same transaction that inserts the movement (data-integrity.md).
CREATE TABLE drug_inventory (
    inventory_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id        UUID         NOT NULL UNIQUE REFERENCES drug (drug_id),
    current_stock  INTEGER      NOT NULL DEFAULT 0 CHECK (current_stock >= 0),   -- SRS-BRL-12
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE stock_movement (
    movement_id    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id        UUID          NOT NULL REFERENCES drug (drug_id),
    movement_type  movement_type NOT NULL,
    quantity       INTEGER       NOT NULL CHECK (quantity <> 0),
    reason         VARCHAR(500)  NOT NULL CHECK (btrim(reason) <> ''),
    user_id        UUID          NOT NULL,   -- identity-svc user
    moved_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    reference_id   UUID,                     -- dispense_record.dispense_id when DISPENSED
    batch_number   VARCHAR(100),
    stock_after    INTEGER       NOT NULL CHECK (stock_after >= 0),
    -- Direction follows the type (SM-PHA-02): receipts add, dispensing / write-offs remove, adjustments either way.
    CONSTRAINT chk_movement_sign CHECK (
        (movement_type = 'RECEIVED' AND quantity > 0)
        OR (movement_type IN ('DISPENSED', 'EXPIRED', 'DAMAGED') AND quantity < 0)
        OR movement_type = 'ADJUSTED'
    )
);

CREATE INDEX idx_stock_movement_drug_time ON stock_movement (drug_id, moved_at DESC);
CREATE INDEX idx_stock_movement_moved_at  ON stock_movement (moved_at DESC);
CREATE INDEX idx_stock_movement_type      ON stock_movement (movement_type);

-- SRS-BRL-13: append-only. Corrections are new ADJUSTED rows.
CREATE FUNCTION prevent_stock_movement_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'stock_movement rows are immutable (SRS-BRL-13): record an ADJUSTED movement instead';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_movement_immutable
    BEFORE UPDATE OR DELETE ON stock_movement
    FOR EACH ROW EXECUTE FUNCTION prevent_stock_movement_mutation();

CREATE TRIGGER trg_stock_movement_no_truncate
    BEFORE TRUNCATE ON stock_movement
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_stock_movement_mutation();
