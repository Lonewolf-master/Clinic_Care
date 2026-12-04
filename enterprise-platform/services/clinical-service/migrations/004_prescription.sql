-- ClinicCare M3 — migration 004: prescriptions (FR-CLN-05, BR-CLN-03, OD-CLN-005 option 1: JSONB items).
-- Created PENDING; the status after that belongs to the Pharmacy Service (SM-CLN-02). Items are not
-- editable after creation: a correction is a new prescription (pharmacy may already be dispensing).
CREATE TABLE prescription (
  prescription_id  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id     UUID         NOT NULL REFERENCES encounter (encounter_id) ON DELETE RESTRICT,
  patient_id       UUID         NOT NULL,
  prescribed_by    UUID         NOT NULL,
  prescribed_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  items            JSONB        NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 50),
  status           VARCHAR(30)  NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISPENSED', 'PARTIALLY_DISPENSED', 'CANCELLED'))
);

CREATE INDEX idx_presc_encounter ON prescription (encounter_id, prescribed_at);
CREATE INDEX idx_presc_patient   ON prescription (patient_id, prescribed_at DESC);
CREATE TRIGGER trg_presc_open BEFORE INSERT ON prescription FOR EACH ROW EXECUTE FUNCTION enforce_encounter_open();

CREATE OR REPLACE FUNCTION enforce_prescription_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'prescriptions cannot be deleted' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.items IS DISTINCT FROM OLD.items OR NEW.encounter_id IS DISTINCT FROM OLD.encounter_id
     OR NEW.patient_id IS DISTINCT FROM OLD.patient_id OR NEW.prescribed_by IS DISTINCT FROM OLD.prescribed_by
     OR NEW.prescribed_at IS DISTINCT FROM OLD.prescribed_at THEN
    RAISE EXCEPTION 'prescription items and identity are immutable' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_presc_immutable BEFORE UPDATE OR DELETE ON prescription FOR EACH ROW EXECUTE FUNCTION enforce_prescription_immutable();
