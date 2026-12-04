-- ClinicCare M2 — migration 006 (expand-only)
--
-- 1. queue_entries.consultation_started_at (CONS §9.2): when the consultation actually began. In the
--    single-step flow it equals called_at; with QUEUE_TWO_STEP_CALL it is set by the separate "start" step.
--    Backfilled from called_at for entries that already reached IN_PROGRESS / COMPLETED.
-- 2. uq_queue_entries_active_appointment now also treats CALLED as active (one live entry per appointment).
-- 3. outbox_events status SUPERSEDED: a scheduled appointment.reminder_due that was withdrawn because the
--    appointment was rescheduled, cancelled or marked no-show before the reminder fell due.
--    The partial index finds an appointment's pending reminder without scanning the outbox.
--
-- Recovery: forward-only. The index swap happens inside this migration's transaction.

ALTER TABLE queue_entries ADD COLUMN consultation_started_at TIMESTAMPTZ;

UPDATE queue_entries
   SET consultation_started_at = called_at
 WHERE status IN ('IN_PROGRESS', 'COMPLETED') AND called_at IS NOT NULL;

DROP INDEX uq_queue_entries_active_appointment;
CREATE UNIQUE INDEX uq_queue_entries_active_appointment
  ON queue_entries (appointment_id)
  WHERE status IN ('WAITING', 'CALLED', 'IN_PROGRESS');

ALTER TABLE outbox_events DROP CONSTRAINT chk_outbox_events_status;
ALTER TABLE outbox_events ADD CONSTRAINT chk_outbox_events_status
  CHECK (status IN ('PENDING', 'PUBLISHED', 'UNROUTED', 'DEAD_LETTER', 'SUPERSEDED'));

CREATE INDEX ix_outbox_events_pending_reminder
  ON outbox_events ((payload ->> 'appointmentId'))
  WHERE event_type = 'appointment.reminder_due' AND status = 'PENDING';
