# Changelog — identity-service (identity-svc, ClinicCare M9)

All notable changes to this service. Format: Keep a Changelog.

## [Unreleased]
### Added
- Service replaced the generated scaffold with the platform structure (ES modules, Express, `pg`, `jose`, `bcryptjs`), port 3002, private schema `identity_svc`.
- Migrations `001`–`004`: enums, `users`, `refresh_tokens` (hashed, rotation chain), append-only `audit_logs` (UPDATE/DELETE/TRUNCATE blocked by triggers, SRS-SEC-10), `processed_events`.
- `POST /api/v1/auth/login` (INT-IDN-01): generic 401 for every bad login (SRS-ERR-07), lockout on the 5th consecutive failure (SRS-BRL-09), restricted password-change token after an Admin reset (SRS-SEC-09).
- `POST /api/v1/auth/refresh` (INT-IDN-02) with rotation and reuse detection; `POST /api/v1/auth/logout` (INT-IDN-03); `POST /api/v1/auth/change-password` (SRS-BRL-08).
- RS256 access tokens (`sub`, `username`, `role`, `iss`, `iat`, `exp`, `jti`) and `GET /api/v1/auth/jwks`; HS256 supported with a ≥ 256-bit secret.
- Audit entries for every login outcome, lock, refresh, logout and password change, with source IP and correlation id; no passwords or tokens.
- First Admin created at startup from `BOOTSTRAP_ADMIN_USERNAME` / `BOOTSTRAP_ADMIN_PASSWORD` (must change password).
- English/French error messages (`Accept-Language`), SRS-ERR-01 envelope, JSON logs, `/health/live`, `/health/ready`, `/health`.
- OpenAPI 3.0.3 contract `openapi/openapi.yaml`, Swagger UI at `/docs` (`API_DOCS_ENABLED`); contract test.
- Tests: 45 (Vitest + Supertest against local Postgres).

### Added (batch 2)
- `GET /api/v1/users` (`listUsers`), `POST /api/v1/users` (`createUser`), `GET /api/v1/users/{id}` (`getUser`), `PUT /api/v1/users/{id}` (`updateUser`), `POST /api/v1/users/{id}/unlock` (`unlockUser`), `POST /api/v1/users/{id}/reset-password` (`resetUserPassword`) — FR-IDN-05/06, SRS-SEC-09. ADMIN only (`getUser` also with `X-Internal-Token`). Role change / deactivation revokes sessions; an Admin cannot change their own role/status or reset their own password; the last active Admin cannot be removed.
- `GET /api/v1/audit-logs` (`queryAuditLogs`) and `GET /api/v1/audit-logs/export` (`exportAuditLogs`, CSV, audited `AUDIT_EXPORT`) — FR-IDN-03, SRS-SEC-14.
- `POST /api/v1/internal/audit-logs` (`appendAuditEntry`, idempotent on `eventId` via `processed_events`) and `POST /api/v1/internal/auth/validate` (`validateToken`) — NFR-SEC-03, SRS §6.2. Not routed by the gateway.
- Config: `INTERNAL_SERVICE_TOKEN` (≥ 32 bytes); also passed through Docker Compose. OpenAPI 0.2.0. Tests: 75.

### Fixed
- The `ACCOUNT_LOCKED` audit entry could be written several times when wrong passwords arrived at once; the lock is now decided under a row lock.

### Known gaps
- Admin MFA (FR-IDN-04, blocked on OD-02); least-privilege DB role; signing-key rotation; published events (OD-08); PDF export.
- Layering: routes call application services directly; AGENTS.md §3 controller / validator / repository split not yet applied.
