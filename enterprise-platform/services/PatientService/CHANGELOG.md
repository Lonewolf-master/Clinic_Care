# Changelog - PatientService

All notable changes to **PatientService** will be documented in this file.

## [Unreleased]
### Security
- Production staff API requests verify IdentityService RS256 access tokens through its JWKS endpoint; patient portal tokens remain in their separate HS256 realm.
- Existing staff operations `createPatient`, `searchPatients`, `getPatient`, `updatePatient`, `deactivatePatient`, `downloadPatientPhoto`, `uploadPatientPhoto`, `getPatientBarcode`, `getPatientHistory`, and offline registration now veto a matching signed `deniedPermissions` action code before the existing role policy. Missing claims remain compatible as an empty deny list; patient-realm tokens, role mappings, and patient data projections are unchanged (SRS-SEC-03).
- For these staff actions, a present signed `permissions` allow-list must include the action before role policy; omission of the claim retains legacy role-based access.
### Added
- Added PatientService to the production Compose stack behind the Gateway, with shared Postgres storage, health-gated startup, migration-on-start, and persistent photo storage.
- Added a migration that renames legacy registry/auth schemas to `patient_svc` and `patient_auth_svc` without dropping data.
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
