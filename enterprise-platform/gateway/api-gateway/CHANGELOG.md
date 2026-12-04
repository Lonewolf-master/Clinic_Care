# Changelog - api-gateway
## [Unreleased]
### Added
- Proxy `/api/v1/appointments`, `/api/v1/queue` (incl. SSE stream) and `/api/v1/schedule-config` to appointment-service, rewriting `/api/v1/` to `/api/`. New env var `APPOINTMENT_SVC_URL` (default `http://localhost:3001`).

## - 2026-12-04
### Added
- Express API Gateway with correlation ID injection and unified Swagger UI at /api-docs.
