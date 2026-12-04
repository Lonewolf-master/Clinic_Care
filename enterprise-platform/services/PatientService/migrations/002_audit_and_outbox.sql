CREATE TABLE IF NOT EXISTS patient_db.patient_audit_history (
  history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patient_db.patients(patient_id),
  changed_by uuid NOT NULL,
  change_type varchar(30) NOT NULL CHECK (change_type IN ('STAFF_UPDATE','PATIENT_SELF_UPDATE','DEACTIVATION')),
  previous_values jsonb NOT NULL,
  new_values jsonb NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS patient_db.access_audit_log (
  audit_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid NOT NULL,
  role varchar(20) NOT NULL,
  action varchar(100) NOT NULL,
  resource_type varchar(50) NOT NULL,
  resource_id varchar(64),
  source_ip inet NOT NULL,
  outcome varchar(20) NOT NULL CHECK (outcome IN ('SUCCESS','FAILURE','DENIED')),
  details jsonb,
  correlation_id uuid
);
CREATE OR REPLACE FUNCTION patient_db.reject_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit tables are append-only';
END;
$$;
DROP TRIGGER IF EXISTS patient_audit_no_change ON patient_db.patient_audit_history;
CREATE TRIGGER patient_audit_no_change BEFORE UPDATE OR DELETE ON patient_db.patient_audit_history
  FOR EACH ROW EXECUTE FUNCTION patient_db.reject_audit_mutation();
DROP TRIGGER IF EXISTS patient_audit_no_truncate ON patient_db.patient_audit_history;
CREATE TRIGGER patient_audit_no_truncate BEFORE TRUNCATE ON patient_db.patient_audit_history
  FOR EACH STATEMENT EXECUTE FUNCTION patient_db.reject_audit_mutation();
DROP TRIGGER IF EXISTS access_audit_no_change ON patient_db.access_audit_log;
CREATE TRIGGER access_audit_no_change BEFORE UPDATE OR DELETE ON patient_db.access_audit_log
  FOR EACH ROW EXECUTE FUNCTION patient_db.reject_audit_mutation();
DROP TRIGGER IF EXISTS access_audit_no_truncate ON patient_db.access_audit_log;
CREATE TRIGGER access_audit_no_truncate BEFORE TRUNCATE ON patient_db.access_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION patient_db.reject_audit_mutation();
CREATE TABLE IF NOT EXISTS patient_db.outbox_events (
  event_id uuid PRIMARY KEY,
  event_name varchar(60) NOT NULL,
  payload jsonb NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PUBLISHED','DEAD')),
  attempts integer NOT NULL DEFAULT 0,
  last_error varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_status_created_idx ON patient_db.outbox_events(status,created_at);
