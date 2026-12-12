ALTER TABLE patient_svc.outbox_events
  DROP CONSTRAINT IF EXISTS outbox_events_status_check;

ALTER TABLE patient_svc.outbox_events
  ADD CONSTRAINT outbox_events_status_check
  CHECK (status IN ('PENDING', 'PUBLISHED', 'DEAD', 'UNROUTED'));
