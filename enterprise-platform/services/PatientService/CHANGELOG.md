# Changelog - PatientService

All notable changes to **PatientService** will be documented in this file.

## [Unreleased]
### Security
- BREAKING CHANGE: staff endpoints (`/api/v1/patients/*` and the `/staff/patients` pages) now accept only identity-service access tokens: RS256, verified against identity's JWKS (`JWKS_URL`), issuer `JWT_ISSUER` (`identity-svc`). Tokens signed with the old shared `STAFF_JWT_SECRET` (HS256) are rejected with 401, as are tokens from another issuer or key, expired tokens, and password-change / MFA tokens (they carry `scope` and no role). The audience is checked only when `STAFF_JWT_AUDIENCE` is set, because identity tokens carry no `aud`. Signed `permissions` / `deniedPermissions` are applied as before. An unreachable JWKS returns 503 `ERR_SERVICE_UNAVAILABLE` instead of 401. Added the `jose` dependency. Migration: sign in through identity-service and send its access token; `STAFF_JWT_SECRET` is no longer read, and `scripts/mint-dev-token.js` (which signed with it) was removed.
### Changed
- Configuration: `JWKS_URL` and `JWT_ISSUER` are now required. `PATIENT_JWT_SECRET` and `OTP_HMAC_SECRET` are optional and must be set together; when both are empty (the docker-compose default) the patient portal, which is out of scope for now, is switched off and its `/portal` pages and `/api/v1/patient-auth/*`, `/api/v1/patient-portal/*` endpoints return 404. Secrets are used byte-for-byte (no trimming). Patient-realm tokens keep the base release's issuer (`JWT_ISSUER`), so old and new replicas accept each other's portal and password-reset tokens during a mixed rollout; the new optional `PATIENT_JWT_ISSUER` overrides it (empty = no issuer). The root `.env.example` no longer sets `PATIENT_STAFF_JWT_SECRET` or a staff audience (`PATIENT_STAFF_JWT_AUDIENCE=cliniccare-staff-portal` would reject every identity login) and adds `PATIENT_JWKS_URL` / `PATIENT_JWT_ISSUER`; operators who copied the old template must clear `PATIENT_STAFF_JWT_AUDIENCE`.
- Staff pages (`/staff/patients`) now answer 503 when identity's signing keys are unreachable, instead of redirecting to the login page.
### Fixed
- The service did not start under docker-compose: it required `STAFF_JWT_SECRET`, `PATIENT_JWT_SECRET` and `OTP_HMAC_SECRET`, which compose leaves empty, and its image lacked `openapi/`, which the docs route reads at start-up. The Dockerfile now copies `openapi/`.
- The `patient_db` / `patient_auth_db` schemas were never created under docker-compose (`RUN_MIGRATIONS` was set but nothing read it). Migrations now run as a controlled deployment step, never from the server (AGENTS.md §5.4, §13.10): `npm run migrate`, or the new one-shot `patient-service-migrate` compose job that `patient-service` waits for. `RUN_MIGRATIONS` is no longer used. The runner applies pending files (001–004, unchanged) in one transaction under an advisory lock and records them in `patient_db.schema_migrations`; on first run it copies this service's rows from the old `public.schema_migrations` with their original `applied_at`, so an existing database is not replayed. The old table is left in place. Deployment order: run the migration step, then start the new version. Recovery: no schema change is made by this release; to roll back, deploy the previous version (it still reads `public.schema_migrations`).
- Added a standalone `package-lock.json` so Docker builds install the same dependency versions every time; its Dockerfile already ran `npm ci --omit=dev`, which failed without a lockfile and stopped `docker compose up --build` for the whole platform. No API, schema or runtime configuration change.
### Security
- Existing staff operations `createPatient`, `searchPatients`, `getPatient`, `updatePatient`, `deactivatePatient`, `downloadPatientPhoto`, `uploadPatientPhoto`, `getPatientBarcode`, `getPatientHistory`, and offline registration now veto a matching signed `deniedPermissions` action code before the existing role policy. Missing claims remain compatible as an empty deny list; patient-realm tokens, role mappings, and patient data projections are unchanged (SRS-SEC-03).
- For these staff actions, a present signed `permissions` allow-list must include the action before role policy; omission of the claim retains legacy role-based access.
### Added
- Added Swagger UI at `GET /docs` with `bearerAuth` Authorize flow and Try it out, gated by `API_DOCS_ENABLED` (AGENTS.md §7.3).
- Added `src/http/docs.js` for OpenAPI JSON and Swagger UI endpoints.
- Added complete OpenAPI 3.0.3 specification at `openapi/openapi.yaml` with all endpoints: staff patient management (`/api/v1/PatientServices`, `/{patientId}/photo`, `/{patientId}/barcode`, `/{patientId}/history`, `/offline-registrations`), patient portal auth (`/api/v1/patient-auth/register,login,otp/request,otp/verify,password/reset,refresh,logout`), patient portal profile (`/api/v1/patient-portal/me GET/PATCH, /me/photo GET/POST`).
- Added `swagger-ui-express` and `yaml` dependencies.
- Registered PatientService in API Gateway `services.json` with `routePrefixes` for `/api/v1/PatientServices`, `/api/v1/patient-auth`, `/api/v1/patient-portal`.

## - 2026-12-04
### Added
- Initialized PatientService using standard Express MVC + OpenAPI architecture.
- Added health check and sample PatientService CRUD endpoints.
- Exposed raw OpenAPI specification at `GET /api-docs.json`.
