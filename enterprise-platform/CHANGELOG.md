# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## [Unreleased]
### Added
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
