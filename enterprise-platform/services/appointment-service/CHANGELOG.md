# Changelog - appointment-service

All notable changes to **appointment-service** (ClinicCare M2 — Appointment & Queue Management) are documented here.

## [Unreleased]
### Added
- Ported the M2 implementation from commit `6fd461b` (`backend/appointment-svc`) into the enterprise-platform layout, replacing the generated scaffold.
  - Endpoints (mounted at `API_PREFIX`, default `/api`; exposed publicly by the gateway as `/api/v1/...`):
    `POST /appointments` (INT-APT-01), `GET /appointments` (INT-APT-02), `PUT /appointments/{id}/checkin` (INT-APT-03),
    `GET /queue` (INT-APT-04), `GET /queue/stream` (SSE), `PUT /appointments/{id}/cancel` (INT-APT-05 [PROPOSED]),
    `PUT /appointments/{id}/no-show` (INT-APT-06 [PROPOSED]), `POST /queue/walk-in` (INT-APT-07 [PROPOSED]),
    `PUT /queue/{id}/call` (INT-APT-08 [PROPOSED]), `GET|PUT /schedule-config` (INT-APT-09/10 [PROPOSED]),
    `POST /internal/events[/encounter-finalised]` (OD-08 HTTP prototype), `GET /health`.
  - Migrations `001_initial_schema.sql`, `002_seed_default_schedule_config.sql` in private schema `appointment_svc`
    (BR-APT-01 and BR-APT-04 partial unique indexes). Applied at startup when `RUN_MIGRATIONS=true`.
  - JWT auth (HS256 `JWT_SECRET` or `JWKS_URL`), SPEC §1.4 role matrix, BR-APT-10 own-queue check.
  - 244 automated tests (Vitest + Supertest) against an isolated `appointment_svc_test` schema.
### Changed
- Imported the M2 documentation set (CC-M2-SPEC-v1.0 + CC-M2-CONS-v1.1 synthesis) into `docs/` per AGENTS.md §14; updated paths, port (3001), local DB URL and compose service name to match this repo.
- Default port `5002` → `3001`; package renamed `appointment-svc` → `appointment-service`.
### Known gaps (not yet implemented — see services/docs)
- Reschedule + `appointment_history` (CMP-APT-003), queue-entry cancel (CMP-APT-010), transactional outbox / `processed_events`,
  immutable `queue_number`, OD-M2 feature flags, OpenAPI contract + `/docs`, `/health/live` + `/health/ready`,
  Correlation-ID propagation, structured logging.
