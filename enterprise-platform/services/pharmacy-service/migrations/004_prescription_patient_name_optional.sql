-- ClinicCare M5 — migration 004: prescription.patient_name becomes optional (OD-PHA-007).
--
-- clinical-svc owns prescriptions (FR-CLN-05) but stores only the patient's id; it cannot look the name up
-- while OD-CLN-006 (Patient Service token mismatch) is open. prescription.created.v1 may therefore arrive
-- without patientName; the queue then shows the patient by id. The column stays PHI when present.
--
-- Expand-only and repeat-safe (DROP NOT NULL on a nullable column is a no-op). Existing rows are unchanged.
-- Rollback: only after every NULL is backfilled or removed — ALTER TABLE prescription ALTER COLUMN
-- patient_name SET NOT NULL; otherwise forward-recover by keeping the column nullable.

ALTER TABLE prescription ALTER COLUMN patient_name DROP NOT NULL;
