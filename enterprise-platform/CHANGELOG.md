# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## [Unreleased]
### Changed
- Docker Compose: laboratory-service gets `CLINICAL_SVC_URL` so validated lab results reach clinical-service (FR-CLN-08); clinical-service batch 2 (prescriptions, lab requests, referrals, lab results) and pharmacy-service accepting `prescription.created.v1` without `patientName` (OD-PHA-007).
- EC2 production deployment now builds and runs Identity Service, routes Gateway identity endpoints to it, derives its DB URL from existing Postgres settings, and injects RS256/bootstrap credentials from GitHub Actions secrets; only pushes to `main` deploy.

### Added
- Identity invitation delivery now supports direct Brevo transactional email and prepared SMS delivery configuration; `.env`/Docker Compose wiring includes the Brevo API key, sender identity, and activation base URL.

### Fixed
- docker-compose: the gateway gets `APPOINTMENT_SERVICE_URL`, `IDENTITY_SERVICE_URL`, `PHARMACY_SERVICE_URL` (the names `services.json` reads); with the old `*_SVC_URL` names it fell back to `localhost` inside Docker and could not reach any service.
- identity-, appointment- and pharmacy-service `package-lock.json` regenerated for the Vitest 4.1.12 bump, so `npm ci` (Dockerfiles, CI) no longer fails on a lock mismatch.

### Added
- clinical-service (M3) added: port 3003, schema `clinical_svc`, Docker Compose service (needs `CLINICAL_PHI_ENCRYPTION_KEY`; `CLINICAL_DATABASE_URL` and `PATIENT_SVC_URL` optional) and gateway routes for `/api/v1/encounters` and `/api/v1/icd10`.
- laboratory-service (M4) added: port 3004, schema `laboratory_svc`, Docker Compose service (needs `LAB_PHI_ENCRYPTION_KEY`; `LABORATORY_DATABASE_URL` optional) and gateway routes for `/api/v1/test-catalogue` and `/api/v1/lab-requests`.
- Added `scripts/run-all.js` and root `npm run dev` / `npm start` scripts to launch the API Gateway and all microservices concurrently from `enterprise-platform/package.json`.
- Added ESLint, unit test, coverage, and containerized contract test scripts across `enterprise-platform`.
- Added `.dockerignore` and updated `docker-compose.yml` for workspace-based Docker builds.
### Fixed
- Fixed `create:service` script path in `enterprise-platform/package.json` to invoke `scripts/microservice.sh`.
- Updated `scripts/microservice.sh` to auto-register generated services into `gateway/api-gateway/src/config/services.json`, fix ESLint warnings, and generate unit tests.

## - 2026-12-04
### Added
- Initialized enterprise-platform monorepo structure.
- Added API Gateway with unified Swagger UI support.
- Added shared logger and event-schema workspaces.
