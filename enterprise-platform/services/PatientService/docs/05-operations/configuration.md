# Configuration

Configuration is loaded by `src/config/env.js`. The server never changes the schema: migrations run separately (see `migrations.md`). Copy `.env.example` for local development. Staff sign in through identity-service; this service holds no staff signing key. Values below reflect current defaults.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `PORT` | `8002` | HTTP listen port. |
| `DB_DRIVER` | `pg` | `pg` or `neon`. |
| `DATABASE_URL` | local PostgreSQL URL | Database connection string; treat as secret. |
| `JWKS_URL` | Required unless `STAFF_JWT_PUBLIC_KEY` is set | identity-service JWKS (`/api/v1/auth/jwks`). Staff tokens are verified against it (RS256). Must be https, except to `localhost` / `127.0.0.1` / `[::1]`, or when `JWKS_ALLOW_HTTP=true`. |
| `STAFF_JWT_PUBLIC_KEY` | Empty | identity-service's RS256 public key (PEM; `
` escapes accepted). When set it is the only staff verification key and `JWKS_URL` is ignored, so the trust anchor is local configuration, not a network response. Rotate it together with identity's `JWT_PRIVATE_KEY`. |
| `JWKS_ALLOW_HTTP` | Empty | `true` accepts a plain-http `JWKS_URL` on another host. Anyone who can alter that traffic can substitute the staff signing keys, so use it only on an isolated network such as the local docker-compose `enterprise-net` (compose sets it). |
| `JWT_ISSUER` | Required | Expected staff token issuer (`identity-svc`). |
| `STAFF_JWT_AUDIENCE` | Empty | Expected staff `aud`; checked only when set, because identity tokens carry no `aud`. |
| `PATIENT_JWT_SECRET` | Empty | Patient portal token key, at least 32 bytes. Set together with `OTP_HMAC_SECRET` to enable the portal; when both are empty the portal pages and `/api/v1/patient-auth`, `/api/v1/patient-portal` endpoints are not mounted. |
| `OTP_HMAC_SECRET` | Empty | OTP HMAC key, at least 32 bytes; see `PATIENT_JWT_SECRET`. |
| `PATIENT_JWT_AUDIENCE` | `cliniccare-patient-portal` | Expected patient JWT audience. |
| `PATIENT_JWT_ISSUER` | `JWT_ISSUER` | Issuer of patient-realm tokens. Unset uses the `JWT_ISSUER` value; set it empty for no issuer. See "Upgrading a portal-enabled deployment" below. |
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

Validation rejects unknown enum values, invalid integers/time zones, a missing `JWT_ISSUER`, a missing `JWKS_URL` without a pinned key, a plain-http `JWKS_URL` on another host without `JWKS_ALLOW_HTTP=true`, a pinned key that is not an RSA public key, short secrets, only one of the two portal secrets, and production bcrypt costs below 12. Store production credentials in a managed secret store, not source control.

## Upgrading a portal-enabled deployment

Skip this when the portal is off (both portal secrets empty, the default). Patient access and password-reset tokens are verified against `PATIENT_JWT_ISSUER`, which now defaults to the required `JWT_ISSUER`:

- **The previous release had `JWT_ISSUER` set** (to the same value): nothing to do. Old and new replicas sign and accept the same issuer, also during a mixed rollout or rollback.
- **The previous release left `JWT_ISSUER` unset**: its patient tokens carry no issuer, and the new release would reject them (patients signed out; an outstanding password-reset token refused, although its OTP was already used). Set `PATIENT_JWT_ISSUER=` (empty) for this release so both releases sign and accept issuer-less tokens. After every old replica is gone and the longest patient token lifetime has passed (`PATIENT_REFRESH_TOKEN_TTL_DAYS`), you may set `PATIENT_JWT_ISSUER` to a value in a later, separate rollout, accepting that patients then sign in again and request a new reset code.
