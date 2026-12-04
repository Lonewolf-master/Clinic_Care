# Runbook

## Local startup

From `enterprise-platform`, install workspace dependencies; then change to `services/reporting-service`, copy `.env.example` to `.env`, configure a dedicated isolated database and Identity test issuer, and run:

```powershell
npm test
npm run dev
```

Port defaults to 3007; development Swagger at `/docs` and parsed OpenAPI JSON at `/docs/openapi.json` are public so callers can authorize in the UI. Production docs default off. No real event transport exists, so real reports remain empty until an approved adapter invokes the internal event handler.

## Health and failures

- `/health/live` means the process responds, not that projections are current.
- `/health/ready` returns 503 when DB connectivity or required schema is missing.
- 401: verify token issuer/audience/signature/JWKS and subject.
- 403: verify configured Identity claim and role; financial access is Admin-only.
- `NO_EVENTS`: no source projection rows have been received; do not treat as proof of zero activity.
- Revenue coverage flags: billed/discount/receivables/department totals are unavailable; do not reconcile against Billing using collected totals alone.
- Pharmacy inventory fields are unavailable; do not infer stock value or expiry counts from dispensed volume.
- Export audit is local only; it is not delivered to Audit Service.

SIGINT/SIGTERM close the HTTP server and PostgreSQL pool. Preserve audit/fact rows during incident review. No recovery objectives, event replay/backfill process, retention rules, or production runbook are approved.
