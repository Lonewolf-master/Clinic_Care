-- ClinicCare M4 — migration 004 (expand-only): lab staff notes on the result.
-- INT-LAB-03 sends notes with the result ("Sample appeared haemolysed"). They are kept apart from
-- clinical_notes (the ordering doctor's note from lab.request.created.v1) so neither overwrites the
-- other. PHI: AES-256-GCM ciphertext written by the application (SRS-SEC-06).
ALTER TABLE lab_request ADD COLUMN result_notes TEXT;
