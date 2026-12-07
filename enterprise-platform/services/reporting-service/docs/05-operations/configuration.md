# Configuration

| Variable | Required | Purpose |
|---|---:|---|
| `NODE_ENV` | No | Defaults `development`; docs default enabled only in development |
| `PORT` | No | Defaults `3007`, range 1–65535 |
| `DATABASE_URL` | Yes | Dedicated PostgreSQL/Neon URL with `sslmode=require` |
| `DATABASE_TLS_DISABLED_HOST` | No | The one database host allowed without TLS (docker-compose sets `postgres`, its local database). Applies only when `DATABASE_URL` points at exactly that host and does not ask for TLS itself; any other host still needs `sslmode=require` or stronger and connects with verified TLS. |
| `JWT_JWKS_URL` | Yes (or `JWKS_URL`) | identity-service JWKS URL. HTTPS, except to localhost or with `JWKS_ALLOW_HTTP=true`. `JWKS_URL` (the platform name, set by docker-compose) is used when `JWT_JWKS_URL` is empty. |
| `JWKS_ALLOW_HTTP` | No | `true` accepts a plain-http JWKS on another host. Anyone who can alter that traffic can substitute the signing keys: only on an isolated network such as docker-compose's `enterprise-net`. |
| `JWT_ISSUER` | Yes | Expected token issuer (`identity-svc`) |
| `JWT_AUDIENCE` | No | Expected token audience; checked only when set (identity-service tokens carry no `aud`) |
| `JWT_ROLE_CLAIM` | No | Claim carrying a role string or array; default `role` (identity-service's active role). identity role codes are mapped to this service's names: `ADMIN`→`Admin`, `DOCTOR`→`Doctor`, `LABORATORY`→`Laboratory`, `PHARMACY`→`Pharmacist`, `NURSE`→`Nurse`, `CASHIER`→`Cashier`. |
| `CLINIC_TIME_ZONE` | No | Valid IANA timezone for report-date projection; falls back to `CLINIC_TIMEZONE`, then `Africa/Douala` |
| `CLINIC_NAME` | No | Export heading; default is Santé Plus Polyclinic Bamenda |
| `API_DOCS_ENABLED` | No | `true`/`false`; development defaults on; production defaults off and rejects true |

Copy `.env.example` to `.env` for local work; never commit secrets. Pool limit and timeouts are fixed in the current adapter and await platform standard review. Export row cap is fixed in code. `psql` does not load `.env`.
