# Migrations — Laboratory Management (M4)

> Source: SRS §8 Data Model (§8.6 Laboratory Management Entity); schema designed from SRS requirements

---

## Overview

Database migrations are managed by **Flyway**. All migration files live in `src/db/migrations/`. Files are named `V{version}__{description}.sql` using the prefix convention `V004.*` for the Laboratory Management module.

---

## Migration Files

### V004.001__create_test_catalogue.sql

**Purpose:** Creates the `test_catalogue` table and supporting objects.

```sql
-- ENUM type for sample type (extensible; listed values from SRS)
CREATE TYPE lab_sample_type AS ENUM (
    'BLOOD',
    'URINE',
    'SWAB',
    'STOOL',
    'SPUTUM',
    'OTHER'
);

CREATE TABLE test_catalogue (
    test_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_code        VARCHAR(20)  NOT NULL,
    test_name        VARCHAR(255) NOT NULL,
    sample_type      lab_sample_type,
    unit             VARCHAR(50),
    ref_range_low    NUMERIC(10,4),
    ref_range_high   NUMERIC(10,4),
    turnaround_hours INTEGER,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_test_code UNIQUE (test_code),
    CONSTRAINT chk_ref_range CHECK (
        ref_range_low IS NULL OR ref_range_high IS NULL
        OR ref_range_low < ref_range_high
    )
);

-- Partial unique index: enforce unique active test code (soft-delete safe)
CREATE UNIQUE INDEX idx_test_catalogue_active_code
    ON test_catalogue (test_code)
    WHERE is_active = TRUE;

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_test_catalogue_updated_at
    BEFORE UPDATE ON test_catalogue
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

---

### V004.002__create_lab_request.sql

**Purpose:** Creates the `lab_request` table with status lifecycle enforcement and immutability triggers.

```sql
CREATE TYPE lab_request_status AS ENUM (
    'REQUESTED',
    'SPECIMEN_RECEIVED',
    'IN_PROGRESS',
    'RESULT_PENDING_VALIDATION',
    'VALIDATED',
    'AVAILABLE',
    'CANCELLED'
);

CREATE TYPE lab_urgency AS ENUM (
    'ROUTINE',
    'URGENT',
    'STAT'
);

CREATE TABLE lab_request (
    lab_request_id          UUID PRIMARY KEY,
    encounter_id            UUID NOT NULL,
    patient_id              UUID NOT NULL,
    test_id                 UUID NOT NULL REFERENCES test_catalogue(test_id) ON DELETE RESTRICT,
    urgency                 lab_urgency NOT NULL DEFAULT 'ROUTINE',
    status                  lab_request_status NOT NULL DEFAULT 'REQUESTED',
    requested_by            UUID NOT NULL,
    requested_at            TIMESTAMPTZ NOT NULL,
    specimen_received_at    TIMESTAMPTZ,
    result_value            TEXT,          -- PHI; encrypted at rest
    result_file_url         TEXT,          -- PHI; encrypted at rest
    clinical_notes          TEXT,          -- PHI; encrypted at rest
    validated_by            UUID,
    validated_at            TIMESTAMPTZ,
    cancellation_reason     TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Specimen receipt: timestamp required when status advances to SPECIMEN_RECEIVED
    CONSTRAINT chk_specimen_received CHECK (
        (status IN ('REQUESTED') AND specimen_received_at IS NULL)
        OR (status NOT IN ('REQUESTED') AND (specimen_received_at IS NOT NULL OR status = 'CANCELLED'))
    ),

    -- Validation gate: validated_by and validated_at required when VALIDATED/AVAILABLE
    CONSTRAINT chk_validated_fields CHECK (
        (status IN ('VALIDATED', 'AVAILABLE') AND validated_by IS NOT NULL AND validated_at IS NOT NULL)
        OR (status NOT IN ('VALIDATED', 'AVAILABLE'))
    )
);

-- Worklist index: status + urgency for lab staff view
CREATE INDEX idx_lab_request_worklist
    ON lab_request (status, urgency, requested_at);

-- Patient history index
CREATE INDEX idx_lab_request_patient
    ON lab_request (patient_id, requested_at DESC);

-- Encounter lookup index
CREATE INDEX idx_lab_request_encounter
    ON lab_request (encounter_id);

-- Auto-update updated_at
CREATE TRIGGER trg_lab_request_updated_at
    BEFORE UPDATE ON lab_request
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Immutability: prevent changes to specimen_received_at, validated_at, validated_by after first write
CREATE OR REPLACE FUNCTION enforce_lab_request_immutability()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.specimen_received_at IS NOT NULL
       AND NEW.specimen_received_at IS DISTINCT FROM OLD.specimen_received_at THEN
        RAISE EXCEPTION 'specimen_received_at is immutable once set';
    END IF;
    IF OLD.validated_at IS NOT NULL
       AND NEW.validated_at IS DISTINCT FROM OLD.validated_at THEN
        RAISE EXCEPTION 'validated_at is immutable once set';
    END IF;
    IF OLD.validated_by IS NOT NULL
       AND NEW.validated_by IS DISTINCT FROM OLD.validated_by THEN
        RAISE EXCEPTION 'validated_by is immutable once set';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lab_request_immutability
    BEFORE UPDATE ON lab_request
    FOR EACH ROW EXECUTE FUNCTION enforce_lab_request_immutability();
```

---

### V004.003__grant_permissions.sql

**Purpose:** Grants appropriate permissions to service accounts. No DELETE granted (soft-delete pattern only).

```sql
-- Service account: full DML except DELETE (soft-delete only)
GRANT SELECT, INSERT, UPDATE ON test_catalogue TO lab_svc_user;
GRANT SELECT, INSERT, UPDATE ON lab_request    TO lab_svc_user;

-- Read-only account: for reporting / audit queries
GRANT SELECT ON test_catalogue TO lab_readonly_user;
GRANT SELECT ON lab_request    TO lab_readonly_user;
```

---

## Running Migrations

### First-time setup

```bash
flyway \
  -url=jdbc:postgresql://localhost:5432/lab_db \
  -user=lab_svc_user \
  -password=$LAB_DB_PASSWORD \
  -locations=filesystem:src/db/migrations \
  migrate
```

### Check migration status

```bash
flyway \
  -url=jdbc:postgresql://localhost:5432/lab_db \
  -user=lab_svc_user \
  -password=$LAB_DB_PASSWORD \
  info
```

### Rollback policy

Flyway Community does not support automatic rollback. For rollback:

1. Identify what V004.00X introduced.
2. Write a manual compensating SQL script (e.g., `DROP TABLE lab_request;`).
3. Apply manually, then delete the Flyway schema history entry for that version.
4. Re-run with the corrected migration file.

> **Never modify an already-applied migration file.** Create a new version instead.

---

## Migration Checklist (Before Deploy)

- [ ] Run `flyway info` against target DB and confirm expected pending migrations
- [ ] Take a database backup before applying
- [ ] Apply to staging environment first; verify application boots cleanly
- [ ] Apply to production; monitor logs for errors
- [ ] Confirm `flyway info` shows all migrations as `Success`

## As implemented (service code)

The design above (Flyway, `V004.00x__…` under `src/db/migrations/`) is the original plan. The service applies plain SQL
files from `migrations/` in name order with its own runner (`src/db/migrate.js`, `npm run migrate`), recording each in
`schema_migrations`; readiness reports `pending` until all are applied.

| File | Change |
|------|--------|
| `001_test_catalogue.sql` | Test catalogue |
| `002_lab_request.sql` | Lab requests |
| `003_outbox_and_processed_events.sql` | Event outbox and processed-event idempotency |
| `004_result_notes.sql` | Lab notes on the result, kept apart from the doctor's order notes (expand-only) |
| `005_result_revision.sql` | `result_revision` counter backing the `expectedResultRevision` precondition (409 `RESULT_CHANGED`). A database trigger, `trg_lab_request_result_revision`, advances it on every change to a result column by **any** writer, including an older laboratory-service still running during the deploy (the pipeline runs migrations before replacing the service) or after a rollback. Writers cannot set or rewind it. Expand-only and repeat-safe. The backfill numbers only **open** rows that already hold a result (they start at 1). Released (AVAILABLE) and cancelled rows are left at 0: migration 002 makes them immutable and they take no further result writes. This lets 005 apply on a database that already holds released results; an earlier draft updated them and failed. **Rollback: keep both the column and the trigger.** Older code ignores them, and dropping the trigger would let an old writer change a result without moving the revision. **Roll back the frontend with the service:** the workspace sends `expectedResultRevision`, which an older service rejects. If only the service is rolled back, the workspace detects it (no `resultRevision` in the response) and pauses result entry, correction and release with a message, but never saves without the check. Staff reload once the versions match again. |
