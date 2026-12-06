# Configuration

| Variable | Required | Purpose |
|---|---:|---|
| `NODE_ENV` | No | Defaults `development`; docs default enabled only in development |
| `PORT` | No | Defaults `3007`, range 1–65535 |
| `DATABASE_URL` | Yes | Dedicated PostgreSQL/Neon URL with `sslmode=require` |
| `JWT_JWKS_URL` | Yes | HTTPS JWKS URL; HTTP allowed only for localhost |
| `JWT_ISSUER` | Yes | Expected token issuer |
| `JWT_AUDIENCE` | Yes | Must match IdentityService `ACCESS_TOKEN_AUDIENCE`; `cliniccare-staff-apis` is the Identity default |
| `JWT_ROLE_CLAIM` | Yes | Claim carrying a role string or array |
| `CLINIC_TIME_ZONE` | Yes | Valid IANA timezone for report-date projection |
| `CLINIC_NAME` | No | Export heading; default is Santé Plus Polyclinic Bamenda |
| `API_DOCS_ENABLED` | No | `true`/`false`; development defaults on; production defaults off and rejects true |

Copy `.env.example` to `.env` for local work; never commit secrets. Pool limit and timeouts are fixed in the current adapter and await platform standard review. Export row cap is fixed in code. `psql` does not load `.env`.
