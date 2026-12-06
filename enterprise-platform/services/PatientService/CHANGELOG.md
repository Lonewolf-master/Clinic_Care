# Changelog - PatientService

All notable changes to **PatientService** will be documented in this file.

## [Unreleased]
### Security
- BREAKING CHANGE: staff endpoints (`/api/v1/patients/*` and the `/staff/patients` pages) now accept only identity-service access tokens: RS256, verified against identity's JWKS (`JWKS_URL`), issuer `JWT_ISSUER` (`identity-svc`). Tokens signed with the old shared `STAFF_JWT_SECRET` (HS256) are rejected with 401, as are tokens from another issuer or key, expired tokens, and password-change / MFA tokens (they carry `scope` and no role). The audience is checked only when `STAFF_JWT_AUDIENCE` is set, because identity tokens carry no `aud`. Signed `permissions` / `deniedPermissions` are applied as before. An unreachable JWKS returns 503 `ERR_SERVICE_UNAVAILABLE` instead of 401. Added the `jose` dependency. Migration: sign in through identity-service and send its access token; `STAFF_JWT_SECRET` is no longer read, and `scripts/mint-dev-token.js` (which signed with it) was removed.
### Changed
- Configuration: `JWKS_URL` and `JWT_ISSUER` are now required. `PATIENT_JWT_SECRET` and `OTP_HMAC_SECRET` are optional and must be set together; when both are empty (the docker-compose default) the patient portal, which is out of scope for now, is switched off and its `/portal` pages and `/api/v1/patient-auth/*`, `/api/v1/patient-portal/*` endpoints return 404. Patient-realm tokens no longer carry the staff issuer.
### Fixed
- The service did not start under docker-compose: it required `STAFF_JWT_SECRET`, `PATIENT_JWT_SECRET` and `OTP_HMAC_SECRET`, which compose leaves empty, and its image lacked `openapi/`, which the docs route reads at start-up. The Dockerfile now copies `openapi/`.
- `RUN_MIGRATIONS=true` (set by docker-compose) now applies pending migrations at start-up, under an advisory lock; before, nothing read it and the `patient_db` / `patient_auth_db` schemas were never created. Applied migrations are tracked in `patient_db.schema_migrations` instead of `public.schema_migrations`; `npm run migrate` uses the same runner.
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
