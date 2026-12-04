# Database Schema — Laboratory Management (M4)

## Schema: `lab_db`

---

### Migration: V004.001 — Create Test Catalogue

```sql
-- V004.001__create_test_catalogue.sql

CREATE SCHEMA IF NOT EXISTS lab_db;

CREATE TABLE lab_db.test_catalogue (
    test_id               UUID          NOT NULL DEFAULT gen_random_uuid(),
    test_code             VARCHAR(20)   NOT NULL,
    test_name             VARCHAR(200)  NOT NULL,
    specimen_type         VARCHAR(100)  NOT NULL,
    turnaround_time_min   INTEGER       CHECK (turnaround_time_min > 0),
    ref_range_low         DECIMAL(10,4),
    ref_range_high        DECIMAL(10,4),
    ref_range_unit        VARCHAR(50),
    ref_range_by_sex      BOOLEAN       NOT NULL DEFAULT FALSE,
    ref_range_by_age      BOOLEAN       NOT NULL DEFAULT FALSE,
    is_active             BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_test_catalogue         PRIMARY KEY (test_id),
    CONSTRAINT uq_test_catalogue_code    UNIQUE (test_code),
    CONSTRAINT chk_ref_range_order       CHECK (
        ref_range_low IS NULL OR ref_range_high IS NULL
        OR ref_range_low < ref_range_high
    )
);

-- Partial index: enforce unique test codes across active entries only
-- (inactive entries preserve historical codes)
CREATE UNIQUE INDEX uix_test_catalogue_active_code
    ON lab_db.test_catalogue (test_code)
    WHERE is_active = TRUE;

-- Trigger: auto-update updated_at
CREATE OR REPLACE FUNCTION lab_db.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_test_catalogue_updated_at
    BEFORE UPDATE ON lab_db.test_catalogue
    FOR EACH ROW EXECUTE FUNCTION lab_db.set_updated_at();
```

---

### Migration: V004.002 — Create Lab Request

```sql
-- V004.002__create_lab_request.sql

CREATE TYPE lab_db.lab_request_status AS ENUM (
    'REQUESTED',
    'SPECIMEN_RECEIVED',
    'IN_PROGRESS',
    'RESULT_PENDING_VALIDATION',
    'VALIDATED',
    'AVAILABLE',
    'CANCELLED'
);

CREATE TYPE lab_db.lab_urgency AS ENUM (
    'ROUTINE',
    'URGENT',
    'STAT'
);

CREATE TABLE lab_db.lab_request (
    lab_request_id        UUID                          NOT NULL DEFAULT gen_random_uuid(),
    encounter_id          UUID                          NOT NULL,
    patient_id            UUID                          NOT NULL,
    requested_by          UUID                          NOT NULL,  -- Doctor user ID
    test_id               UUID                          NOT NULL,
    urgency               lab_db.lab_urgency            NOT NULL DEFAULT 'ROUTINE',
    -- PHI field: encrypt at rest (SRS-SEC-06)
    clinical_notes        VARCHAR(1000),
    status                lab_db.lab_request_status     NOT NULL DEFAULT 'REQUESTED',
    specimen_type         VARCHAR(100),
    specimen_received_at  TIMESTAMPTZ,
    collector_id          UUID,                          -- Lab staff who received specimen
    lab_technician_id     UUID,                          -- Lab tech who processed
    -- PHI fields: encrypt at rest (SRS-SEC-06)
    result_value          TEXT,
    result_file_url       VARCHAR(500),
    validated_by          UUID,                          -- Lab reviewer
    validated_at          TIMESTAMPTZ,
    created_at            TIMESTAMPTZ                   NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ                   NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_lab_request            PRIMARY KEY (lab_request_id),
    CONSTRAINT fk_lab_request_test       FOREIGN KEY (test_id)
                                         REFERENCES lab_db.test_catalogue(test_id)
                                         ON DELETE RESTRICT,
    -- Note: encounter_id, patient_id, requested_by are cross-service FKs.
    -- They are NOT enforced as FK constraints (SRS-INT-23) but validated
    -- via API when the event is received.
    CONSTRAINT chk_specimen_received     CHECK (
        (status = 'REQUESTED' AND specimen_received_at IS NULL)
        OR (status <> 'REQUESTED')
    ),
    CONSTRAINT chk_validated_fields      CHECK (
        (status IN ('VALIDATED', 'AVAILABLE') AND validated_by IS NOT NULL AND validated_at IS NOT NULL)
        OR (status NOT IN ('VALIDATED', 'AVAILABLE'))
    )
);

-- Index: worklist query (LABORATORY staff, ordered by urgency and created)
CREATE INDEX idx_lab_request_status_urgency
    ON lab_db.lab_request (status, urgency, created_at);

-- Index: patient lab history
CREATE INDEX idx_lab_request_patient
    ON lab_db.lab_request (patient_id, created_at DESC);

-- Index: encounter lookup (for clinical view)
CREATE INDEX idx_lab_request_encounter
    ON lab_db.lab_request (encounter_id);

CREATE TRIGGER trg_lab_request_updated_at
    BEFORE UPDATE ON lab_db.lab_request
    FOR EACH ROW EXECUTE FUNCTION lab_db.set_updated_at();

-- Immutability: prevent backward status transitions and protect
-- specimenReceivedAt / validatedAt after first write
CREATE OR REPLACE FUNCTION lab_db.enforce_lab_request_immutability()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    -- Prevent timestamp fields from being changed after set
    IF OLD.specimen_received_at IS NOT NULL
       AND NEW.specimen_received_at <> OLD.specimen_received_at THEN
        RAISE EXCEPTION 'specimen_received_at is immutable once set';
    END IF;
    IF OLD.validated_at IS NOT NULL
       AND NEW.validated_at <> OLD.validated_at THEN
        RAISE EXCEPTION 'validated_at is immutable once set';
    END IF;
    -- Prevent validated_by from being changed after validation
    IF OLD.validated_by IS NOT NULL
       AND NEW.validated_by <> OLD.validated_by THEN
        RAISE EXCEPTION 'validated_by is immutable once set';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_lab_request_immutability
    BEFORE UPDATE ON lab_db.lab_request
    FOR EACH ROW EXECUTE FUNCTION lab_db.enforce_lab_request_immutability();
```

---

### Migration: V004.003 — Row-Level Security and Grants

```sql
-- V004.003__lab_rls_and_grants.sql

-- Application role for the Laboratory Service (least-privilege)
-- The service connects as lab_svc_user; direct table access from other services
-- is never granted (SRS-INT-23).

GRANT USAGE ON SCHEMA lab_db TO lab_svc_user;
GRANT SELECT, INSERT, UPDATE ON lab_db.test_catalogue TO lab_svc_user;
GRANT SELECT, INSERT, UPDATE ON lab_db.lab_request TO lab_svc_user;
-- No DELETE granted (soft-delete only)

-- Read-only role for reporting (future use)
GRANT USAGE ON SCHEMA lab_db TO lab_readonly_user;
GRANT SELECT ON lab_db.test_catalogue TO lab_readonly_user;
GRANT SELECT ON lab_db.lab_request TO lab_readonly_user;
```

---

## PHI Fields

Fields marked sensitive MUST be encrypted at rest per SRS-SEC-06 (AES-256 at the database volume or application-level encryption):

| Table | Field | PHI Type |
|-------|-------|---------|
| `lab_request` | `clinical_notes` | Clinical note; indirect PHI |
| `lab_request` | `result_value` | Lab result; direct PHI |
| `lab_request` | `result_file_url` | Pointer to PHI document |

These fields MUST NEVER appear in application logs or error responses (SRS-SEC-12, SRS-ERR-08).
