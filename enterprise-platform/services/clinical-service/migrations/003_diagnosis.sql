-- ClinicCare M3 — migration 003: diagnoses (FR-CLN-03, BR-CLN-02, SRS-BRL-03).
-- At most one primary per encounter (unique partial index); the API demotes the previous primary when a
-- new one is set (BR-CLN-02 option "demote", see open-decisions.md). Locked when the encounter is FINALIZED.
CREATE TABLE diagnosis (
  diagnosis_id       UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id       UUID          NOT NULL REFERENCES encounter (encounter_id) ON DELETE RESTRICT,
  icd10_code         VARCHAR(10)   NOT NULL CHECK (icd10_code ~ '^[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$'),
  icd10_description  VARCHAR(255)  NOT NULL,
  is_primary         BOOLEAN       NOT NULL DEFAULT FALSE,
  recorded_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  recorded_by        UUID          NOT NULL
);

CREATE UNIQUE INDEX uix_one_primary_diagnosis ON diagnosis (encounter_id) WHERE is_primary;
CREATE UNIQUE INDEX uix_diagnosis_code ON diagnosis (encounter_id, icd10_code);
CREATE INDEX idx_diag_encounter ON diagnosis (encounter_id, recorded_at);
CREATE TRIGGER trg_diag_open BEFORE INSERT OR UPDATE OR DELETE ON diagnosis FOR EACH ROW EXECUTE FUNCTION enforce_encounter_open();
