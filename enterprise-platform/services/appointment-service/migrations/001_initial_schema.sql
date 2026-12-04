-- ClinicCare M2 — Appointment & Queue Management (CC-M2-SPEC-v1.0 §5)
-- Runs with search_path set to the service's private schema (appointment_svc).
-- patient_id / doctor_id / booked_by / actor_id are plain UUIDs on purpose:
-- they belong to other services and are validated over HTTP, never by SQL FKs.

-- ---------------------------------------------------------------- enums
CREATE TYPE appointment_status AS ENUM (
  'SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'
);

CREATE TYPE cancellation_reason AS ENUM (
  'PATIENT_REQUEST', 'DOCTOR_UNAVAILABLE', 'NO_SHOW_LATE', 'RESCHEDULED', 'OTHER'
);

CREATE TYPE queue_entry_type AS ENUM ('APPOINTMENT', 'WALK_IN');

CREATE TYPE queue_entry_status AS ENUM ('WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- ---------------------------------------------------------------- updated_at helper
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------- appointments (§5.1)
CREATE TABLE appointments (
  appointment_id      UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id          UUID                NOT NULL,
  doctor_id           UUID                NOT NULL,
  appointment_date    DATE                NOT NULL,
  time_slot           TIME                NOT NULL,
  appointment_type    VARCHAR(100)        NOT NULL,
  reason              VARCHAR(500),
  status              appointment_status  NOT NULL DEFAULT 'SCHEDULED',
  is_walk_in          BOOLEAN             NOT NULL DEFAULT FALSE,
  cancellation_reason cancellation_reason,
  booked_by           UUID                NOT NULL,
  created_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
  -- §5.1: cancellationReason is required when (and only when) status = CANCELLED
  CONSTRAINT chk_appointments_cancellation_reason
    CHECK ((status = 'CANCELLED') = (cancellation_reason IS NOT NULL))
);

-- BR-APT-01: no double-booking, even under concurrent requests. Walk-ins are exempt.
CREATE UNIQUE INDEX uq_appointments_doctor_slot_active
  ON appointments (doctor_id, appointment_date, time_slot)
  WHERE is_walk_in = FALSE AND status IN ('SCHEDULED', 'CHECKED_IN');

CREATE INDEX ix_appointments_doctor_date ON appointments (doctor_id, appointment_date);
CREATE INDEX ix_appointments_patient     ON appointments (patient_id);

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------- queue_entries (§5.2)
CREATE TABLE queue_entries (
  queue_entry_id UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID               NOT NULL REFERENCES appointments (appointment_id),
  doctor_id      UUID               NOT NULL,
  queue_date     DATE               NOT NULL DEFAULT CURRENT_DATE,
  position       INTEGER            NOT NULL CHECK (position > 0),
  entry_type     queue_entry_type   NOT NULL DEFAULT 'APPOINTMENT',
  status         queue_entry_status NOT NULL DEFAULT 'WAITING',
  checked_in_at  TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
  called_at      TIMESTAMPTZ,
  completed_at   TIMESTAMPTZ
);

-- §5.2: an appointment has at most one active queue entry.
CREATE UNIQUE INDEX uq_queue_entries_active_appointment
  ON queue_entries (appointment_id)
  WHERE status IN ('WAITING', 'IN_PROGRESS');

-- BR-APT-04: at most one IN_PROGRESS entry per doctor per day.
CREATE UNIQUE INDEX uq_queue_entries_one_in_progress
  ON queue_entries (doctor_id, queue_date)
  WHERE status = 'IN_PROGRESS';

CREATE INDEX ix_queue_entries_doctor_date ON queue_entries (doctor_id, queue_date, position);

-- ---------------------------------------------------------------- audit_logs (FR-APT-05)
CREATE TABLE audit_logs (
  audit_id    UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(50)  NOT NULL,
  entity_id   UUID         NOT NULL,
  action      VARCHAR(50)  NOT NULL,
  actor_id    UUID         NOT NULL,
  details     JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX ix_audit_logs_entity ON audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------- schedule_configs (§5.3)
CREATE TABLE schedule_configs (
  config_id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- v1.0 has exactly one clinic-wide config; this column makes a second row impossible.
  singleton         BOOLEAN     NOT NULL DEFAULT TRUE UNIQUE CHECK (singleton),
  working_days      JSONB       NOT NULL,
  start_time        TIME        NOT NULL,
  end_time          TIME        NOT NULL,
  slot_duration_min INTEGER     NOT NULL CHECK (slot_duration_min > 0),
  break_periods     JSONB       NOT NULL DEFAULT '[]'::jsonb,
  appointment_types JSONB       NOT NULL,
  blocked_dates     JSONB       NOT NULL DEFAULT '[]'::jsonb,
  updated_by        UUID        NOT NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_schedule_configs_hours CHECK (start_time < end_time)
);
