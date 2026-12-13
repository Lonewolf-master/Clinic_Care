# Changelog — laboratory-service (laboratory-svc, Module M4)

All notable changes to this service are documented here (Keep a Changelog).

## [Unreleased]
### Changed
- Reviewed-revision precondition for result correction and validation (raised by the laboratory workspace PR reviews, 2026-12-13). Migration `005_result_revision.sql` (expand-only, repeat-safe) adds `lab_request.result_revision`. It starts at 0, rows that already have a result start at 1, and every result entry or correction increments it under the row lock. Requests return it as `resultRevision`. `PUT /api/v1/lab-requests/{id}/result` and `PUT /{id}/validate` accept an optional `expectedResultRevision`, the revision the caller displayed (0 for "no result yet"). If a result was saved since, the call returns `409 ERR_CONFLICT` (details.reason `RESULT_CHANGED`) and nothing is saved or released. A validator can release only the revision they reviewed, and a stale correction cannot overwrite a newer one, even when two writes share a timestamp. An earlier draft compared the millisecond `resultEnteredAt`, which could collide. Release is irreversible, which is why this is enforced at commit. The field is optional, so existing callers are unaffected. A malformed value is a 422 validation error. The revision is advanced by a database trigger (`trg_lab_request_result_revision`) on any change to a result column, not by the service. Otherwise an older laboratory-service still running during the deploy, since migrations run first, or after a rollback could change a result without moving the revision, letting a stale correction or an unreviewed release through (third PR review). Writers cannot set or rewind the revision. Rollback keeps the column and the trigger. The backfill skips released (AVAILABLE) and cancelled rows, which migration 002 makes immutable. An earlier draft updated them, so 005 failed on any database that already held a released result (fourth PR review); a new upgrade test (`test/migrations.test.js`) migrates such a database through 005, and it fails on the earlier draft. A deploy-pipeline gap that this failure would have exposed (no restore step after a laboratory migration failure) is recorded as OD-LAB-013. OpenAPI: `ERR_CONFLICT` added to the error-code enum. The value is never echoed. Files: `src/validators/lab-request-validators.js`, `src/services/lab-request-service.js`, `src/repositories/lab-request-repository.js`, `src/models/lab-request.js`, `src/http/i18n.js` (EN/FR `RESULT_CHANGED`). Contract: OpenAPI (`resultRevision`, `expectedResultRevision`, `409 ResultChanged`) and `docs/03-interfaces/api.md`. Open decisions: OD-LAB-011 (recording the identity check on the server) and OD-LAB-012 (encrypted result history). Tests: 5 in `test/results.test.js` (revision increments; stale release refused then fresh one released; stale correction refused even with an identical timestamp; stale first entry refused; optional and malformed) and 1 for the trigger (writes made directly to the table, as an older service would, still advance the revision, so stale entry and release tokens are refused; a writer cannot rewind it). `npx vitest run`: 6 files and 66 tests passed against local Postgres. Migration 005 was applied twice to the test schema without error, leaving one trigger.
- Corrected the operations configuration reference to match runtime settings: `LAB_PHI_ENCRYPTION_KEY` is a required 32-byte hex/Base64 key, `JWKS_URL` points to Identity, and `JWT_SECRET` is for local tests only. Host-run mapping is documented in the platform README; no secret placeholder was added to `.env.example`. Documentation reviewed against `src/config.js` and `src/crypto/secret-box.js`; `git diff --check` passed.
- `lab.result.validated.v1` is now also delivered to clinical-svc (`POST {CLINICAL_SVC_URL}/api/v1/internal/events`, FR-CLN-08)
  besides the Notification Service. New optional env var `CLINICAL_SVC_URL` (empty → not sent there). An event with several
  consumers is PUBLISHED only once every configured consumer accepted it; a retry resends to all (consumers deduplicate by eventId).
### Security
- Existing `GET /api/lab-requests` (`listLabRequests`), `GET /api/lab-requests/{id}` (`getLabRequest`), `PUT /api/lab-requests/{id}/status` (`updateLabRequestStatus`), `/result` (`enterLabResult`), `/validate` (`validateLabResult`), `/report` (`getLabReport`), and test-catalogue operations (`listTests`, `createTest`, `getTest`, `updateTest`, `deactivateTest`) now veto matching signed `deniedPermissions` action codes before existing role checks. Missing claims default to empty; PHI filtering and role mappings remain unchanged (NFR-SEC-02, SRS-SEC-12).
- When present, signed `permissions` must include the route action before the unchanged role and PHI-filtering checks; absence preserves legacy role-based access.
### Added
- Service on the platform conventions: Express MVC layering, response envelopes, English/French messages, health probes,
  OpenAPI 3.0.3 contract at `/docs/openapi.json` with Swagger UI at `/docs`, Dockerfile (port 3004).
- Migrations 001–003 (schema `laboratory_svc`): `test_catalogue` (code unique among active tests), `lab_request` with the
  status machine enforced by trigger (forbidden transitions, frozen AVAILABLE / CANCELLED rows, no deletes), outbox and inbox.
- PHI encryption at rest (SRS-SEC-06): clinical notes, results, report URLs and validation notes are sealed with AES-256-GCM
  (`LAB_PHI_ENCRYPTION_KEY`) before they reach the database.
- Test catalogue (FR-LAB-06): `GET/POST /api/v1/test-catalogue`, `GET/PUT /api/v1/test-catalogue/{id}`,
  `PUT /api/v1/test-catalogue/{id}/deactivate` — Admin manages, lab staff and doctors read.
- Intake (FR-LAB-01, SRS-INT-28): `POST /api/v1/internal/events` consumes `lab.request.created.v1`, idempotently, and
  snapshots the test's reference range (OD-LAB-003 Option 2).
- Worklist and detail (INT-LAB-01, SRS-BRL-04): STAT first; doctors see released results only; admin sees no PHI;
  cancelled hidden by default (OD-LAB-004 Option 1); PHI reads audited.
- Status (INT-LAB-02, FR-LAB-02): specimen receipt (server time), start processing, cancellation with a reason.
- Outbox dispatcher: audit entries to identity-svc; `lab.result.validated.v1` to the Notification Service when configured.

- Migration 004: `result_notes` (lab notes on the result, kept apart from the doctor's order notes).
- Result entry (INT-LAB-03, FR-LAB-03): `PUT /api/v1/lab-requests/{id}/result` — value and/or file URL, flag against the
  reference-range snapshot (CRITICAL_LOW / CRITICAL_HIGH), correction before validation, first entry starts processing
  (OD-LAB-005). Out of range without confirmation → warning, nothing saved; with confirmation → saved and audited as
  `LAB_RESULT_OUT_OF_RANGE_OVERRIDE` (SRS-ERR-06).
- Validation and release (INT-LAB-04, SRS-BRL-04): `PUT /api/v1/lab-requests/{id}/validate` — VALIDATED then AVAILABLE in
  one transaction, `lab.result.validated.v1` queued in the same commit (identifiers only).
- Printable report (FR-LAB-05, OD-LAB-002): `GET /api/v1/lab-requests/{id}/report` — server-side HTML, escaped, not cached,
  validator name from identity-svc when reachable, audited.
