# Configuration

Configuration is loaded by `src/config/env.js`. Copy `.env.example` for local development; replace all sample secrets before running. Values below reflect current defaults.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `PORT` | `8002` | HTTP listen port. |
| `DB_DRIVER` | `pg` | `pg` or `neon`. |
| `DATABASE_URL` | local PostgreSQL URL | Database connection string; treat as secret. |
| `STAFF_JWT_SECRET` | Required | Staff token signing key, at least 32 bytes. |
| `PATIENT_JWT_SECRET` | Required | Patient token signing key, distinct and at least 32 bytes. |
| `OTP_HMAC_SECRET` | Required | OTP HMAC key, at least 32 bytes. |
| `INTERNAL_SERVICE_TOKEN` | Required in production | Shared internal-service credential; used for internal Identity validation and any approved outbound event route. |
| `JWT_PUBLIC_KEY` (`IDENTITY_JWT_PUBLIC_KEY` compatibility alias) | Required in production | Pinned IdentityService RS256 public key; the service does not fetch staff keys over the network. |
| `STAFF_API_AUDIENCE` | `cliniccare-staff-apis` | Expected audience for IdentityService staff API tokens. |
| `STAFF_JWT_AUDIENCE` | `cliniccare-staff-portal` | Expected audience for the local HS256 staff-token realm. |
| `PATIENT_JWT_AUDIENCE` | `cliniccare-patient-portal` | Expected patient JWT audience. |
| `JWT_ISSUER` | Empty | Expected IdentityService issuer; required in production. |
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

Validation rejects unknown enum values, invalid integers/time zones, short secrets, identical staff/patient JWT secrets, invalid pinned public keys, and production bcrypt costs below 12. Store production credentials in a managed secret store, not source control.
