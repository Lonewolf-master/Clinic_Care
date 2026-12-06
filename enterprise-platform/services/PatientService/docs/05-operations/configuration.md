# Configuration

Configuration is loaded by `src/config/env.js`. The server never changes the schema: migrations run separately (see `migrations.md`). Copy `.env.example` for local development. Staff sign in through identity-service; this service holds no staff signing key. Values below reflect current defaults.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `PORT` | `8002` | HTTP listen port. |
| `DB_DRIVER` | `pg` | `pg` or `neon`. |
| `DATABASE_URL` | local PostgreSQL URL | Database connection string; treat as secret. |
| `JWKS_URL` | Required | identity-service JWKS (`/api/v1/auth/jwks`), http or https. Staff tokens are verified against it (RS256). |
| `JWT_ISSUER` | Required | Expected staff token issuer (`identity-svc`). |
| `STAFF_JWT_AUDIENCE` | Empty | Expected staff `aud`; checked only when set, because identity tokens carry no `aud`. |
| `PATIENT_JWT_SECRET` | Empty | Patient portal token key, at least 32 bytes. Set together with `OTP_HMAC_SECRET` to enable the portal; when both are empty the portal pages and `/api/v1/patient-auth`, `/api/v1/patient-portal` endpoints are not mounted. |
| `OTP_HMAC_SECRET` | Empty | OTP HMAC key, at least 32 bytes; see `PATIENT_JWT_SECRET`. |
| `PATIENT_JWT_AUDIENCE` | `cliniccare-patient-portal` | Expected patient JWT audience. |
| `PATIENT_JWT_ISSUER` | `JWT_ISSUER` | Issuer of patient-realm tokens. Unset keeps the previous behaviour (the `JWT_ISSUER` value); set it empty for no issuer. |
| `PATIENT_ACCESS_TOKEN_TTL_SECONDS` | `900` | Patient access-token lifetime. |
| `PATIENT_REFRESH_TOKEN_TTL_DAYS` | `7` | Patient refresh-token lifetime. |
| `BCRYPT_COST` | `12` | Password hash cost; production minimum is 12. |
| `OTP_TTL_SECONDS` | `300` | OTP lifetime. |
| `OTP_MAX_ATTEMPTS` | `5` | OTP attempt limit. |
| `OTP_RESEND_COOLDOWN_SECONDS` | `60` | Minimum OTP resend interval. |
| `ALLOWED_ORIGINS` | `http://localhost:8002` | Comma-separated allowed browser origins. |
| `STAFF_LOGIN_URL` | `/auth/login` | Redirect target used by staff page authentication. |
| `TRUST_PROXY` | `1` | Express proxy trust setting; configure for deployment topology. |
| `DOB_MAX_AGE_YEARS` | `150` | Maximum accepted patient age; policy approval pending. |
| `SEARCH_MAX_PAGE_SIZE` | `100` | Maximum staff search page size. |
| `PHOTO_STORAGE_DIR` | `./data/photos` | Directory for disk photo storage. |
| `DEFAULT_LANGUAGE` | `en` | `en` or `fr`. |
| `CLINIC_TIMEZONE` | `Africa/Douala` | Time zone for DOB checks and yearly clinic IDs. |
| `OUTBOX_POLL_MS` | `1000` | Outbox polling interval in milliseconds. |
| `OUTBOX_MAX_ATTEMPTS` | `5` | Retry threshold before DEAD status. |
| `LOG_LEVEL` | `info` | Pino log level. |

Validation rejects unknown enum values, invalid integers/time zones, a missing `JWKS_URL` or `JWT_ISSUER`, short secrets, only one of the two portal secrets, and production bcrypt costs below 12. Store production credentials in a managed secret store, not source control.
