-- ClinicCare M2 — migration 003 (expand-only; no columns or tables are dropped)
--
-- 1. appointment_history             CMP-APT-003 (reschedule history), OD-M2-17 (history + audit both kept)
-- 2. queue_entries.queue_number      CMP-APT-006 immutable daily ticket number, kept separate from the
--                                    resequenced `position` (SPEC BR-APT-09) — database-schema.md §2 note 1
--    queue_entries.patient_id        CONS §9.2 (QueueEntry carries patientId)
--    queue_entries.created_by        CONS §9.2 (user who checked in / added the walk-in)
--    queue_entries.updated_at        CONS §9.2
-- 3. audit_logs.actor_role / correlation_id   audit-and-observability.md §1, SRS-INT-24
--
-- Deployment: runs automatically at startup (RUN_MIGRATIONS=true) under the migrator's advisory lock.
-- Existing rows are backfilled from data this service already owns. Recovery: forward-only; the new
-- objects can be dropped manually if ever needed because nothing outside them depends on them yet.

-- ---------------------------------------------------------------- 1. appointment_history
CREATE TABLE appointment_history (
  history_id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id       UUID         NOT NULL REFERENCES appointments (appointment_id),
  change_type          VARCHAR(40)  NOT NULL,
  old_appointment_date DATE,
  old_time_slot        TIME,
  new_appointment_date DATE,
  new_time_slot        TIME,
  reason               VARCHAR(500),
  changed_by           UUID         NOT NULL,
  changed_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_appointment_history_change_type CHECK (
    change_type IN ('BOOKED', 'RESCHEDULED', 'CANCELLED', 'CHECKED_IN', 'NO_SHOW', 'COMPLETED')
  ),
  -- A reschedule must record both the old and the new slot (CMP-APT-003).
  CONSTRAINT chk_appointment_history_reschedule_values CHECK (
    change_type <> 'RESCHEDULED' OR (
      old_appointment_date IS NOT NULL AND old_time_slot IS NOT NULL
      AND new_appointment_date IS NOT NULL AND new_time_slot IS NOT NULL
    )
  )
);

CREATE INDEX ix_appointment_history_appointment
  ON appointment_history (appointment_id, changed_at DESC);

-- ---------------------------------------------------------------- 2. queue_entries
ALTER TABLE queue_entries
  ADD COLUMN queue_number INTEGER,
  ADD COLUMN patient_id   UUID,
  -- NULL only for rows created before this migration (the creator was not recorded then).
  ADD COLUMN created_by   UUID,
  ADD COLUMN updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE queue_entries q
   SET patient_id = a.patient_id
  FROM appointments a
 WHERE a.appointment_id = q.appointment_id;

-- Ticket numbers for existing rows follow arrival order within each doctor's day.
WITH numbered AS (
  SELECT queue_entry_id,
         ROW_NUMBER() OVER (PARTITION BY doctor_id, queue_date ORDER BY checked_in_at, queue_entry_id) AS n
    FROM queue_entries
)
UPDATE queue_entries q
   SET queue_number = numbered.n
  FROM numbered
 WHERE numbered.queue_entry_id = q.queue_entry_id;

ALTER TABLE queue_entries
  ALTER COLUMN queue_number SET NOT NULL,
  ALTER COLUMN patient_id   SET NOT NULL,
  ADD CONSTRAINT chk_queue_entries_queue_number CHECK (queue_number > 0);

-- CMP-APT-006: concurrent check-ins never share a ticket number. Scope is per doctor per day
-- (OD-M2-03 safe default PER_DOCTOR).
CREATE UNIQUE INDEX uq_queue_entries_daily_number
  ON queue_entries (doctor_id, queue_date, queue_number);

CREATE TRIGGER trg_queue_entries_updated_at
  BEFORE UPDATE ON queue_entries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------- 3. audit_logs
-- NULL only for rows written before this migration.
ALTER TABLE audit_logs
  ADD COLUMN actor_role     VARCHAR(30),
  ADD COLUMN correlation_id VARCHAR(100);
