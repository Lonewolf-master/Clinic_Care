# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## [Unreleased]
### Fixed
- `npm test` no longer fails with `ECONNREFUSED 127.0.0.1:5433` on machines without a PostgreSQL on the test port. The database-backed suites (identity, appointment, clinical, laboratory, pharmacy) now share a vitest `globalSetup` (`shared/test-db`) that reuses a reachable `TEST_DATABASE_URL` unchanged — the CI service container is still preferred — and otherwise boots an embedded PostgreSQL 16 cluster for the run and removes it afterwards. Rationale: `npm test` must stay self-sufficient wherever it runs (the CI `Run npm test` step has no service container), and the suites keep exercising the real database semantics (per-suite schemas, triggers, partial unique indexes, row locks) instead of skipping or mocking them. Test-only dependency (`embedded-postgres`, pinned to the 16.x line to match `postgres:16-alpine`); no runtime or stack change. All 611 workspace tests pass with and without an external database. Documented in `enterprise-platform/README.md`.
### Changed
- Added production Compose blocks, image builds, and CI migration steps for the local application services, and normalized shared secret names. Deployment remains blocked: Reporting's documented database/migration contract conflicts with the shared `clinic_care` URL, Billing migration is explicitly unapproved, and init scripts do not provision an existing EC2 volume. Recorded the decision in `docs/open-decisions.md`; do not deploy this stack until resolved. Focused PatientService tests passed (63); production Compose rendered with placeholders; PostgreSQL bootstrap passed `bash -n`.
- The all-services CI test job now starts a healthy PostgreSQL 16 service on the `localhost:5433` endpoint expected by database-backed workspace tests, preventing connection-refused failures when the pipeline runs `npm test`.
- Runtime services and migration jobs now consume one shared `DATABASE_URL` and one shared `DATABASE_MIGRATION_URL`; local host-run services translate the Compose database hostname, while production CI constructs both URLs once from common credentials.
- Production deployment passes configured Identity invitation delivery, TOTP MFA, and Cloudinary settings from GitHub Actions through the generated `.env` and Compose. Removed dormant Notification SMS gateway settings because no sender consumes them; delivery remains unimplemented.
- Updated source documentation and reconciliation guidance for the approved account-lockout, payment-idempotency, offline-cash, conflict-review, and clinical-immutability decisions. Changed local PostgreSQL to 16, made Billing/Reporting local TLS settings explicit, corrected PatientService `.env` loading, and secured Brevo utilities by loading API keys from configuration.
- `scripts/run-all.js` now uses a shared root `DATABASE_URL` as a fallback; service-local and service-prefixed `*_DATABASE_URL` values take precedence. It fans universal auth/configuration values into local services while retaining service-prefixed overrides. Production database URLs remain service-specific where least privilege requires it.

### Deployment
- maternity-service is deployed to EC2: `.github/workflows/ci.yml` gains a `test-maternity-service` job (the deploy waits for it), builds and pushes `clinic-care-maternity-service`, and runs `maternity-migrator` after the PatientService migrations, restoring the shared services if it fails. `docker-compose.prod.yml` adds `maternity-service`, `maternity-migrator`, and the Gateway's `MATERNITY_SVC_URL`, so `/api/v1/maternity` is routed in production. Requires two new production secrets, `PROD_MATERNITY_DATABASE_URL` and `PROD_MATERNITY_MIGRATION_DATABASE_URL`, and two database roles: see `services/maternity-service/docs/05-operations/deployment.md`. The deployment stops before touching the host until they exist.

### Security
- Replaced the shared PostgreSQL bootstrap credential with separate IdentityService and PatientService runtime/migration roles, injected Identity's pinned public signing key into PatientService, and aligned staff JWTs on the `cliniccare-staff-apis` audience.
### Changed
- CI runs the PatientService unit, API, view, and security suites on pull requests and before production deployment; a failed test job prevents deployment.
- Production migrations now run as controlled one-off deployment steps before application services start; PatientService's schema rename requires stopping old schema consumers first.
- Production deploy refuses a superseded release: the deploy job's first step reads the current tip of `main` and fails, before any image build, migration, or host access, when the run's commit is no longer that tip. Concurrency queues `main` runs but does not order them, and the job-level `if` is evaluated too early to hold the check, so a run that was superseded while waiting could previously deploy an older SHA over a newer release. No API, schema or runtime configuration change.
- A re-run of a failed deployment may proceed when its commit is no longer the tip of `main`, but only to resume its own release: the deploy job requires the `.clinic-care-release` marker written by host preparation to still name that commit, and refuses on a different release, a missing marker, a running PatientService, or a failed `docker compose ps`. A release displaced by an unfinished successor keeps its claim in `.clinic-care-release.previous`, so takeover begins at the successor's host preparation rather than at its success, and the start step waits for health before clearing either marker. A rerun of a current-tip run skips the ownership gate so ordinary retries stay possible. A new `workflow_dispatch` cannot bypass the check. The PatientService runbook now names who owns that recovery and requires migration 005's state to be established first.
- The superseded-release check bounds its GitHub API call with `--connect-timeout 10 --max-time 30`, so a hung request fails the deploy job through the existing error handler instead of stalling it.
### Added
- Forgot-password and OTP verification flow (identity-service): new endpoints `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/verify-reset-code`, `POST /api/v1/auth/reset-password`, `POST /api/v1/auth/resend-reset-code` for password reset via 6-digit OTP (Email/SMS only per OD-11).
- Production deployment builds and runs PatientService, routes Gateway traffic to `patient-service:8002`, and verifies staff API tokens with pinned IdentityService key material; portal JWTs and PatientService secrets remain separate.
- Added Caddy (`caddy:2-alpine`) with automatic `sslip.io` HTTPS termination (`PUBLIC_DOMAIN`, e.g. `16.170.211.187.sslip.io`) into `docker-compose.prod.yml` and `.github/workflows/ci.yml`, forwarding `frontend:8080` and trusting the `172.30.240.0/24` proxy subnet in `api-gateway`.
### Fixed
- `docker-compose.yml`: reporting endpoints no longer return 503 "Reporting schema is unavailable" locally. A one-shot `reporting-service-migrate` job creates reporting's read model (tables and append-only triggers) before reporting-service starts, and reporting-service waits for it. The job migrates by itself only the host named by `REPORTING_AUTO_MIGRATE_HOST` (set to the local compose `postgres`, separate from the TLS exemption), and fails when the read model's append-only triggers are missing or would not fire; a `REPORTING_DATABASE_URL` pointing elsewhere is left unchanged unless the reviewed deployment step sets `REPORTING_MIGRATIONS_APPROVED=true`, so start-up behaves as before for external databases. The unused `DB_SCHEMA` and `RUN_MIGRATIONS` settings were removed. See `services/reporting-service/CHANGELOG.md`.
- `docker-compose.yml`: maternity-service and reporting-service now start. maternity-service gets a one-shot `maternity-service-migrate` job, `PATIENT_SERVICE_URL` and `EVENT_BUS_OPTIONAL` (no consumer of its events yet); reporting-service gets `JWKS_ALLOW_HTTP` and `DATABASE_TLS_DISABLED_HOST: postgres` (TLS may be skipped only for that local host) for the local stack and `API_DOCS_ENABLED` now defaults to `false` (production refuses `true`). Root `.env.example` updated to match. Both services now verify identity-service tokens (see their CHANGELOGs). maternity-service authorises by action code (`VIEW_PREGNANCY`, `ENROL_PREGNANCY`, `RECORD_ANC_VISIT`, `RECORD_LABOUR`), granted by identity-service migration 012 to the Doctor and Nurse profiles: accounts with only the default Reception or Admin profile are refused. Deploy identity-service first; compose now waits for identity-service to be healthy (migrations applied) and passes `EVENT_BUS_TOKEN` and `JWKS_ALLOW_HTTP` to maternity-service.
- Removed the hardcoded `ipv4_address: 172.30.240.2` from `frontend` in `docker-compose.prod.yml` (`api-gateway` already trusts `172.30.240.0/24`), resolving Docker IPAM `Address already in use` collisions with the long-running `postgres` container on `clinic-internal`.
- Removed host port bindings from `frontend` and `api-gateway` in `docker-compose.prod.yml` so all traffic routes internally from `caddy` (`80`/`443`) to `frontend:8080` and `api-gateway:8000` over `clinic-internal`, preventing host `Address already in use` conflicts.
- Prevented `frontend` and `api-gateway` EC2 host port `8000` collision when `PROD_PORT=8000` is configured for Cloudflare Tunnel by auto-assigning `GATEWAY_PORT=8001` (unless `PROD_GATEWAY_PORT` is explicitly set) and rejecting duplicate explicit ports in `.github/workflows/ci.yml`.
### Changed
- Docker Compose: laboratory-service gets `CLINICAL_SVC_URL` so validated lab results reach clinical-service (FR-CLN-08); clinical-service batch 2 (prescriptions, lab requests, referrals, lab results) and pharmacy-service accepting `prescription.created.v1` without `patientName` (OD-PHA-007).
- EC2 production deployment now builds and runs Identity Service, routes Gateway identity endpoints to it, derives its DB URL from existing Postgres settings, and injects RS256/bootstrap credentials from GitHub Actions secrets; only pushes to `main` deploy.

### Added
- Identity invitation delivery supports direct Brevo transactional email; production deployment sources the API key from a GitHub Actions secret and sender identity/activation base URL from production variables.

### Changed
- Brevo sender email updated from `noreply@divinewisdomorima.com` to `divinewisdomorima@gmail.com` (verified single sender in Brevo) across `.env`, `.env.example`, `docker-compose.yml`, `test-brevo-delivery.js`, and documentation; production GitHub Actions variable `PROD_IDENTITY_BREVO_SENDER_EMAIL` must be updated to `divinewisdomorima@gmail.com` in the `production` environment.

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
