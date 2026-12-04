# Configuration — Clinical/EMR Service (M3)

> Source: SRS §5 (Constraints), SRS-INT-33, SRS-CON-01

---

## Environment Variables

### Database

| Variable | Required | Description | Example |
|---|---|---|---|
| `DB_HOST` | Yes | PostgreSQL host | `localhost` |
| `DB_PORT` | Yes | PostgreSQL port | `5432` |
| `DB_NAME` | Yes | Database name | `clinical_db` |
| `DB_USER` | Yes | Application DB user | `clinical_app` |
| `DB_PASSWORD` | Yes | Application DB password | (secret) |
| `DB_POOL_MIN` | No | Min connection pool size | `2` |
| `DB_POOL_MAX` | No | Max connection pool size | `10` |
| `DB_SSL` | No | Enable SSL for DB connection | `false` (on-prem LAN) |

### Application

| Variable | Required | Description | Example |
|---|---|---|---|
| `NODE_ENV` | Yes | Runtime environment | `production` |
| `PORT` | Yes | HTTP listener port | `3003` |
| `LOG_LEVEL` | No | Log level (error/warn/info/debug) | `info` |
| `CORS_ORIGIN` | No | Allowed CORS origins | `http://localhost:8080` |
| `IDLE_SESSION_TIMEOUT_MS` | No | Session idle timeout (SRS-INT-10) | `1800000` (30 min) |

### Encryption (PHI)

| Variable | Required | Description |
|---|---|---|
| `CLINICAL_PHI_ENCRYPTION_KEY` | Yes | 256-bit AES key for SOAP note encryption (hex-encoded, 64 chars) |
| `CLINICAL_PHI_ENCRYPTION_ALGO` | No | Algorithm override (default: `aes-256-gcm`) |

### Event Bus

| Variable | Required | Description | Example |
|---|---|---|---|
| `EVENT_BUS_HOST` | Yes | Event bus broker host | `localhost` |
| `EVENT_BUS_PORT` | Yes | Event bus broker port | `5672` |
| `EVENT_BUS_USER` | Yes | Event bus username | `clinical_svc` |
| `EVENT_BUS_PASSWORD` | Yes | Event bus password | (secret) |
| `EVENT_BUS_DEAD_LETTER_QUEUE` | Yes | DLQ name for failed events | `clinical.dlq` |
| `EVENT_BUS_MAX_RETRIES` | No | Max retry count before DLQ | `3` |

### JWT / Auth

| Variable | Required | Description | Example |
|---|---|---|---|
| `JWT_SECRET` | Yes | JWT signing secret | (secret, ≥ 32 chars) |
| `JWT_ALGORITHM` | No | JWT algorithm | `HS256` |
| `JWT_EXPIRY` | No | Token expiry | `8h` |

### ICD-10 Catalogue

| Variable | Required | Description | Example |
|---|---|---|---|
| `ICD10_CATALOGUE_PATH` | Yes | Path to bundled ICD-10 SQLite/JSON | `/opt/cliniccare/icd10/icd10.db` |

### Offline Sync

| Variable | Required | Description | Example |
|---|---|---|---|
| `OFFLINE_CACHE_RECORDS` | No | Max encounter records cached on device | `100` |
| `SYNC_ENDPOINT` | Yes | Server-side sync endpoint | `https://cliniccare.local/api/v1/sync` |

---

## Android Client Configuration

| Setting | Description |
|---|---|
| `sqlcipher_keystore_alias` | Android Keystore alias for SQLCipher key |
| `base_url` | Clinical/EMR Service base URL on clinic LAN |
| `sync_on_wifi_only` | Restrict sync to WiFi (default: `true`) |
| `idle_timeout_ms` | App-level idle timeout |

---

## Deployment Constraints

| Constraint | Value |
|---|---|
| Deployment mode | On-premises only (SRS-CON-01) |
| Android version | Android 10 or higher (SRS-CON-03) |
| Network | Stable local WiFi (SRS-CON-01) |
| Process manager | PM2 |
| Migration tool | Flyway |

---

## Feature Flags

| Flag | Default | Description |
|---|---|---|
| `ENABLE_OFFLINE_SYNC` | `true` | Enable offline sync queue processing |
| `ENABLE_PHI_ENCRYPTION` | `true` | Enable AES-256 SOAP field encryption (must never be disabled in production) |
| `ENABLE_AUDIT_LOG` | `true` | Enable audit event emission |
