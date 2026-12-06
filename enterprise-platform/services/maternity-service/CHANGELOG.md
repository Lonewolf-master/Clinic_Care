# Changelog

## [Unreleased]
### Fixed
- Added a standalone `package-lock.json` so Docker builds install the same dependency versions every time; the Dockerfile now installs with `npm ci --omit=dev` instead of `npm install`. No API, schema or runtime configuration change.

### Added
- Added the initial staff-only Maternity Service for CMP-MAT-01..15 / FR-ANC-* / FR-MAT-* with PostgreSQL migrations, staff-scoped APIs, versioned outbox events, OpenAPI documentation, tests, Docker configuration, and an open-decision register.
- Added gated, configuration-driven ANC schedule, reminder, partograph, and delivery capabilities; no clinical schedule, range, template, or retention period is assumed.
- Added readiness/liveness endpoints, Neon-compatible connection configuration pinned to `maternity_db`, and controlled migration tooling.

### Security
- Enforced staff-audience JWT validation, Nurse/Doctor-only clinical writes, ADMIN read-only access, external patient validation, correlation IDs, minimal event payloads, and no patient-plane routes.

### Operational notes
- Shared workspace packages named in the source prompt (`common-middleware`, `db-client`, `validation-schemas`, and `event-bus`) are not present in this repository. This service uses the available `express`, `pg`, `jose`, and local adapters; no missing shared packages were fabricated.
- Production readiness remains blocked on the decisions listed in `OPEN_DECISIONS.md`, central audit/event transport configuration, and clinical protocol/template approvals.
