# Changelog - api-gateway
<<<<<<< HEAD
## [Unreleased]
### Added
- Proxy `/api/v1/auth`, `/api/v1/users`, `/api/v1/audit-logs` to identity-service (`IDENTITY_SVC_URL`, default `http://localhost:3002`); `/api/v1/internal/*` is not routed.
- Proxy `/api/v1/appointments`, `/api/v1/queue` (incl. SSE stream) and `/api/v1/schedule-config` to appointment-service, rewriting `/api/v1/` to `/api/`. New env var `APPOINTMENT_SVC_URL` (default `http://localhost:3001`).
=======

## [Unreleased]
### Added
- Added unit tests covering `GET /health`, `x-correlation-id` propagation, and 404 handling.
### Changed
- Hardened `Dockerfile` with multi-stage Node 22 Alpine build, non-root user (`appuser`), and `/health` `HEALTHCHECK`.
>>>>>>> cfb9694 (CI/CD pipeline)

## - 2026-12-04
### Added
- Express API Gateway with correlation ID injection and unified Swagger UI at /api-docs.
