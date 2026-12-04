CREATE TABLE IF NOT EXISTS patient_db.offline_registrations (
  provisional_patient_id uuid PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  patient_id uuid,
  status varchar(10) NOT NULL,
  created_offline_at timestamptz NOT NULL,
  processed_at timestamptz NOT NULL,
  result jsonb NOT NULL
);
