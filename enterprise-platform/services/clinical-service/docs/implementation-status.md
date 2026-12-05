# Implementation status — clinical-svc (M3)

| Item | Status | Where |
|---|---|---|
| FR-CLN-01 / INT-CLN-01 Create encounter, SRS-BRL-02 active-patient check | Done (check skipped without `PATIENT_SVC_URL`, OD-CLN-006) | `src/services/encounter-service.js`, `src/clients/patient-client.js` |
| FR-CLN-02 / INT-CLN-02 SOAP notes, encrypted at rest | Done (AES-256-GCM, `CLINICAL_PHI_ENCRYPTION_KEY`) | `src/crypto/phi.js`, `PUT /encounters/{id}/soap` |
| FR-CLN-03 ICD-10 diagnoses, BR-CLN-02 one primary | Done; offline starter catalogue (about 140 codes) | `src/data/icd10.js`, `GET /icd10/search` |
| FR-CLN-04 Vital signs (several entries, BMI computed) | Done | migration 002 |
| FR-CLN-09 / SRS-BRL-03 Finalise, admin unlock with reason | Done in code and enforced by database trigger | migration 001 |
| BR-CLN-01 Assessment must contain an ICD-10 code to finalise | Done | `finaliseEncounter` |
| Audit (create, view, SOAP update, finalise, unlock) to identity-svc | Done through the outbox | `src/events/outbox.js` |
| FR-CLN-05 / INT-CLN-03 Prescriptions → `prescription.created.v1` | Done (batch 2); event sealed in the outbox, no `patientName` (OD-PHA-007) | `POST /encounters/{id}/prescriptions`, migration 004 |
| FR-CLN-06 / INT-CLN-04 Lab requests → `lab.request.created.v1` | Done (batch 2); test checked in the laboratory catalogue when `LABORATORY_SVC_URL` is set | `POST /encounters/{id}/lab-requests`, `src/clients/lab-catalogue-client.js` |
| FR-CLN-07 Referrals | Done (batch 2); reason and notes encrypted | `POST /encounters/{id}/referrals`, migration 006 |
| FR-CLN-08 Lab results in the encounter (`lab.result.validated.v1`) | Done (batch 2): request marked AVAILABLE; values stay in laboratory-svc | `POST /internal/events`; laboratory-svc routes the event here via `CLINICAL_SVC_URL` |

## Deviations from the specification (to be confirmed)

- Schema `clinical_svc` instead of `clinical_db`; shared SQL migrator instead of Flyway; paths under `/api/v1/...`.
- Spec error codes are returned as `error.details.reason` inside the platform codes: `PATIENT_NOT_ACTIVE` and
  `ASSESSMENT_MISSING_DIAGNOSIS` → 422 `ERR_BUSINESS_RULE`; `ENCOUNTER_FINALIZED` → 409 `ERR_CONFLICT`.
- Unlock without a reason returns 422 `ERR_VALIDATION` (api.md says 400).
- Vital signs are a separate table, several entries per encounter (OD-CLN-002 option 2).
- A second `isPrimary: true` diagnosis demotes the previous primary instead of being refused (OD-CLN-001, online case).
- `lab.request.created.v1` will carry `testId` (laboratory-svc requires a catalogue id); api.md only has `testName`.
- `prescription.created.v1` items will carry `drugId` (pharmacy-svc requires it); api.md items have only names.
- Prescription items stay JSONB, 1–50 entries (OD-CLN-005 option 1).
- Derived endpoints: `GET /encounters` (list), `DELETE /encounters/{id}/diagnoses/{diagnosisId}`, `GET /icd10/search`.

## New open decisions

- **OD-CLN-006 — Patient Service tokens.** PatientService verifies its own HS256 staff tokens, not identity-svc's RS256
  access tokens, so forwarding the doctor's token is refused today. Until it accepts identity tokens (or an internal
  lookup is added), leave `PATIENT_SVC_URL` empty: the SRS-BRL-02 check is skipped and a warning is logged at start-up.
- **OD-CLN-007 — Appointment lookup.** appointment-service has no get-by-id endpoint, so `appointmentId` is stored as
  given (one encounter per appointment is enforced) but not verified.
- **OD-CLN-003 — ICD-10 catalogue.** A curated starter list ships with the service; loading the full WHO release
  (and how to update it) is still open.
