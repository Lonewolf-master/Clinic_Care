# Deploying maternity-service to production (EC2)

The `Clinic Care Deployment` workflow (`.github/workflows/ci.yml`) ships maternity-service with every push to `main`:
it runs the maternity tests, builds and pushes `clinic-care-maternity-service:<sha>` to GHCR, runs the maternity
migrations with a dedicated role, then starts the stack from `docker-compose.prod.yml`. The Gateway routes
`/api/v1/maternity` to it.

Do the one-time setup below **before** merging the change that adds maternity to the pipeline. Without it, the
deployment stops at "Prepare deployment configuration" and changes nothing on the server.

## 1. Create the two database roles (once, on the EC2 host)

maternity-service uses two roles, like identity-service and PatientService:

| Role | Used by | Can |
|---|---|---|
| `maternity_migrator` | `maternity-migrator` (one-shot, during deployment) | create and change tables in schema `maternity_db`, which it owns |
| `maternity_runtime` | `maternity-service` | read and write rows in `maternity_db`; cannot change tables |

Generate two passwords. Hexadecimal needs no URL encoding:

```bash
openssl rand -hex 32   # maternity_migrator
openssl rand -hex 32   # maternity_runtime
```

Open psql as the PostgreSQL bootstrap user, from the deployment directory (default `~/clinic-care-prod`):

```bash
docker compose -f docker-compose.prod.yml exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Then run the following, pasting the two passwords in place of the placeholders:

```sql
CREATE ROLE maternity_migrator LOGIN PASSWORD '<maternity_migrator password>';
CREATE ROLE maternity_runtime  LOGIN PASSWORD '<maternity_runtime password>';

-- The migrator owns the schema, so it needs no database-level CREATE.
CREATE SCHEMA maternity_db AUTHORIZATION maternity_migrator;
GRANT CONNECT ON DATABASE clinic_care TO maternity_migrator, maternity_runtime;
GRANT USAGE ON SCHEMA maternity_db TO maternity_runtime;

-- Tables the migrator creates later are readable and writable by the runtime role.
ALTER DEFAULT PRIVILEGES FOR ROLE maternity_migrator IN SCHEMA maternity_db
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO maternity_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE maternity_migrator IN SCHEMA maternity_db
  GRANT USAGE, SELECT ON SEQUENCES TO maternity_runtime;
```

Replace `clinic_care` if the production database (`PROD_POSTGRES_DB`) has another name. Do not grant
`CREATE ON DATABASE` to either role.

## 2. Add the two GitHub secrets

In the repository's **Settings → Environments → production** (where the other `PROD_*` secrets live):

| Secret | Value |
|---|---|
| `PROD_MATERNITY_DATABASE_URL` | `postgres://maternity_runtime:<runtime password>@postgres:5432/clinic_care` |
| `PROD_MATERNITY_MIGRATION_DATABASE_URL` | `postgres://maternity_migrator:<migrator password>@postgres:5432/clinic_care` |

The workflow checks both: host `postgres`, the production database name, these exact role names, and six distinct
roles across identity-service, PatientService and maternity-service.

Nothing else is needed. Staff tokens are checked against identity-service's public keys (JWKS), and the service
reaches PatientService over the internal network.

## 3. Deploy and check

Merge to `main` (or re-run the workflow). The deploy job:

1. runs `maternity-migrator` after the identity and PatientService migrations. If it fails, identity-service,
   PatientService, the Gateway, the frontend and Caddy are started again, and maternity-service keeps its previous
   container, if any;
2. starts the stack and waits until maternity-service reports ready (`/health/ready`, which checks the database).

After the deployment, sign in as a Doctor or Nurse and open **Maternity**. Reception and Admin profiles are refused
(403) by design: identity-service migration 012 grants the maternity codes to Doctor and Nurse only. Staff signed
in before the deployment receive the new permissions when their access token renews (at most 15 minutes).

Labour and delivery stay switched off (`PARTOGRAPH_ENABLED` and `DELIVERY_CAPTURE_ENABLED` default to `false`), and
maternity events are kept in the outbox as `UNROUTED` until a consumer exists (`EVENT_BUS_OPTIONAL=true`).
