# ClinicCare Reporting Service

Reporting Service is an ESM/Express read-model service for Module 7. It queries only its own event-derived PostgreSQL projections; it never reads an operational service database. The scaffold's in-memory CRUD demo has been replaced with role-scoped reports, broker-neutral event projection handlers, and CSV/PDF/XLSX export.

This is a **proposed partial implementation**, not a complete production analytics platform. The event broker and source event payloads are unapproved; handlers are not connected to any producer. Missing event data is reported as unavailable/not yet observed rather than inferred from OLTP systems.

## Requirements

- Node.js 18 or later, npm, and the `enterprise-platform` workspace
- PostgreSQL; the current production Compose configuration points Reporting at the shared `clinic_care` database. Long-term shared-versus-dedicated ownership remains open.
- Identity JWT issuer/audience/JWKS URL and configured role claim
- A reviewed, approved migration process before applying the proposed schema outside disposable development

## Local setup (PowerShell)

From the repository root:

```powershell
Set-Location enterprise-platform
npm install
Set-Location services/reporting-service
Copy-Item .env.example .env
```

Set the required values in `.env` using approved development services; never commit or paste secrets. The one-shot runner records applied checksums and verifies the required append-only triggers. The local Compose stack runs it only against its own `postgres` service. Production Compose currently enables the migration path under the approval recorded in the platform decision register; this does not mean a production deployment has been validated.

```powershell
node src/db/migrate-cli.js
```

The runner applies `migrations/NNN_*.sql` in order, once each, and records name and checksum in
`public.reporting_schema_migrations` (an edited, already-applied file stops the run). A database where
`001_reporting_read_model.sql` was applied earlier with `psql` is recorded, not re-run. It reads `DATABASE_URL` (and
`DATABASE_TLS_DISABLED_HOST`) from the environment, not from `.env`; provide them through a secure local environment.
It adopts a hand-applied 001 only when all tables and their append-only triggers are present and effective (firing in
ordinary sessions, BEFORE UPDATE OR DELETE per row, calling the raising guard function); otherwise it stops. The same
check runs at the end of every run, so a later dropped or disabled trigger fails the job. SQL files run with
`search_path` pinned to `public`.

For the local Compose stack, the one-shot `reporting-service-migrate` job runs before reporting-service starts and is
restricted to that stack's own `postgres` host. For other databases, the runner requires
`REPORTING_MIGRATIONS_APPROVED=true`; production Compose currently sets this for its one-shot migration job. Then run:

```powershell
npm test
npm run dev
```

The default port is `3007`. `/health/live` checks only process liveness; `/health/ready` also checks the Reporting schema. Development Swagger UI is at `http://localhost:3007/docs`, OpenAPI JSON at `/docs/openapi.json`; the public docs page lets you authorize before calling secured report endpoints. Production docs default off and configuration rejects enabling them.

## API and data

Use the [OpenAPI contract](./openapi/openapi.yaml) and [API guide](./docs/03-interfaces/api.md) for role-specific endpoints and examples. A valid Identity token is needed in Swagger's **Authorize** dialog for report API calls.

The service cannot show real clinic metrics until an approved event adapter feeds its projections. No public event-ingress route or broker client is provided. Reports reflect only facts consumed into the service-owned read model, and include freshness/coverage metadata. In particular, revenue collection totals do not claim billed/discount/receivables reconciliation, and pharmacy consumption is not inventory valuation.

## Documentation

- [docs.md](./docs.md) — implementation summary, coverage and open gaps
- [docs/README.md](./docs/README.md) — source authority and document index
- [docs/06-decisions/open-decisions.md](./docs/06-decisions/open-decisions.md) — service-specific decisions
- [CHANGELOG.md](./CHANGELOG.md) — service changes

Consult the service and [platform open decisions](../../../docs/open-decisions.md) before adding event transport, new access scopes, or regulatory templates.
