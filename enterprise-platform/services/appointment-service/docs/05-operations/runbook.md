# Operations & Deployment Runbook — `appointment-svc`

## 1. Local Docker Development

### First-Time / Full-Stack Bring-Up
```powershell
docker compose up -d --build
docker compose ps
docker compose logs -f appointment-service
```

Compose configures Appointment Service to read and cache Identity Service's public verification keys from `http://identity-service:3002/api/v1/auth/jwks` over the private Compose network. For host-run development, use `APPOINTMENT_JWKS_URL=http://localhost:3002/api/v1/auth/jwks`. Identity Service must use a stable signing key outside disposable local development; its temporary development key changes after a restart.

### Rebuild Only `appointment-svc` After Code/Dependency Changes
```powershell
docker compose up -d --build appointment-service
```

### Verify Schema Isolation in Shared Postgres
```powershell
docker compose exec postgres psql -U clinic -d clinic_care -c "\dn"
docker compose exec postgres psql -U clinic -d clinic_care -c "\dt appointment_svc.*"
```
Confirm all M2 tables live exclusively in `appointment_svc`.

---

## 2. CI/CD Pipeline (`.github/workflows/ci.yml`)

*(Verify the directory is `.github/workflows/` plural—not `.github/workflow/`.)*  
Recommended CI stages on every Pull Request:
1. **Backend (`appointment-svc`):** Install dependencies → lint → unit tests → integration tests against ephemeral PostgreSQL service container (testing `appointment_svc` migrations + `TC-APT-*`).
2. **Frontend:** Install dependencies → lint/typecheck → unit/UI tests (including EN/FR i18n and RBAC view checks) → production build.
3. **Container Build:** `docker compose build appointment-service` succeeds without errors.

---

## 3. Production / Clinic LAN Operations (`NFR-REL-01`, `SRS-REL-02/03`)

- **Availability Target:** 99.5% uptime during clinic working hours (Mon–Sat); automatic container restart policy (`restart: unless-stopped`) ensures recovery within **≤ 5 minutes** after unexpected server restart.
- **Neon database:** the service runs on a Neon project (region `aws-eu-central-1`, PostgreSQL 18) using its own `appointment_svc` schema; migrations run on startup as locally. Local Docker Postgres (`localhost:5433`) is still used by the automated tests. Run against Neon with `node --env-file=.env src/server.js`. If `/health/ready` shows `database: down`, check the Neon project is not suspended/deleted and the password was not rotated.
- **Health Probes:** liveness `GET /health/live`, readiness `GET /health/ready` (DB + migrations; the Docker `HEALTHCHECK` uses it). A `503` with `migrations: pending` means the service started with `RUN_MIGRATIONS=false` — run `npm run migrate`.
- **API docs:** `http://localhost:3001/docs` (Swagger UI, Try it out, Authorize with a JWT) and `/docs/openapi.json`, when `API_DOCS_ENABLED=true` (default outside production).
- **Daily Queue Rollover:** Queue numbering resets at `00:00` in `CLINIC_TIMEZONE` (`Africa/Douala`) automatically because `queue_date` partitions sequence lookups (`CONS BR-APT-01`).
- **Outbox statuses:** `PENDING` (waiting or retrying), `PUBLISHED`, `UNROUTED` (no consumer URL / transport configured — expected while sibling services do not exist), `DEAD_LETTER`. Check backlog with `SELECT status, count(*) FROM appointment_svc.outbox_events GROUP BY status;`. Dead letters also log `[outbox] ALERT dead-lettered ...` at error level.
- **Replaying UNROUTED events** once a consumer URL is configured: `UPDATE appointment_svc.outbox_events SET status = 'PENDING', next_attempt_at = NOW() WHERE status = 'UNROUTED';` — consumers must deduplicate on `eventId`.
- **Dead-Letter Incident Handling:** If `appointment_svc.outbox_events` accumulates `DEAD_LETTER` rows (e.g., Notification Service unreachable), inspect `last_error`, restore downstream service, and reset `status = 'PENDING'` for replay.
- **Offline Tablet Reconnection:** Tablets automatically push queued offline bookings on LAN reconnect (`≤ 5 min` / `≤ 60s` per 100 ops) and resolve stale states via server-timestamp last-write-wins (`SRS-INT-40`).
