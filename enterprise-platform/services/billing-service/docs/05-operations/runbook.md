# Runbook

## Start locally

From the repository root, install the `enterprise-platform` workspace dependencies. Then change directory to `enterprise-platform/services/billing-service`, create `.env` from `.env.example`, configure an isolated database and Identity test issuer, and run:

```powershell
npm test
npm run dev
```

The service listens on port 3006 by default. Local Swagger is available at `http://localhost:3006/docs` only when enabled and requires a valid bearer JWT.

## Health and common failures

- `GET /health/live`: process responds; it does not prove database readiness.
- `GET /health/ready`: checks PostgreSQL connectivity and required billing tables. 503 means unavailable/unmigrated; verify database URL, network/TLS, and controlled migration status.
- Startup configuration error: verify required environment values and `sslmode=require`; do not log the full URL.
- 401: verify token issuer/audience, expiry/signature, JWKS reachability, and UUID subject.
- 403: verify the configured role claim and approved role value (`Cashier`/`Admin`).
- 409 on mutation: inspect idempotency-key reuse or invoice/tariff state using authorized tooling; do not delete financial records to “fix” it.
- Payment outbox rows remain pending by design; there is no dispatcher. Do not manually mark them delivered.

## Shutdown and incident handling

SIGINT/SIGTERM stop accepting requests and close the pool. For database or payment anomalies, preserve audit/financial rows, correlate logs by request ID, and escalate through approved clinic procedures. No production recovery objectives, retention rules, or reconciliation runbook have been approved.
