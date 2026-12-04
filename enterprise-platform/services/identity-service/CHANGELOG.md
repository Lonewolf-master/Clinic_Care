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

### Known gaps
- User management, unlock, admin password reset, `GET /users/{id}`, audit query/export, internal audit append (next batch).
- Admin MFA (FR-IDN-04, blocked on OD-02); least-privilege DB role; signing-key rotation; events.
