# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## [Unreleased]
### Added
- `docker-compose.yml`: one-shot `patient-service-migrate` job (`node scripts/migrate.js`); `patient-service` starts only after it completes, and no longer gets `RUN_MIGRATIONS`. PatientService staff auth now uses identity's JWKS (see `services/PatientService/CHANGELOG.md`).
- Added Caddy (`caddy:2-alpine`) with automatic `sslip.io` HTTPS termination (`PUBLIC_DOMAIN`, e.g. `16.170.211.187.sslip.io`) into `docker-compose.prod.yml` and `.github/workflows/ci.yml`, forwarding `frontend:8080` and trusting the `172.30.240.0/24` proxy subnet in `api-gateway`.
### Fixed
- Removed the hardcoded `ipv4_address: 172.30.240.2` from `frontend` in `docker-compose.prod.yml` (`api-gateway` already trusts `172.30.240.0/24`), resolving Docker IPAM `Address already in use` collisions with the long-running `postgres` container on `clinic-internal`.
- Removed host port bindings from `frontend` and `api-gateway` in `docker-compose.prod.yml` so all traffic routes internally from `caddy` (`80`/`443`) to `frontend:8080` and `api-gateway:8000` over `clinic-internal`, preventing host `Address already in use` conflicts.
- Prevented `frontend` and `api-gateway` EC2 host port `8000` collision when `PROD_PORT=8000` is configured for Cloudflare Tunnel by auto-assigning `GATEWAY_PORT=8001` (unless `PROD_GATEWAY_PORT` is explicitly set) and rejecting duplicate explicit ports in `.github/workflows/ci.yml`.
### Changed
- Root `.env.example`: PatientService no longer takes `PATIENT_STAFF_JWT_SECRET`; `PATIENT_STAFF_JWT_AUDIENCE` is now empty (identity tokens carry no `aud`, so the old `cliniccare-staff-portal` value rejects every staff login; clear it in existing `.env` files); added `PATIENT_JWKS_URL` and `PATIENT_JWT_ISSUER`; the portal secrets are empty by default (portal off).
- Docker Compose / root `.env.example`: PatientService gets `STAFF_JWT_PUBLIC_KEY` (`PATIENT_STAFF_JWT_PUBLIC_KEY`, optional pinned identity public key) and `JWKS_ALLOW_HTTP` (`PATIENT_JWKS_ALLOW_HTTP`, default `true` in compose for the local `enterprise-net`); outside compose a plain-http JWKS on another host is refused unless allowed explicitly.
- Docker Compose: laboratory-service gets `CLINICAL_SVC_URL` so validated lab results reach clinical-service (FR-CLN-08); clinical-service batch 2 (prescriptions, lab requests, referrals, lab results) and pharmacy-service accepting `prescription.created.v1` without `patientName` (OD-PHA-007).
- EC2 production deployment now builds and runs Identity Service, routes Gateway identity endpoints to it, derives its DB URL from existing Postgres settings, and injects RS256/bootstrap credentials from GitHub Actions secrets; only pushes to `main` deploy.

### Added
- Identity invitation delivery supports direct Brevo transactional email; production deployment sources the API key from a GitHub Actions secret and sender identity/activation base URL from production variables.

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
