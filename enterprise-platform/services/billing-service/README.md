# ClinicCare Billing Service

Billing Service is an ESM/Express microservice for the Module 6 billing capability. This is a partial, reviewable implementation proposal, not a production-ready rollout: the upstream event transport, tariff seed data, insurance settlement policy, reconciliation, credit notes, and several platform contracts remain unresolved.

## Requirements

- Node.js 18 or later
- npm and the `enterprise-platform` workspace dependencies
- An isolated PostgreSQL/Neon database and a valid connection string retaining `sslmode=require`
- A trusted Identity JWT issuer, audience, JWKS endpoint, and role claim
- An approved database/migration deployment process before applying the migration outside a disposable development database

## Local setup (PowerShell)

From the repository root:

```powershell
Set-Location enterprise-platform
npm install
Set-Location services/billing-service
Copy-Item .env.example .env
```

Edit `.env` with local/test values. Never commit it or use production credentials for development. The service fails closed if required configuration is missing, the database URL is not PostgreSQL with `sslmode=require`, or the Identity settings are invalid.

Apply the proposed schema to an isolated database only after reviewing it:

```powershell
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_billing_core.sql
```

The shell variable must be supplied separately; `psql` does not load the service's `.env` file. Do not copy a production database URL into terminal history or logs.

Start and test:

```powershell
npm test
npm run dev
```

The service listens on port `3006` by default. Liveness is at `/health/live`; readiness at `/health/ready` also checks that the billing schema exists. In development, Swagger UI is enabled by default at `http://localhost:3006/docs` and its parsed OpenAPI document is at `/docs/openapi.json`. Both routes require a valid bearer JWT. Production must set `API_DOCS_ENABLED=false`.

## Developer workflow

1. Obtain a token from the configured Identity issuer and use **Authorize** in Swagger UI.
2. An Admin creates reviewed tariff entries with `POST /api/v1/billing/tariffs`; the catalog has no seed data in this change.
3. Use an existing invoice created by the upstream integration or an isolated integration fixture to explore invoice lookup, manual item append, and payment recording.
4. Retry payment, tariff, and manual-item mutations with the same `Idempotency-Key` and identical request body. Reusing the key for a different request conflicts.

No public route creates an invoice or accepts upstream events yet: the event envelope, broker (OD-08), and service integration contract are not approved. The internal event consumer is covered only by unit tests. Do not represent a new local database as configured merely because the service starts.

## Documentation and contract

- [docs.md](./docs.md) — implementation summary and known gaps
- [docs/README.md](./docs/README.md) — documentation index and authority order
- [docs/03-interfaces/api.md](./docs/03-interfaces/api.md) — implemented API and synthetic examples
- [openapi/openapi.yaml](./openapi/openapi.yaml) — canonical proposed OpenAPI 3.0.3 contract
- [CHANGELOG.md](./CHANGELOG.md) — service change history

See the service and platform open-decision records before expanding scope or deploying this proposal.
