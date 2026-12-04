# PostgreSQL Physical Schema (`appointment_svc`)

Target database: **Shared PostgreSQL instance, private schema `appointment_svc`**.  
All migrations must create and target objects **strictly inside `appointment_svc`**.

---

## 1. DDL Blueprint (PostgreSQL 15+)

```sql
CREATE SCHEMA IF NOT EXISTS appointment_svc;

-- Enum Types
CREATE TYPE appointment_svc.appointment_status AS ENUM (
    'SCHEDULED',
    'CHECKED_IN',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'NO_SHOW'
);

CREATE TYPE appointment_svc.queue_entry_type AS ENUM (
    'APPOINTMENT',
    'WALK_IN'
);

CREATE TYPE appointment_svc.queue_status AS ENUM (
    'WAITING',
    'CALLED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED'
);

-- 1. Appointments
CREATE TABLE appointment_svc.appointments (
    appointment_id       UUID PRIMARY KEY,
    patient_id           UUID NOT NULL,
    doctor_id            UUID NOT NULL,
    appointment_date     DATE NOT NULL,
    time_slot            TIME NOT NULL,
    appointment_type     VARCHAR(100) NOT NULL,
    reason               VARCHAR(500),
    status               appointment_svc.appointment_status NOT NULL DEFAULT 'SCHEDULED',
    is_walk_in           BOOLEAN NOT NULL DEFAULT FALSE,
    cancellation_reason  VARCHAR(500),
    booked_by            UUID NOT NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_cancel_reason CHECK (
        status <> 'CANCELLED' OR (cancellation_reason IS NOT NULL AND LENGTH(TRIM(cancellation_reason)) > 0)
    )
);

-- Prevent double-booking a doctor's active scheduled slot (SPEC BR-APT-01)
CREATE UNIQUE INDEX uq_appointments_doctor_slot_active
    ON appointment_svc.appointments (doctor_id, appointment_date, time_slot)
    WHERE is_walk_in = FALSE AND status IN ('SCHEDULED', 'CHECKED_IN');

CREATE INDEX idx_appointments_doctor_date
    ON appointment_svc.appointments (doctor_id, appointment_date, time_slot);

CREATE INDEX idx_appointments_patient_date
    ON appointment_svc.appointments (patient_id, appointment_date);

-- 2. Queue Entries
CREATE TABLE appointment_svc.queue_entries (
    queue_entry_id          UUID PRIMARY KEY,
    appointment_id          UUID UNIQUE REFERENCES appointment_svc.appointments(appointment_id),
    patient_id              UUID NOT NULL,
    doctor_id               UUID NOT NULL,
    department_id           VARCHAR(64),
    queue_date              DATE NOT NULL DEFAULT CURRENT_DATE,
    queue_number            INTEGER NOT NULL CHECK (queue_number > 0),
    position                INTEGER NOT NULL CHECK (position > 0),
    entry_type              appointment_svc.queue_entry_type NOT NULL DEFAULT 'APPOINTMENT',
    status                  appointment_svc.queue_status NOT NULL DEFAULT 'WAITING',
    checked_in_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    called_at               TIMESTAMPTZ,
    consultation_started_at TIMESTAMPTZ,
    completed_at            TIMESTAMPTZ,
    created_by              UUID NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Daily unique ticket number per doctor per day (adjust scope if OD-M2-03 selects clinic-wide/department)
CREATE UNIQUE INDEX uq_queue_daily_number_per_doctor
    ON appointment_svc.queue_entries (doctor_id, queue_date, queue_number);

-- Enforce at most ONE active consultation per doctor at a time (SPEC BR-APT-04)
CREATE UNIQUE INDEX uq_queue_one_active_consult_per_doctor
    ON appointment_svc.queue_entries (doctor_id, queue_date)
    WHERE status = 'IN_PROGRESS';

CREATE INDEX idx_queue_doctor_date_status_pos
    ON appointment_svc.queue_entries (doctor_id, queue_date, status, position);

-- 3. Appointment Change History (CMP-APT-003 / OD-M2-17)
CREATE TABLE appointment_svc.appointment_history (
    history_id           UUID PRIMARY KEY,
    appointment_id       UUID NOT NULL REFERENCES appointment_svc.appointments(appointment_id),
    change_type          VARCHAR(40) NOT NULL,
    old_appointment_date DATE,
    old_time_slot        TIME,
    new_appointment_date DATE,
    new_time_slot        TIME,
    reason               VARCHAR(500),
    changed_by           UUID NOT NULL,
    changed_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_appointment_history_appt
    ON appointment_svc.appointment_history (appointment_id, changed_at DESC);

-- 4. Schedule Configuration (v1.0 Singleton)
CREATE TABLE appointment_svc.schedule_configs (
    config_id         UUID PRIMARY KEY,
    singleton_guard   BOOLEAN NOT NULL DEFAULT TRUE UNIQUE CHECK (singleton_guard = TRUE),
    working_days      JSONB NOT NULL,
    start_time        TIME NOT NULL,
    end_time          TIME NOT NULL,
    slot_duration_min INTEGER NOT NULL CHECK (slot_duration_min > 0),
    break_periods     JSONB NOT NULL DEFAULT '[]'::jsonb,
    appointment_types JSONB NOT NULL,
    blocked_dates     JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_by        UUID NOT NULL,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_working_hours CHECK (start_time < end_time)
);

-- 5. Audit Logs (Append-Only)
CREATE TABLE appointment_svc.audit_logs (
    audit_id      UUID PRIMARY KEY,
    entity_type   VARCHAR(40) NOT NULL,
    entity_id     UUID NOT NULL,
    action        VARCHAR(50) NOT NULL,
    actor_id      UUID NOT NULL,
    actor_role    VARCHAR(30) NOT NULL,
    correlation_id VARCHAR(64),
    metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON appointment_svc.audit_logs (entity_type, entity_id, created_at DESC);

-- 6. Event Idempotency & Outbox (SRS-INT-25..29)
CREATE TABLE appointment_svc.processed_events (
    event_id      VARCHAR(100) PRIMARY KEY,
    event_type    VARCHAR(100) NOT NULL,
    processed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE appointment_svc.outbox_events (
    outbox_id      UUID PRIMARY KEY,
    event_type     VARCHAR(100) NOT NULL,
    event_version  VARCHAR(16) NOT NULL DEFAULT '1.0',
    correlation_id VARCHAR(64),
    payload        JSONB NOT NULL,
    status         VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING | PUBLISHED | DEAD_LETTER
    retry_count    INTEGER NOT NULL DEFAULT 0,
    last_error     TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at   TIMESTAMPTZ
);
```

---

## 2. Notes on Schema Design
1. **`queue_number` vs `position`:** Keeping both `queue_number` (immutable daily ticket number issued at check-in, e.g., `#1, #2, #3`) and `position` (mutable active waiting order resequenced on cancellation per `SPEC BR-APT-09`) satisfies both `CC-M2-CONS-v1.1` (immutable daily ticket) and `CC-M2-SPEC-v1.0` (position resequencing) cleanly!
2. **Database Permissions:** Grant `appointment_user` `USAGE, CREATE` on schema `appointment_svc` only—never `public` or sibling service schemas.

---

## 3. Implemented Schema (migrations `001`–`006`) — differences from the §1 blueprint

§1 is the target design. The running schema is defined by `migrations/*.sql`; where they differ, the migrations are authoritative and the gaps below are tracked work, not approved changes.

| Area | Implemented | Status vs blueprint |
|---|---|---|
| `appointments` | As §1, plus `cancellation_reason` is enum `cancellation_reason` (`PATIENT_REQUEST`, `DOCTOR_UNAVAILABLE`, `NO_SHOW_LATE`, `RESCHEDULED`, `OTHER`); `updated_at` maintained by trigger | Matches (`OD-M2-07` code-list default) |
| `queue_entries` | `queue_number` (immutable daily ticket, unique per `(doctor_id, queue_date)` — `uq_queue_entries_daily_number`), `position`, `patient_id`, `created_by`, `updated_at`, `checked_in_at`, `called_at`, `completed_at` | Missing `department_id` (`OD-M2-04`). `consultation_started_at` and status `CALLED` added in migrations 005/006 (`CALLED` used only with `QUEUE_TWO_STEP_CALL`); `uq_queue_entries_active_appointment` covers `CALLED`. `created_by` is NULL only for rows created before migration 003. `appointment_id` is `NOT NULL` (`OD-M2-05` SPEC baseline) |
| `appointment_history` | As §1; `change_type` CHECK-limited to `BOOKED`, `RESCHEDULED`, `CANCELLED`, `CHECKED_IN`, `NO_SHOW`, `COMPLETED`; RESCHEDULED rows must carry old and new slot | Matches |
| `schedule_configs` | As §1 (guard column named `singleton`) | Matches |
| `audit_logs` | `audit_id`, `entity_type`, `entity_id`, `action`, `actor_id`, `actor_role`, `correlation_id`, `details` (JSONB), `created_at` | Blueprint calls `details` `metadata`. `actor_role` / `correlation_id` are NULL only for rows written before migration 003 |
| `outbox_events` | As §1 plus `next_attempt_at` (retry schedule / claim lease); `status` CHECK-limited to `PENDING`, `PUBLISHED`, `UNROUTED`, `DEAD_LETTER`, `SUPERSEDED` (a scheduled reminder withdrawn, migration 006); `outbox_id` is the published `eventId` | `UNROUTED` added (no consumer/transport configured, OD-08). Migration 004 |
| `processed_events` | As §1 | Matches. Migration 004 |
| `schema_migrations` | Migration bookkeeping table created by `src/db/migrate.js` | Implementation detail |
