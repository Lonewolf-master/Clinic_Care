-- ClinicCare M3 — migration 005: lab requests (FR-CLN-06, FR-CLN-08, BR-CLN-04, SM-CLN-03).
-- lab_request_id is the id the Laboratory Service receives in lab.request.created.v1 and sends back in
-- lab.result.validated.v1. test_id references the Laboratory Service's test catalogue (it is required by
-- that consumer); test_name is a display copy. clinical_notes is PHI ciphertext.
-- Status mirrors the lab: PENDING until lab.result.validated.v1 marks it AVAILABLE.
CREATE TABLE lab_request (
  lab_request_id       UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id         UUID          NOT NULL REFERENCES encounter (encounter_id) ON DELETE RESTRICT,
  patient_id           UUID          NOT NULL,
  requested_by         UUID          NOT NULL,
  requested_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  test_id              UUID          NOT NULL,
  test_name            VARCHAR(255)  NOT NULL,
  urgency              VARCHAR(10)   NOT NULL DEFAULT 'ROUTINE' CHECK (urgency IN ('ROUTINE', 'URGENT', 'STAT')),
  clinical_notes       TEXT,
  status               VARCHAR(30)   NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'AVAILABLE')),
  result_available_at  TIMESTAMPTZ,
  validated_by         UUID,
  CONSTRAINT chk_available CHECK ((status = 'AVAILABLE') = (result_available_at IS NOT NULL))
);

CREATE INDEX idx_lab_encounter ON lab_request (encounter_id, requested_at);
CREATE INDEX idx_lab_patient   ON lab_request (patient_id, requested_at DESC);
CREATE TRIGGER trg_lab_open BEFORE INSERT ON lab_request FOR EACH ROW EXECUTE FUNCTION enforce_encounter_open();

-- Only the result status may change (from the lab's event), once, and the order itself never changes.
CREATE OR REPLACE FUNCTION enforce_lab_request_rules() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'lab requests cannot be deleted' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.encounter_id IS DISTINCT FROM OLD.encounter_id OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
     OR NEW.requested_by IS DISTINCT FROM OLD.requested_by OR NEW.requested_at IS DISTINCT FROM OLD.requested_at
     OR NEW.test_id IS DISTINCT FROM OLD.test_id OR NEW.test_name IS DISTINCT FROM OLD.test_name
     OR NEW.urgency IS DISTINCT FROM OLD.urgency OR NEW.clinical_notes IS DISTINCT FROM OLD.clinical_notes THEN
    RAISE EXCEPTION 'a lab request cannot be edited' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.status = 'AVAILABLE' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.result_available_at IS DISTINCT FROM OLD.result_available_at) THEN
    RAISE EXCEPTION 'an available result cannot change' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_lab_rules BEFORE UPDATE OR DELETE ON lab_request FOR EACH ROW EXECUTE FUNCTION enforce_lab_request_rules();
