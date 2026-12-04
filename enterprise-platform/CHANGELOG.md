# Changelog

All notable platform-wide changes and infrastructure updates will be documented in this file.

## [Unreleased]
### Added
- **BREAKING CHANGE (appointment-service):** role names now follow identity-service (`DOCTOR`, `NURSE`, `LABORATORY`, `PHARMACY`, `CASHIER`, `ADMIN`); tokens must come from identity-service.
- identity-service: optional Admin MFA (TOTP, off by default, OD-02) and migration `005_mfa_totp.sql`.
- Docker Compose: appointment-service verifies tokens with identity-service's JWKS (`JWKS_URL`, `JWT_ISSUER=identity-svc`), reads doctors from identity-service with `IDENTITY_INTERNAL_TOKEN`, and starts after it.
- Docker Compose passes `INTERNAL_SERVICE_TOKEN` to identity-service (service-to-service audit append and token check).
- identity-service (M9) added: port 3002, schema `identity_svc`, Docker Compose service and gateway routes for `/api/v1/auth`, `/api/v1/users`, `/api/v1/audit-logs`.
- docker-compose: `appointment-service` takes `APPOINTMENT_DATABASE_URL` (e.g. Neon) and falls back to the local Postgres container.
- Local PostgreSQL 16 container in `docker-compose.yml` (host port 5433) with `platform/postgres/init/01-schemas.sql`; Neon remains the production target (switch via `DATABASE_URL`).
- `appointment-service` (M2) added to `docker-compose.yml` on port 3001, with the gateway pointing at it via `APPOINTMENT_SVC_URL`.

## - 2026-12-04
### Added
- Initialized enterprise-platform monorepo structure.
- Added API Gateway with unified Swagger UI support.
- Added shared logger and event-schema workspaces.
