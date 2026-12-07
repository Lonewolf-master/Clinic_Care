DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    EXECUTE 'CREATE EXTENSION pg_trgm';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_db') THEN
    EXECUTE 'CREATE SCHEMA patient_db';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_db') THEN
    EXECUTE 'CREATE SCHEMA patient_auth_db';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS patient_db.clinic_id_counters (
  year integer PRIMARY KEY,
  last_value integer NOT NULL CHECK (last_value BETWEEN 1 AND 999999)
);

CREATE TABLE IF NOT EXISTS patient_db.patients (
  patient_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id varchar(20) NOT NULL UNIQUE,
  first_name varchar(100) NOT NULL,
  last_name varchar(100) NOT NULL,
  name_normalized text NOT NULL,
  date_of_birth date NOT NULL CHECK (date_of_birth <= CURRENT_DATE),
  sex varchar(10) NOT NULL CHECK (sex IN ('MALE','FEMALE','OTHER')),
  phone_number varchar(15) NOT NULL,
  alternate_phone varchar(15),
  address varchar(500),
  village_neighbourhood varchar(200) NOT NULL,
  next_of_kin_name varchar(200) NOT NULL,
  next_of_kin_phone varchar(15) NOT NULL,
  emergency_contact_name varchar(200),
  emergency_contact_phone varchar(15),
  email varchar(254),
  national_id_number varchar(50),
  insurance_number varchar(50),
  blood_group varchar(10) NOT NULL DEFAULT 'UNKNOWN' CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-','UNKNOWN')),
  photo_url varchar(500),
  preferred_language varchar(5) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','fr')),
  registration_channel varchar(20) NOT NULL DEFAULT 'CLINIC_DESK' CHECK (registration_channel IN ('CLINIC_DESK','PATIENT_PORTAL','OFFLINE_TABLET')),
  status varchar(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','DECEASED')),
  deactivation_reason varchar(500),
  registered_by uuid,
  registered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  clinic_id_assigned_at timestamptz,
  provisional_patient_id uuid,
  CHECK (status = 'ACTIVE' OR deactivation_reason IS NOT NULL),
  CHECK (registration_channel = 'PATIENT_PORTAL' OR registered_by IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS patients_name_trgm_idx ON patient_db.patients USING gin (name_normalized gin_trgm_ops);
CREATE INDEX IF NOT EXISTS patients_phone_idx ON patient_db.patients(phone_number);
CREATE INDEX IF NOT EXISTS patients_name_dob_idx ON patient_db.patients(name_normalized,date_of_birth);
CREATE INDEX IF NOT EXISTS patients_dob_idx ON patient_db.patients(date_of_birth);
