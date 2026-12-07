# Configuration

Copy `.env.example` to a local `.env` (never commit it) and supply:

| Variable | Required | Meaning |
|---|---:|---|
| `NODE_ENV` | No | Defaults to `development`; docs default enabled only in development |
| `PORT` | No | Defaults to `3006`; must be an integer 1–65535 |
| `DATABASE_URL` | Yes | PostgreSQL connection URL with `sslmode=require`; certificate validation is enabled |
| `JWT_JWKS_URL` | Yes | HTTP(S) JWKS endpoint; HTTPS required except localhost |
| `JWT_ISSUER` | Yes | Expected JWT `iss` |
| `JWT_AUDIENCE` | Yes | Expected JWT `aud`; IdentityService staff tokens use `cliniccare-staff-apis` |
| `JWT_ROLE_CLAIM` | Yes | Claim containing a role string or array; exact Identity shape must be approved |
| `CLINIC_TIME_ZONE` | Yes | Valid IANA timezone used for invoice/receipt year allocation |
| `CLINIC_NAME` | No | Receipt heading; defaults to Santé Plus Polyclinic |
| `API_DOCS_ENABLED` | No | `true`/`false`; defaults true only in development and must be false in production |

Never put credentials into examples, logs, source control, or Docker images. Use dedicated least-privilege billing database credentials. Pool limits/timeouts are currently fixed in code (10 clients, 5-second connect timeout, 30-second idle timeout) and await platform configuration standards.
