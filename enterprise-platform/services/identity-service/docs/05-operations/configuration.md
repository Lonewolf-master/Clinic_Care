# Configuration — `identity-svc` (`SRS-MNT-02`)

Store all secrets, keys, and policy thresholds in environment configuration—never hardcoded:

| Variable | Default / Example | Purpose |
|---|---|---|
| `PORT` | `8080` *(align with monorepo)* | HTTP listen port |
| `DATABASE_URL` | `postgres://identity_user:...@postgres:5432/cliniccare_db?options=-csearch_path%3Didentity_svc` | Private schema connection (`OD-03`) |
| `JWT_ALG` | `RS256` *(or `HS256`)* | Signing algorithm (`NFR-SEC-01`) |
| `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` | PEM / key path | Asymmetric signing keys (or ≥256-bit `JWT_SECRET`) |
| `ACCESS_TOKEN_TTL_SEC` | `900` *(15 min `[PROPOSED]`)* | `SRS-SEC-01`, `OD-09` |
| `REFRESH_TOKEN_TTL_SEC` | `28800` *(8 hr `[PROPOSED]`)* | `SRS-SEC-01`, `OD-09` |
| `IDLE_TIMEOUT_SEC` | `1800` *(30 min `[PROPOSED]`)* | Frontend idle lock (`SRS-INT-10`, `OD-09`) |
| `BCRYPT_COST` | `12` | Minimum cost factor (`SRS-SEC-08`) |
| Login/MFA throttle | 10 requests per client IP per 15-minute window | Enforced in API Gateway for login and MFA verification (`FR-IDN-05`, `SRS-BRL-09`); returns HTTP 429 with `Retry-After`. |
| `MFA_METHOD` | `NONE` \| `TOTP` \| `SMS_OTP` | Controlled by `OD-02` (`FR-IDN-04`) |
| `MFA_ENCRYPTION_KEY` | 32-byte AES-256 key | Encrypts `users.mfa_secret_encrypted` (`SRS-SEC-06`) |
| `EVENT_BUS_MODE` | `http` \| `broker` | `OD-08` event transport |

---

## Implementation Status

Implemented in `src/config.js`; invalid values stop the service at startup. Port is **3002** in this monorepo (gateway 8000, appointment-service 3001). See `.env.example` for every variable.

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3002` | |
| `DATABASE_URL`, `DB_SCHEMA` | local Postgres, `identity_svc` | Neon: direct endpoint, `sslmode=verify-full`; Compose reads `IDENTITY_DATABASE_URL` |
| `JWT_ALG` | `RS256` | `HS256` needs `JWT_SECRET` ≥ 32 bytes |
| `JWT_PRIVATE_KEY`, `JWT_KEY_ID`, `JWT_ISSUER` | none, key thumbprint, `identity-svc` | PKCS#8 PEM, newlines as `\n`. Without it a temporary key is used (refused when `NODE_ENV=production`) |
| `ACCESS_TOKEN_AUDIENCE` | `cliniccare-staff-apis` | Audience emitted on Identity access and restricted/challenge tokens; staff API consumers must validate this shared audience. |
| `ACCESS_TOKEN_TTL_SEC` / `REFRESH_TOKEN_TTL_SEC` / `IDLE_TIMEOUT_SEC` | 900 / 28800 / 1800 | [PROPOSED], OD-09 |
| `BCRYPT_COST` | 12 | values below 12 refused (SRS-SEC-08) |
| `MAX_FAILED_LOGINS` | removed | Superseded by the Gateway's 10-per-IP-per-15-minute login/MFA throttle. |
| `MFA_METHOD` | `NONE` | `TOTP` = authenticator-app codes for Admins (FR-IDN-04); `SMS_OTP` refused until OD-02/OD-05 |
| `MFA_ENCRYPTION_KEY` | none | Required with `TOTP`: 32 bytes (hex or base64), AES-256-GCM key for stored secrets. Losing it forces every Admin to re-enrol |
| `MFA_ISSUER_LABEL` / `MFA_CHALLENGE_TTL_SEC` | `ClinicCare` / 300 | Name shown in the authenticator app / lifetime of the password-step challenge token |
| `BOOTSTRAP_ADMIN_USERNAME` / `_PASSWORD` / `_FULL_NAME` | empty | first Admin only |
| Production bootstrap settings | GitHub Actions environment secrets `PROD_BOOTSTRAP_ADMIN_USERNAME` and `PROD_BOOTSTRAP_ADMIN_PASSWORD`; variable `PROD_BOOTSTRAP_ADMIN_FULL_NAME` | EC2 deployment writes these into its private `.env`; use a lowercase 4-50 character username and password meeting `SRS-BRL-08`. Secrets are never committed. The initial Admin must change the password at first login. |
| `IDENTITY_DATABASE_URL` / `JWT_PRIVATE_KEY` | required by production Compose | Set `PROD_IDENTITY_DATABASE_URL` to the dedicated IdentityService runtime role URL and `PROD_IDENTITY_MIGRATION_DATABASE_URL` to its separate migration-role URL. Set GitHub Actions secret `PROD_JWT_PRIVATE_KEY` (stable RS256 PKCS#8 private key with `\\n` line breaks); the workflow derives `JWT_PUBLIC_KEY` for PatientService. |
| Production Brevo email | GitHub Actions production secret `PROD_BREVO_API_KEY`; variables `PROD_BREVO_SENDER_EMAIL`, `PROD_BREVO_SENDER_NAME`, `PROD_INVITATION_BASE_URL` | The deploy workflow passes these into Identity. The activation base URL must be the public HTTPS frontend origin. Never commit the API key. |
| `INTERNAL_SERVICE_TOKEN` | empty | ≥ 32 bytes; required for `/api/v1/internal/*` and service reads of `GET /users/{id}` (header `X-Internal-Token`). Empty = refused. Production Compose receives it from GitHub secret `PROD_INTERNAL_SERVICE_TOKEN`, shared with internal callers. |
| `INVITATION_BASE_URL` | `http://localhost:5173` outside production; required in production | Public frontend origin used to build activation links. Production must use HTTPS. |
| `INVITATION_DELIVERY_URL` | empty | Optional HTTPS callback that accepts `{ channel, recipient, subject, message }` and returns a successful HTTP status after accepting delivery. |
| `INVITATION_DELIVERY_TOKEN` | empty | ≥ 32 bytes when a delivery URL is configured; sent as a Bearer credential to the trusted callback. |
| `INVITATION_DELIVERY_TIMEOUT_MS` | `5000` | Bounded timeout for the invitation callback; failures are reported with a manual-link fallback. |
| `WHATSSMS_API_URL` | `https://app.whatssms.io/api` | Base URL for WhatsSMS.io API (SMS/WhatsApp/OTP). |
| `WHATSSMS_API_SECRET` | *required* | API secret from WhatsSMS dashboard (Tools → API Keys). Required for SMS/WhatsApp delivery. |
| `WHATSSMS_SMS_MODE` | `devices` | `devices` (linked Android) or `credits` (gateway/partner routes). |
| `WHATSSMS_SIM` | `1` | SIM card index when using `devices` mode. |
| `WHATSSMS_WHATSAPP_ACCOUNT_ID` | *required for WhatsApp* | WhatsApp account unique ID from WhatsSMS dashboard (`/get/wa.accounts`). |
| Production WhatsSMS | Secret `PROD_WHATSSMS_API_SECRET`; variables `PROD_WHATSSMS_API_URL`, `PROD_WHATSSMS_SMS_MODE`, `PROD_WHATSSMS_SIM`, `PROD_WHATSSMS_WHATSAPP_ACCOUNT_ID` | The workflow writes these to the production `.env`; secret/account ID are only needed for channels that use them. |
| Production invitation callback | Secret `PROD_INVITATION_DELIVERY_TOKEN`; variables `PROD_INVITATION_DELIVERY_URL`, `PROD_INVITATION_DELIVERY_TIMEOUT_MS` | Optional HTTPS callback. Leave URL empty to keep callback delivery unused; token must be at least 32 bytes when configured. |
| Production TOTP MFA | Secret `PROD_MFA_ENCRYPTION_KEY`; variables `PROD_MFA_METHOD`, `PROD_MFA_ISSUER_LABEL`, `PROD_MFA_CHALLENGE_TTL_SEC` | Defaults to `MFA_METHOD=NONE`. To enable TOTP, set method to `TOTP` and provide a 32-byte encryption key; SMS OTP remains unsupported. |
| Production Cloudinary | Secrets `PROD_CLOUDINARY_API_KEY`, `PROD_CLOUDINARY_API_SECRET`; variables `PROD_CLOUDINARY_CLOUD_NAME`, `PROD_CLOUDINARY_UPLOAD_PRESET` | Optional profile-image storage settings passed to Identity by production Compose. |
| `TRUST_PROXY` | `loopback, linklocal, uniquelocal` | hops allowed to set `X-Forwarded-For` (audit `sourceIp`) |
| `LOG_LEVEL`, `API_DOCS_ENABLED` | `info`, on outside production | |
