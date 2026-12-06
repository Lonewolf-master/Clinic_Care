# Changelog - PatientService

All notable changes to **PatientService** will be documented in this file.

## [Unreleased]
### Security
- Staff API Bearer authentication now verifies IdentityService RS256 tokens against the configured JWKS URL and issuer in production; patient portal tokens remain in their separate HS256 realm.
- Existing staff operations `createPatient`, `searchPatients`, `getPatient`, `updatePatient`, `deactivatePatient`, `downloadPatientPhoto`, `uploadPatientPhoto`, `getPatientBarcode`, `getPatientHistory`, and offline registration now veto a matching signed `deniedPermissions` action code before the existing role policy. Missing claims remain compatible as an empty deny list; patient-realm tokens, role mappings, and patient data projections are unchanged (SRS-SEC-03).
- For these staff actions, a present signed `permissions` allow-list must include the action before role policy; omission of the claim retains legacy role-based access.
### Added
- Added `jose` for production RS256/JWKS verification of IdentityService staff API tokens.
- Added PatientService production deployment configuration using the existing Postgres database with separate `patient_svc` and `patient_auth_svc` schemas, persistent photo storage, and a private Gateway upstream.
- Added migration `005_rename_service_schemas.sql` to preserve existing PatientService data while moving its legacy schemas to the dedicated service names.
- Added Swagger UI at `GET /docs` with `bearerAuth` Authorize flow and Try it out, gated by `API_DOCS_ENABLED` (AGENTS.md §7.3).
- Added `src/http/docs.js` for OpenAPI JSON and Swagger UI endpoints.
- Added complete OpenAPI 3.0.3 specification at `openapi/openapi.yaml` with all endpoints: staff patient management (`/api/v1/PatientServices`, `/{patientId}/photo`, `/{patientId}/barcode`, `/{patientId}/history`, `/offline-registrations`), patient portal auth (`/api/v1/patient-auth/register,login,otp/request,otp/verify,password/reset,refresh,logout`), patient portal profile (`/api/v1/patient-portal/me GET/PATCH, /me/photo GET/POST`).
- Added `swagger-ui-express` and `yaml` dependencies.
- Registered PatientService in API Gateway `services.json` with `routePrefixes` for `/api/v1/PatientServices`, `/api/v1/patient-auth`, `/api/v1/patient-portal`.
### Fixed
- `POST /api/v1/PatientServices` (`createPatient`, CMP-PAT-001/007/018) now rejects a stale `USE_EXISTING` selection with HTTP 409 `ERR_STALE_DUPLICATE_SELECTION` before inserting a patient or registration event. Its OpenAPI contract documents the runtime request fields and HTTP 200 existing / HTTP 201 new outcomes; staff Bearer authentication, ADMIN/NURSE access, and request format are unchanged, with the new 409 response clarifying stale-selection behavior.

## - 2026-12-04
### Added
- Initialized PatientService using standard Express MVC + OpenAPI architecture.
- Added health check and sample PatientService CRUD endpoints.
- Exposed raw OpenAPI specification at `GET /api-docs.json`.
