# Changelog

## [Unreleased]
### Security
- BREAKING CHANGE: every `/api/v1/maternity` operation is authorised by action code, not by role alone. Affected operations: `listPregnanciesByPatient`, `getPregnancySummary`, `listAncVisits` (`VIEW_PREGNANCY`); `enrollPregnancy` (`ENROL_PREGNANCY`); `recordAncVisit`, `recalculateAncSchedule` (`RECORD_ANC_VISIT`); `openLabourEpisode`, `recordPartographObservation`, `printPartograph`, `recordDeliveryOutcome` (`RECORD_LABOUR`). A request passes only when the role may hold the action (`src/permissions.js`, matching identity-service's catalogue), the signed `permissions` allow-list (when present) includes it, and `deniedPermissions` does not. identity's default profiles grant the codes to Doctor and Nurse only (identity migration 012): an account with only the default Reception (Nurse role, restricted bundle) or Admin profile now gets 403; an Admin explicitly given a Doctor or Nurse profile gets that profile's codes. Tokens without a `permissions` claim (local HS256) keep the role check, so ADMIN may still read there. Malformed `permissions` / `deniedPermissions` claims refuse the token. Deploy after identity-service migration 012; under docker-compose, maternity-service now waits for identity-service to be healthy (its readiness includes applied migrations).
- Known limit: a denial or profile change made in identity-service applies here when the caller's access token is renewed (at most `ACCESS_TOKEN_TTL_SEC`, 15 minutes by default). Tokens are verified locally without introspection, as in the other services.
- A plain-http `JWKS_URL` is refused unless it points at localhost or `JWKS_ALLOW_HTTP=true` is set (docker-compose sets it for `enterprise-net`). `engines.node` is now `>=22` (jose 6 dropped Node 18; the image already runs Node 22).
### Fixed
- The service did not start under docker-compose (`STAFF_JWT_SECRET ... received undefined`) and could not verify identity-service tokens. Staff tokens are now identity-service access tokens: RS256 against `JWKS_URL`, issuer `JWT_ISSUER` (`STAFF_JWT_ISSUER` overrides it), audience checked only when `STAFF_JWT_AUDIENCE` is set (identity tokens carry no `aud`), and any `scope` (password-change, MFA challenge) refused. Without `JWKS_URL`, the HS256 `STAFF_JWT_SECRET` mode remains for local development and is refused in production. Added the `jose` dependency. Migration: send identity-service access tokens; production needs `JWKS_URL` and an issuer instead of `STAFF_JWT_SECRET`.
- Production can start without `EVENT_BUS_URL` when `EVENT_BUS_OPTIONAL=true` is set: outbox events are then kept as `UNROUTED` (as before when no transport was configured), because no service consumes maternity events yet. Without the flag, production still requires `EVENT_BUS_URL`.
- Migrations never ran under docker-compose (`RUN_MIGRATIONS` was set but nothing read it). The new one-shot `maternity-service-migrate` compose job runs `src/db/migrate-cli.js` before the service starts; the CLI now needs only `DATABASE_URL`. docker-compose also passes `PATIENT_SERVICE_URL`, which the service reads for patient lookups (it only received `PATIENT_SVC_URL`).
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
