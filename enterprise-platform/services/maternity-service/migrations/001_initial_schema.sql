CREATE TABLE pregnancies (
  pregnancy_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL,
  enrollment_date date NOT NULL DEFAULT CURRENT_DATE,
  lmp_date date NOT NULL,
  edd_date date NOT NULL,
  edd_provenance varchar(32) NOT NULL CHECK (edd_provenance IN ('LMP_PLUS_280', 'CLINICIAN_ENTERED')),
  gravidity integer NOT NULL CHECK (gravidity >= 1),
  parity integer NOT NULL CHECK (parity >= 0),
  blood_group varchar(10),
  rhesus_factor varchar(15),
  previous_obstetric_history text,
  status varchar(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DELIVERED', 'TERMINATED', 'LOST_TO_FOLLOW_UP')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pregnancies_patient_idx ON pregnancies (patient_id, created_at DESC);
CREATE INDEX pregnancies_status_idx ON pregnancies (status);

CREATE TABLE antenatal_visits (
  antenatal_visit_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pregnancy_id uuid NOT NULL REFERENCES pregnancies(pregnancy_id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL,
  visit_number integer NOT NULL CHECK (visit_number >= 1),
  visit_date timestamptz NOT NULL,
  gestational_age_weeks integer CHECK (gestational_age_weeks BETWEEN 0 AND 42),
  observations jsonb NOT NULL DEFAULT '{}'::jsonb,
  risk_flag boolean NOT NULL DEFAULT false,
  risk_description text,
  clinical_notes text,
  next_visit_date date,
  schedule_override_reason text,
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CHECK (risk_flag = false OR (risk_description IS NOT NULL AND length(trim(risk_description)) > 0))
);
CREATE INDEX antenatal_visits_pregnancy_date_idx ON antenatal_visits (pregnancy_id, visit_date, antenatal_visit_id);
CREATE INDEX antenatal_visits_patient_idx ON antenatal_visits (patient_id, visit_date DESC);

CREATE TABLE anc_schedules (
  schedule_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pregnancy_id uuid NOT NULL REFERENCES pregnancies(pregnancy_id) ON DELETE RESTRICT,
  protocol_id text NOT NULL,
  protocol_version text NOT NULL,
  dating_method text NOT NULL,
  scheduled_dates jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX anc_schedules_pregnancy_idx ON anc_schedules (pregnancy_id, created_at DESC);

CREATE TABLE labour_episodes (
  labour_episode_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pregnancy_id uuid NOT NULL REFERENCES pregnancies(pregnancy_id) ON DELETE RESTRICT,
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  status text NOT NULL DEFAULT 'OPEN',
  location text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX labour_episodes_pregnancy_idx ON labour_episodes (pregnancy_id, started_at DESC);

CREATE TABLE partograph_observations (
  observation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  labour_episode_id uuid NOT NULL REFERENCES labour_episodes(labour_episode_id) ON DELETE RESTRICT,
  observed_at timestamptz NOT NULL,
  time_scale text,
  observations jsonb NOT NULL,
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partograph_episode_time_idx ON partograph_observations (labour_episode_id, observed_at, observation_id);

CREATE TABLE delivery_records (
  delivery_record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pregnancy_id uuid NOT NULL REFERENCES pregnancies(pregnancy_id) ON DELETE RESTRICT,
  labour_episode_id uuid REFERENCES labour_episodes(labour_episode_id) ON DELETE RESTRICT,
  mode_of_delivery text,
  delivered_at timestamptz NOT NULL,
  birth_weight numeric(7, 2),
  baby_sex text,
  apgar_1_minute integer,
  apgar_5_minute integer,
  complications text,
  attending_staff uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (birth_weight IS NULL OR birth_weight >= 0)
);
CREATE INDEX delivery_records_pregnancy_idx ON delivery_records (pregnancy_id, delivered_at DESC);

CREATE TABLE outbox_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  event_version text NOT NULL,
  correlation_id text,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PUBLISHED', 'UNROUTED', 'DEAD_LETTER')),
  retry_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX outbox_due_idx ON outbox_events (status, next_attempt_at, created_at);

CREATE TABLE request_idempotency (
  idempotency_key text NOT NULL,
  operation_scope text NOT NULL,
  response_body jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (operation_scope, idempotency_key)
);
