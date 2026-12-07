# Maternity Service

Staff-only service for pregnancy/ANC records, schedule intents, labour observations, delivery outcomes, audit references, and versioned reporting events. It owns no patient master data and has no patient-plane routes.

## Local development

Requires Node.js 18+, PostgreSQL 16, and the workspace dependencies. Copy `.env.example` to `.env`, use a local database, and set a random staff JWT secret of at least 32 bytes.

```sh
npm install
npm run migrate
npm test
npm run dev
```

The service listens on port `8008`. Liveness is `/health/live`; readiness is `/health/ready`. API documentation is available at `/docs` and `/docs/openapi.json` when enabled. The service must be routed only through the Staff API Gateway.

## Configuration

Set `DATABASE_URL` to the Maternity database connection string. Staff tokens are identity-service access tokens: set `JWKS_URL` (identity's `/api/v1/auth/jwks`) and `JWT_ISSUER` (`identity-svc`; `STAFF_JWT_ISSUER` overrides it); they are verified as RS256, any `scope` (password-change, MFA challenge) is refused, and the audience is checked only when `STAFF_JWT_AUDIENCE` is set. Each route requires an action code (`VIEW_PREGNANCY`, `ENROL_PREGNANCY`, `RECORD_ANC_VISIT`, `RECORD_LABOUR`; see `src/permissions.js`) in the token's signed `permissions`, not denied, on top of the role: identity's default profiles grant them to Doctor and Nurse only, so accounts with only the default Reception or Admin profile are refused (an Admin explicitly given a Doctor or Nurse profile gets that profile's codes). A denial made in identity-service applies here once the caller's access token is renewed (at most 15 minutes by default). Patient lookups forward the caller's identity token to PatientService, so they work only with a PatientService release that accepts identity-service tokens; with one that accepts only its own HS256 staff tokens, enrolment and pregnancy lookups answer 503 (nothing is written). `EVENT_BUS_TOKEN` is sent only over https or to localhost unless `EVENT_BUS_ALLOW_HTTP=true`. Events parked while no transport was configured (`UNROUTED`, `NO_EVENT_BUS_URL`) are requeued automatically when the service starts with `EVENT_BUS_URL` set. Without `JWKS_URL`, `STAFF_JWT_SECRET` (HS256, at least 32 bytes) is accepted for local development only. Production requires `JWKS_URL`, an issuer, `PATIENT_SERVICE_URL`, and `EVENT_BUS_URL`, unless `EVENT_BUS_OPTIONAL=true` accepts keeping outbox events as `UNROUTED` (no consumer exists yet). Migrations run as a deployment step (`npm run migrate`, which needs only `DATABASE_URL`; under docker-compose the one-shot `maternity-service-migrate` job), never from the server. The database connection is pinned to the `maternity_db` schema. See [configuration](./docs/05-operations/configuration.md).

Clinical fields and operational integrations are deliberately gated where their standards remain unresolved. Configure approved schedule protocols with `ANC_PROTOCOLS_JSON`; there is no built-in ANC schedule. Partograph and delivery writes default to disabled until approved configuration is supplied.

## Requirement traceability

Implementation files, tests, and OpenAPI operations reference `CMP-MAT-01..15` and the source `FR-ANC-*` / `FR-MAT-*` identifiers. The full decision register is in [OPEN_DECISIONS.md](./OPEN_DECISIONS.md). Do not use this service for automatic billing, patient demographic storage, offline capture, or patient-facing routes.
