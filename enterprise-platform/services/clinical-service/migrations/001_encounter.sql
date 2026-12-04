-- ClinicCare M3 — migration 001: encounters (FR-CLN-01, FR-CLN-02, FR-CLN-09, SM-CLN-01, SRS-BRL-03).
-- Schema clinical_svc (platform convention; database-schema.md says clinical_db / Flyway V003.xxx).
-- SOAP columns hold AES-256-GCM ciphertext written by the application (security-privacy.md), so the
-- 4 000-character limits are checked in the API, not by CHECK constraints on ciphertext length.

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE encounter (
  encounter_id      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id        UUID         NOT NULL,
  doctor_id         UUID         NOT NULL,
  appointment_id    UUID,
  encounter_type    VARCHAR(20)  NOT NULL CHECK (encounter_type IN ('OPD', 'ANC', 'EMERGENCY', 'FOLLOW_UP', 'PROCEDURE')),
  status            VARCHAR(20)  NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'FINALIZED')),
  started_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  soap_subjective   TEXT,
  soap_objective    TEXT,
  soap_assessment   TEXT,
  soap_plan         TEXT,
  soap_updated_at   TIMESTAMPTZ,
  soap_updated_by   UUID,
  finalized_at      TIMESTAMPTZ,
  finalized_by      UUID,
  unlocked_at       TIMESTAMPTZ,   -- last admin unlock (the reason is in the audit log only)
  unlocked_by       UUID,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_finalized_consistency CHECK (
    (status = 'FINALIZED' AND finalized_at IS NOT NULL AND finalized_by IS NOT NULL)
    OR (status = 'OPEN' AND finalized_at IS NULL AND finalized_by IS NULL)
  ),
  CONSTRAINT chk_unlock_pair CHECK ((unlocked_at IS NULL) = (unlocked_by IS NULL))
);

CREATE INDEX idx_encounter_patient ON encounter (patient_id, started_at DESC);
CREATE INDEX idx_encounter_doctor  ON encounter (doctor_id, started_at DESC);
CREATE INDEX idx_encounter_status  ON encounter (status);
-- One encounter per appointment (an appointment is consulted once).
CREATE UNIQUE INDEX uix_encounter_appointment ON encounter (appointment_id) WHERE appointment_id IS NOT NULL;

CREATE TRIGGER trg_encounter_updated_at BEFORE UPDATE ON encounter FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- SRS-BRL-03 in the database, not only the API: a FINALIZED encounter cannot change except through
-- the unlock transition; identity columns never change; encounters are never deleted.
CREATE OR REPLACE FUNCTION enforce_encounter_rules() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'encounters cannot be deleted' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.patient_id IS DISTINCT FROM OLD.patient_id OR NEW.doctor_id IS DISTINCT FROM OLD.doctor_id
     OR NEW.appointment_id IS DISTINCT FROM OLD.appointment_id OR NEW.encounter_type IS DISTINCT FROM OLD.encounter_type
     OR NEW.started_at IS DISTINCT FROM OLD.started_at OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'encounter identity columns are immutable' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.status = 'FINALIZED' THEN
    IF NEW.status = 'FINALIZED' THEN
      RAISE EXCEPTION 'ENCOUNTER_FINALIZED: a finalized encounter can no longer change' USING ERRCODE = 'check_violation';
    END IF;
    -- unlock (FINALIZED -> OPEN): only the status, finalized_* and unlocked_* columns may change
    IF NEW.soap_subjective IS DISTINCT FROM OLD.soap_subjective OR NEW.soap_objective IS DISTINCT FROM OLD.soap_objective
       OR NEW.soap_assessment IS DISTINCT FROM OLD.soap_assessment OR NEW.soap_plan IS DISTINCT FROM OLD.soap_plan
       OR NEW.unlocked_at IS NULL THEN
      RAISE EXCEPTION 'ENCOUNTER_FINALIZED: unlock may only reopen the encounter' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_encounter_rules BEFORE UPDATE OR DELETE ON encounter FOR EACH ROW EXECUTE FUNCTION enforce_encounter_rules();

-- Child rows (vitals, diagnoses, prescriptions, lab requests, referrals) are only written while the
-- encounter is OPEN (SM-CLN-01). Used by triggers in the following migrations.
CREATE OR REPLACE FUNCTION enforce_encounter_open() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  enc_status TEXT;
BEGIN
  SELECT status INTO enc_status FROM encounter WHERE encounter_id = COALESCE(NEW.encounter_id, OLD.encounter_id);
  IF enc_status = 'FINALIZED' THEN
    RAISE EXCEPTION 'ENCOUNTER_FINALIZED: % rows cannot change on a finalized encounter', TG_TABLE_NAME USING ERRCODE = 'check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
