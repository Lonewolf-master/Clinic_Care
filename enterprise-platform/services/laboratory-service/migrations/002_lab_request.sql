-- ClinicCare M4 — migration 002: lab requests (FR-LAB-01..05, SRS-BRL-04; database-schema.md V004.002).
--
-- PHI columns (clinical_notes, result_value, result_file_url, validation_notes) hold AES-256-GCM
-- ciphertext written by the application (SRS-SEC-06), hence TEXT.
-- Additions to the spec (recorded in docs/implementation-status.md):
--   * requested_at (mapped from the event, listed in events.md but missing from the table);
--   * test snapshot (test_code, test_name, ref range, unit) taken when the request arrives — OD-LAB-003 Option 2;
--   * specimen_collected_at, result_entered_at/by, result_flag, out_of_range_acknowledged, validation_notes,
--     released_at, cancelled_at/by, cancellation_reason;
--   * the status machine (state-machines.md) is enforced by trigger, not only in code: forbidden
--     transitions fail, and AVAILABLE / CANCELLED rows can no longer change at all.
-- Forward-only: new tables.

CREATE TYPE lab_request_status AS ENUM (
    'REQUESTED', 'SPECIMEN_RECEIVED', 'IN_PROGRESS', 'RESULT_PENDING_VALIDATION', 'VALIDATED', 'AVAILABLE', 'CANCELLED'
);
CREATE TYPE lab_urgency AS ENUM ('ROUTINE', 'URGENT', 'STAT');
CREATE TYPE result_flag AS ENUM ('NORMAL', 'CRITICAL_LOW', 'CRITICAL_HIGH', 'NOT_APPLICABLE');

CREATE TABLE lab_request (
    lab_request_id            UUID                PRIMARY KEY,             -- from lab.request.created.v1
    encounter_id              UUID                NOT NULL,
    patient_id                UUID                NOT NULL,
    requested_by              UUID                NOT NULL,                -- doctor (identity-svc)
    requested_at              TIMESTAMPTZ         NOT NULL,
    test_id                   UUID                NOT NULL REFERENCES test_catalogue (test_id) ON DELETE RESTRICT,
    test_code                 VARCHAR(20)         NOT NULL,
    test_name                 VARCHAR(200)        NOT NULL,
    ref_range_low             NUMERIC(10,4),
    ref_range_high            NUMERIC(10,4),
    ref_range_unit            VARCHAR(50),
    urgency                   lab_urgency         NOT NULL DEFAULT 'ROUTINE',
    clinical_notes            TEXT,                                        -- PHI, encrypted
    status                    lab_request_status  NOT NULL DEFAULT 'REQUESTED',
    specimen_type             VARCHAR(100),
    specimen_collected_at     TIMESTAMPTZ,
    specimen_received_at      TIMESTAMPTZ,                                 -- system time (FR-LAB-02)
    collector_id              UUID,
    lab_technician_id         UUID,
    result_value              TEXT,                                        -- PHI, encrypted
    result_file_url           TEXT,                                        -- PHI, encrypted
    result_flag               result_flag,
    out_of_range_acknowledged BOOLEAN             NOT NULL DEFAULT FALSE,
    result_entered_at         TIMESTAMPTZ,
    result_entered_by         UUID,
    validated_by              UUID,
    validated_at              TIMESTAMPTZ,
    validation_notes          TEXT,                                        -- PHI, encrypted
    released_at               TIMESTAMPTZ,
    cancelled_by              UUID,
    cancelled_at              TIMESTAMPTZ,
    cancellation_reason       VARCHAR(500),
    received_at               TIMESTAMPTZ         NOT NULL DEFAULT NOW(),  -- when the event arrived
    created_at                TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_specimen_received CHECK (status IN ('REQUESTED', 'CANCELLED') OR specimen_received_at IS NOT NULL),
    CONSTRAINT chk_result_present CHECK (
        status NOT IN ('RESULT_PENDING_VALIDATION', 'VALIDATED', 'AVAILABLE')
        OR ((result_value IS NOT NULL OR result_file_url IS NOT NULL) AND result_entered_at IS NOT NULL)
    ),
    CONSTRAINT chk_validated_fields CHECK (
        status NOT IN ('VALIDATED', 'AVAILABLE') OR (validated_by IS NOT NULL AND validated_at IS NOT NULL)
    ),
    CONSTRAINT chk_released CHECK ((status = 'AVAILABLE') = (released_at IS NOT NULL)),
    CONSTRAINT chk_cancelled CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL AND cancellation_reason IS NOT NULL))
);

CREATE INDEX idx_lab_request_worklist  ON lab_request (status, urgency, requested_at);
CREATE INDEX idx_lab_request_patient   ON lab_request (patient_id, requested_at DESC);
CREATE INDEX idx_lab_request_encounter ON lab_request (encounter_id);

CREATE TRIGGER trg_lab_request_updated_at BEFORE UPDATE ON lab_request FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- state-machines.md T2–T9 plus: corrections to a result while it is pending validation (same status).
CREATE FUNCTION enforce_lab_request_rules() RETURNS TRIGGER AS $$
DECLARE
    allowed BOOLEAN;
BEGIN
    IF OLD.status IN ('AVAILABLE', 'CANCELLED') THEN
        RAISE EXCEPTION 'lab_request % is % and can no longer change', OLD.lab_request_id, OLD.status
            USING ERRCODE = 'check_violation';
    END IF;
    allowed := NEW.status = OLD.status AND OLD.status <> 'VALIDATED'
        OR (OLD.status, NEW.status) IN (
            ('REQUESTED', 'SPECIMEN_RECEIVED'), ('REQUESTED', 'CANCELLED'),
            ('SPECIMEN_RECEIVED', 'IN_PROGRESS'), ('SPECIMEN_RECEIVED', 'CANCELLED'),
            ('IN_PROGRESS', 'RESULT_PENDING_VALIDATION'), ('IN_PROGRESS', 'CANCELLED'),
            ('RESULT_PENDING_VALIDATION', 'VALIDATED'), ('VALIDATED', 'AVAILABLE'));
    IF NOT allowed THEN
        RAISE EXCEPTION 'lab_request transition % -> % is not allowed', OLD.status, NEW.status
            USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.specimen_received_at IS NOT NULL AND NEW.specimen_received_at IS DISTINCT FROM OLD.specimen_received_at THEN
        RAISE EXCEPTION 'specimen_received_at is immutable once set' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.validated_at IS NOT NULL AND (NEW.validated_at IS DISTINCT FROM OLD.validated_at OR NEW.validated_by IS DISTINCT FROM OLD.validated_by) THEN
        RAISE EXCEPTION 'validated_at / validated_by are immutable once set' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.lab_request_id <> OLD.lab_request_id OR NEW.patient_id <> OLD.patient_id OR NEW.test_id <> OLD.test_id
       OR NEW.requested_by <> OLD.requested_by OR NEW.encounter_id <> OLD.encounter_id THEN
        RAISE EXCEPTION 'request identity columns are immutable' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lab_request_rules BEFORE UPDATE ON lab_request FOR EACH ROW EXECUTE FUNCTION enforce_lab_request_rules();

-- No deletes: requests are cancelled, never removed.
CREATE FUNCTION prevent_lab_request_delete() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'lab_request rows are never deleted: cancel instead' USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lab_request_no_delete BEFORE DELETE ON lab_request FOR EACH ROW EXECUTE FUNCTION prevent_lab_request_delete();
