# Runbook

## Local startup

1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env` and replace the three example secrets with distinct random values of at least 32 bytes.
3. Start local PostgreSQL: `docker compose up -d --wait`.
4. Install locked dependencies: `npm ci`.
5. Apply schema: `npm run migrate`.
6. Start the service: `npm run dev`.
7. Check liveness at `http://localhost:8002/health`.

## Stop

Send SIGTERM or SIGINT. The server stops the outbox timer, closes the HTTP server, and then closes the database connection.

## Tests

- Run the deterministic suites with `npm test`.
- Integration tests require a dedicated database ending in `_test`; verify `DATABASE_URL` before invoking `npm run test:integration`.
- Performance suite: `npm run test:perf`. Seed synthetic records with `npm run seed:perf` only in a disposable/test database.

## Common checks

| Symptom | Checks |
|---|---|
| Startup rejects configuration | Verify required secret lengths/distinctness, `NODE_ENV`, `DB_DRIVER`, language, timezone, and numeric settings. |
| Database connection/migration fails | Check database availability, `DATABASE_URL`, driver selection, permissions, and `public.schema_migrations`. |
| Staff API returns 401/403 | Confirm Bearer token realm, IdentityService JWKS reachability, issuer, expiration, and role capability. |
| Portal login blocked | Confirm account phone verification and lock state; reset access through the supported OTP flow. |
| Photo upload fails | Send raw JPEG with `Content-Type: image/jpeg`; ensure payload is <=2 MiB and storage directory is writable. |
| History is empty/unavailable | The current HistoryProvider is a stub; external history integration is not configured. |
| Outbox does not reach other services | Current publisher is in-process only; configure/implement a durable broker adapter before relying on cross-service delivery. |

## Production readiness

Before production traffic, replace stub integrations, provision least-privilege database roles, configure durable/shared photo storage, set up backups/restore tests and secret rotation, define audit retention/forwarding, configure monitoring/alerts, and verify performance on representative infrastructure. Do not treat `/health` as a readiness or dependency-health check.

## Production deployment

The main-branch deployment workflow builds PatientService, connects it to the existing Postgres database, and applies migrations that keep registry data in `patient_svc` and portal credentials in `patient_auth_svc`. The database URL is derived from the production Postgres settings; do not add a separate PatientService database.
The service-local Swagger routes stay disabled in production; the Gateway's unified Swagger portal uses the OpenAPI contract bundled into the Gateway image and is available at `https://${PUBLIC_DOMAIN}/api-docs/` (JSON: `/docs/all.json`).

Before deploying, add these as **environment secrets** under GitHub repository **Settings → Environments → production**:

- `PROD_PATIENT_STAFF_JWT_SECRET`
- `PROD_PATIENT_PATIENT_JWT_SECRET`
- `PROD_PATIENT_OTP_HMAC_SECRET`

Generate three distinct 32-byte values locally (run the command once for each secret):

```sh
openssl rand -hex 32
```

Each value must be 64 hexadecimal characters. Add the values directly to GitHub; never put them in source control or send them in chat. The workflow validates length and uniqueness without printing the values. Staff API Bearer tokens use IdentityService JWKS; the staff secret is retained for the separate staff-view session realm.
