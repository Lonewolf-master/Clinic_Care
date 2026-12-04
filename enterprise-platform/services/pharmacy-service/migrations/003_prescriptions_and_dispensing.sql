-- ClinicCare M5 — migration 003: prescription queue and dispense records
-- (FR-PHA-01, FR-PHA-02, FR-PHA-05, SM-PHA-01, SRS-BRL-05, SRS-BRL-11).
--
-- Deviations from database-schema.md (recorded in docs/implementation-status.md):
--   * prescription gains cancellation columns (OD-PHA-004) and updated_at;
--   * dispense_record gains quantity_requested: prescription items carry no quantity, so the
--     quantity asked for at the counter is what decides whether an item was fully dispensed
--     (OD-PHA-001 Option A: short stock dispenses what is available, the item stays open).
-- Forward-only: new tables.

CREATE TYPE prescription_status AS ENUM ('PENDING', 'DISPENSED', 'PARTIALLY_DISPENSED', 'CANCELLED');

CREATE TABLE prescription (
    prescription_id  UUID                 PRIMARY KEY,           -- from prescription.created.v1
    encounter_id     UUID                 NOT NULL,
    patient_id       UUID                 NOT NULL,
    patient_name     VARCHAR(200)         NOT NULL,              -- PHI: never logged, never in events
    prescribed_by    UUID                 NOT NULL,              -- identity-svc user
    prescribed_at    TIMESTAMPTZ          NOT NULL,
    items            JSONB                NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0),  -- PHI
    status           prescription_status  NOT NULL DEFAULT 'PENDING',
    received_at      TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
    cancelled_by     UUID,
    cancelled_at     TIMESTAMPTZ,
    cancel_reason    VARCHAR(500),
    CONSTRAINT chk_prescription_cancel CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))
);

CREATE INDEX idx_prescription_status_received ON prescription (status, received_at);
CREATE INDEX idx_prescription_patient_id      ON prescription (patient_id);

CREATE TRIGGER trg_prescription_updated_at BEFORE UPDATE ON prescription FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE dispense_record (
    dispense_id         UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    prescription_id     UUID          NOT NULL REFERENCES prescription (prescription_id),
    drug_id             UUID          NOT NULL REFERENCES drug (drug_id),
    quantity_requested  INTEGER       NOT NULL CHECK (quantity_requested > 0),
    quantity_dispensed  INTEGER       NOT NULL CHECK (quantity_dispensed > 0 AND quantity_dispensed <= quantity_requested),
    dispensed_by        UUID          NOT NULL,
    dispensed_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    batch_number        VARCHAR(100)
);

CREATE INDEX idx_dispense_record_prescription ON dispense_record (prescription_id, drug_id);
CREATE INDEX idx_dispense_record_drug         ON dispense_record (drug_id);
CREATE INDEX idx_dispense_record_dispensed_at ON dispense_record (dispensed_at DESC);
