# Changelog — clinical-service (clinical-svc, Module M3)

All notable changes to this service are documented here (Keep a Changelog).

## [Unreleased]

### Added
- Service on the platform conventions: Express MVC layering, response envelopes, English/French messages, health probes,
  OpenAPI 3.0.3 contract at `/docs/openapi.json` with Swagger UI at `/docs`, Dockerfile (port 3003).
- Migrations 001–007 (schema `clinical_svc`): encounter (finalized-lock and immutability enforced by trigger, no deletes),
  vital signs (BMI computed), diagnoses (one primary per encounter), prescriptions, lab requests, referrals, outbox and inbox.
- PHI encryption at rest: SOAP sections sealed with AES-256-GCM (`CLINICAL_PHI_ENCRYPTION_KEY`) before they reach the database.
- Encounters (FR-CLN-01, INT-CLN-01): `POST /api/v1/encounters` with the SRS-BRL-02 active-patient check against the Patient
  Service (503 when unreachable); list with filters; `GET /api/v1/encounters/{id}` (audited PHI read).
- SOAP notes (FR-CLN-02, INT-CLN-02): `PUT /api/v1/encounters/{id}/soap`, partial updates, 4 000 characters per section.
- Vital signs (FR-CLN-04): `POST /api/v1/encounters/{id}/vitals`, doctors and nurses, plausibility checks.
- Diagnoses (FR-CLN-03, BR-CLN-02): add / remove, exactly one primary; offline ICD-10 search `GET /api/v1/icd10/search`
  over a bundled starter catalogue.
- Finalise / admin unlock (FR-CLN-09, SRS-BRL-03, BR-CLN-01): ICD-10 code required in the assessment; finalized encounters
  reject every write with 409; unlock needs a reason, recorded in the audit log.
- Outbox dispatcher: audit entries to identity-svc; `prescription.created.v1` to pharmacy-svc and `lab.request.created.v1`
  to laboratory-svc (used from the next batch).

### Not yet
- Prescriptions (INT-CLN-03), lab requests (INT-CLN-04), referrals (FR-CLN-07), lab results in the encounter (FR-CLN-08).
