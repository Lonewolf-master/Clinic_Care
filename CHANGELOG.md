# ClinicCare Changelog

## [Unreleased]

### Added
- Added workspace-wide `AGENTS.md` instructions for live todo tracking, contradiction and clarity gates, documentation synchronization, changelog requirements, validation rules and completion summaries for AI coding assistants.

### Fixed
- The backend Dependency Scan gate (`npm audit --omit=dev --audit-level=high`) is green again: the high `unzipper` Zip Slip advisory (`GHSA-2756-j7rr-9464`, reached via `exceljs`) is neutralised with an `overrides` pin to `unzipper@^0.12.5`, and the dev-only critical advisories (maternity `vitest` 3.2.7 `@vitest/mocker` path traversal, `tinypool` prototype-pollution chain) were removed by aligning maternity's test runner to vitest 4.1.12. See `enterprise-platform/CHANGELOG.md` and the service changelogs.
- `npm test` for the backend workspaces is now self-sufficient: when no PostgreSQL answers on the test port, the database-backed suites (identity, appointment, clinical, laboratory, pharmacy) boot an embedded PostgreSQL 16 for the run via `enterprise-platform/shared/test-db` and still use a reachable `TEST_DATABASE_URL` (e.g. the CI service container) when provided. Previously the suites failed with `ECONNREFUSED 127.0.0.1:5433` wherever the CI database service was absent. All workspace tests pass.
- Production Compose/CI coverage was expanded to the local application service set and shared secret names were normalized. Deployment is not yet ready: Billing's migration approval, Reporting's database ownership, and provisioning of existing EC2 PostgreSQL volumes conflict with current service documentation. See `docs/open-decisions.md`; no production deployment was performed.
- Merged `main` into `Wisdom`, reconciled deployment, service configuration and frontend conflicts, corrected the identity-service changelog, and pointed the gateway's local PatientService target to port 8002 rather than Clinical Service's port 3003. Backend and frontend tests pass.
- Applied CodeRabbit review fixes across specifications, Identity recovery, Admin workspace, PostgreSQL 16 compatibility, TLS validation, and Brevo/Patient utility configuration.
