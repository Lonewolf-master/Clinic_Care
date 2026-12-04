# Configuration — M5 Pharmacy and Inventory Management

---

## Environment Variables

All configuration is supplied via environment variables (12-factor app pattern). No secrets in source code.

### Database

| Variable | Required | Example | Description |
|----------|----------|---------|-------------|
| `DB_HOST` | Yes | `localhost` | PostgreSQL host |
| `DB_PORT` | Yes | `5432` | PostgreSQL port |
| `DB_NAME` | Yes | `pharmacy_db` | Database name |
| `DB_USER` | Yes | `pharmacy_app` | App DB user (not superuser) |
| `DB_PASSWORD` | Yes | — | DB password; inject via secrets manager |
| `DB_POOL_MIN` | No | `2` | Min DB connection pool size |
| `DB_POOL_MAX` | No | `10` | Max DB connection pool size |
| `DB_SSL` | No | `true` | Enable TLS for DB connection |

### Authentication

| Variable | Required | Description |
|----------|----------|-------------|
| `JWT_PUBLIC_KEY` | Yes | RS256 public key from Identity Service (PEM format) |
| `JWT_ALGORITHM` | No | Default: `RS256` |

### Event Bus

| Variable | Required | Example | Description |
|----------|----------|---------|-------------|
| `EVENT_BUS_URL` | Yes | `amqp://localhost:5672` | Event bus connection string |
| `EVENT_BUS_USER` | Yes | — | Event bus username |
| `EVENT_BUS_PASSWORD` | Yes | — | Event bus password; inject via secrets |
| `PHARMACY_QUEUE` | No | `pharmacy.prescriptions` | Queue for consumed events |
| `EVENT_BUS_DLQ` | No | `pharmacy.dlq` | Dead-letter queue name |
| `EVENT_RETRY_MAX` | No | `3` | Max retries before DLQ |
| `EVENT_RETRY_DELAY_MS` | No | `1000` | Initial retry delay (exponential backoff) |

### Service

| Variable | Required | Example | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3005` | HTTP port the service listens on |
| `NODE_ENV` | Yes | `production` | `production` / `development` / `test` |
| `LOG_LEVEL` | No | `info` | `error` / `warn` / `info` / `debug` |
| `LOG_FORMAT` | No | `json` | `json` (production) / `pretty` (development) |
| `SERVICE_NAME` | No | `pharmacy-service` | Used in log entries and traces |

### Mobile Cache Sync

| Variable | Required | Description |
|----------|----------|-------------|
| `DRUG_CACHE_SYNC_INTERVAL_MS` | No | How often to push drug catalogue to mobile cache. Default: `300000` (5 min) |

---

## Per-Drug Configuration (Runtime)

The following settings are stored in the `drug` table and managed via API — not environment variables:

| Setting | Table Field | Managed By | Default |
|---------|------------|-----------|---------|
| Low-stock threshold | `drug.minimumStockLevel` | ADMIN via `PATCH /api/drugs/{id}` | 0 (no alert) |
| Drug active status | `drug.isActive` | ADMIN via `PATCH /api/drugs/{id}` | `true` |
| Controlled substance flag | `drug.isControlledSubstance` | ADMIN at drug creation | `false` |

---

## Secrets Management

**Secrets must not be stored in environment files or source control.** Inject via:
- Docker secrets
- System environment (systemd `EnvironmentFile` with restricted permissions)
- Secret manager (Vault, AWS Secrets Manager, or equivalent)

Secrets: `DB_PASSWORD`, `EVENT_BUS_PASSWORD`, `JWT_PUBLIC_KEY`

---

## Configuration Validation at Startup

The service validates required environment variables on startup and exits with a non-zero code if any are missing or malformed:

```
Startup checks:
  ✓ DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD present
  ✓ DB connection successful
  ✓ JWT_PUBLIC_KEY is valid PEM
  ✓ EVENT_BUS_URL reachable
  ✓ Flyway migrations up-to-date (or run migrations before serving)
  ✗ Any failure → process exits; supervisor restarts
```

---

## Deployment Constraints (SRS-CON-01..06)

| Constraint | Value |
|-----------|-------|
| SRS-CON-01 | On-premises local server deployment only; no cloud |
| SRS-CON-02 | No internet connectivity required or assumed |
| SRS-CON-03 | LAN-only internal communication between services |
| SRS-CON-06 | Android tablet minimum OS: Android 10 |
| Facility scope | Single facility; no multi-tenant configuration |
