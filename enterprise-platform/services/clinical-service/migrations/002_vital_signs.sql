-- ClinicCare M3 — migration 002: vital signs (FR-CLN-04, OD-CLN-002: separate table, many per encounter).
-- BMI is computed by the database from weight and height.
CREATE TABLE vital_signs (
  vital_signs_id    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id      UUID          NOT NULL REFERENCES encounter (encounter_id) ON DELETE RESTRICT,
  temperature       NUMERIC(4,1)  CHECK (temperature BETWEEN 25 AND 45),
  bp_systolic       SMALLINT      CHECK (bp_systolic BETWEEN 40 AND 300),
  bp_diastolic      SMALLINT      CHECK (bp_diastolic BETWEEN 20 AND 200),
  pulse_rate        SMALLINT      CHECK (pulse_rate BETWEEN 20 AND 300),
  respiratory_rate  SMALLINT      CHECK (respiratory_rate BETWEEN 4 AND 80),
  o2_saturation     NUMERIC(4,1)  CHECK (o2_saturation BETWEEN 50 AND 100),
  weight_kg         NUMERIC(5,2)  CHECK (weight_kg > 0 AND weight_kg <= 500),
  height_cm         NUMERIC(5,1)  CHECK (height_cm >= 20 AND height_cm <= 260),
  bmi               NUMERIC(5,2)  GENERATED ALWAYS AS (
                      CASE WHEN height_cm > 0 AND weight_kg IS NOT NULL
                           THEN ROUND(weight_kg / POWER(height_cm / 100.0, 2), 2) END
                    ) STORED,
  recorded_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  recorded_by       UUID          NOT NULL,
  CONSTRAINT chk_bp_pair CHECK ((bp_systolic IS NULL) = (bp_diastolic IS NULL) AND (bp_systolic IS NULL OR bp_systolic > bp_diastolic)),
  CONSTRAINT chk_any_vital CHECK (num_nonnulls(temperature, bp_systolic, pulse_rate, respiratory_rate, o2_saturation, weight_kg, height_cm) > 0)
);

CREATE INDEX idx_vs_encounter ON vital_signs (encounter_id, recorded_at);
CREATE TRIGGER trg_vs_open BEFORE INSERT OR UPDATE OR DELETE ON vital_signs FOR EACH ROW EXECUTE FUNCTION enforce_encounter_open();
