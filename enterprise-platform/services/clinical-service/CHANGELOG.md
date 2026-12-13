# Changelog — clinical-service (clinical-svc, Module M3)

All notable changes to this service are documented here (Keep a Changelog).

## [Unreleased]

### Documentation
- New open decision OD-CLN-009: a local patient copy fed by PatientService events. It would give encounter creation its active-patient check (SRS-BRL-02) and prescriptions their patient name (pharmacy OD-PHA-007 option B), without a hard dependency on PatientService being up. The user chose the design on 2026-12-13: events carry only the patient id, clinical-svc fetches name and status from a service-only endpoint, and an unknown patient gets one live check. It is blocked on the PatientService owners (their OD-08), and no code changed. Files: `docs/06-decisions/open-decisions.md`; cross-reference in PatientService OD-08. Validation: documentation only.

### Security
- The staff routes now also enforce identity-svc's signed `permissions` allow-list and `deniedPermissions` veto
  (NFR-SEC-02, SRS-SEC-12), like the other services: an action needs the role (roles.js), the grant and no denial.
  Affected operations (required action in `x-required-permission`): `POST/GET /encounters`, `GET /encounters/{id}`,
  `PUT .../soap`, `POST .../vitals`, `POST/DELETE .../diagnoses`, `POST .../prescriptions`, `POST .../lab-requests`,
  `POST .../referrals`, `POST .../finalise`, `POST .../unlock`, `GET /icd10/search`. Not affected:
  `POST /internal/events` (internal token) and `/health*`.
- Claims: `permissions` absent → role-only check (pre-grant tokens); `deniedPermissions` absent → no denials; either
  present but malformed, including `null` → 401.
- With current identity-svc tokens the default ADMIN profile grants `UNLOCK_ENCOUNTER` only, so Admins can no longer
  read or list encounters (incl. decrypted SOAP) without an explicit DOCTOR or NURSE profile (OD-CLN-008).
- **Deploy after identity-svc migration 011** and plan token renewal: see identity-svc
  `docs/05-operations/migrations.md` ("Rolling out 011").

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

- Prescriptions (INT-CLN-03, FR-CLN-05): `POST /api/v1/encounters/{id}/prescriptions` (`createPrescription`), DOCTOR only,
  1–50 items each with a formulary `drugId` (once); queues `prescription.created.v1` for pharmacy-svc and audit
  `PRESCRIPTION_CREATED` in the same transaction. Items are immutable (database trigger). No `patientName` in the event (OD-PHA-007).
- Lab requests (INT-CLN-04, FR-CLN-06): `POST /api/v1/encounters/{id}/lab-requests` (`createLabRequest`), DOCTOR only; the test is
  confirmed in the laboratory-svc catalogue with the caller's token (unknown / withdrawn → 422, unreachable → 503) when
  `LABORATORY_SVC_URL` is set; `clinicalNotes` encrypted at rest; queues `lab.request.created.v1`.
- Referrals (FR-CLN-07): `POST /api/v1/encounters/{id}/referrals` (`createReferral`), DOCTOR only; reason and notes encrypted, never audited.
- Lab results (FR-CLN-08): `POST /api/v1/internal/events` (`receiveEvent`, `X-Internal-Token`) consumes `lab.result.validated.v1`
  idempotently and marks the lab request AVAILABLE, also on finalized encounters.
- `GET /api/v1/encounters/{id}` (`getEncounter`) now also returns `prescriptions`, `labRequests` and `referrals`. Additive change.
- Tests: `test/orders.test.js` (validation, roles, finalized-encounter 409, PHI at rest and out of audits, catalogue lookup, consumer idempotency).

### Security
- Outbox events that carry clinical text (`prescription.created.v1`, `lab.request.created.v1`) are stored sealed with
  `CLINICAL_PHI_ENCRYPTION_KEY` and opened only by the dispatcher when sending.

### Changed
- Config: `LABORATORY_SVC_URL` is now also used for the test catalogue lookup (empty → `testName` from the request is used).
