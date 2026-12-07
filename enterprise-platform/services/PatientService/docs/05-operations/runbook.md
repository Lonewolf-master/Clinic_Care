# Runbook

## Local startup

1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env` and replace the three example secrets with distinct random values of at least 32 bytes.
3. Start local PostgreSQL: `docker compose up -d --wait`.
4. Install locked dependencies: `npm ci`.
5. Apply schema: `npm run migrate`.
6. Start the service: `npm run dev`.
7. Check liveness at `http://localhost:8002/health`.

## Stop

Send SIGTERM or SIGINT. The server stops the outbox timer, closes the HTTP server, and then closes the database connection.

## Tests

- Run the deterministic suites with `npm test`.
- Integration tests require a dedicated database ending in `_test`; verify `DATABASE_URL` before invoking `npm run test:integration`.
- Performance suite: `npm run test:perf`. Seed synthetic records with `npm run seed:perf` only in a disposable/test database.

## Common checks

| Symptom | Checks |
|---|---|
| Startup rejects configuration | Verify required secret lengths/distinctness, `NODE_ENV`, `DB_DRIVER`, language, timezone, and numeric settings. |
| Database connection/migration fails | Check database availability, `DATABASE_URL`, driver selection, permissions, and `public.schema_migrations`. |
| Staff API returns 401/403 | Confirm Bearer token realm, signature, audience, issuer, expiration, and role capability. |
| Portal login blocked | Confirm account phone verification and lock state; reset access through the supported OTP flow. |
| Photo upload fails | Send raw JPEG with `Content-Type: image/jpeg`; ensure payload is <=2 MiB and storage directory is writable. |
| History is empty/unavailable | The current HistoryProvider is a stub; external history integration is not configured. |
| Outbox does not reach other services | Current publisher is in-process only; configure/implement a durable broker adapter before relying on cross-service delivery. |

## Production readiness

Production Compose deploys PatientService in the shared Postgres database. Staff tokens are verified with a public IdentityService key injected by the deployment workflow; the PatientService runtime does not fetch JWKS over the internal plaintext HTTP connection. Identity staff tokens carry the shared `cliniccare-staff-apis` audience.

### Database roles and secrets

Do not use the PostgreSQL bootstrap account for either application service or either migration runner. Before deployment, provision four distinct login roles: `identity_runtime`, `identity_migrator`, `patient_runtime`, and `patient_migrator`. Use a database administrator connection to run the following once. Replace the password placeholders with unique generated passwords; do not commit them or paste them into chat.

```sql
CREATE ROLE identity_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '<identity-runtime-password>';
CREATE ROLE identity_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '<identity-migration-password>';
CREATE ROLE patient_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '<patient-runtime-password>';
CREATE ROLE patient_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '<patient-migration-password>';

GRANT CONNECT ON DATABASE clinic_care TO identity_runtime, identity_migrator, patient_runtime, patient_migrator;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE SCHEMA IF NOT EXISTS identity_svc;
CREATE SCHEMA IF NOT EXISTS patient_db;
CREATE SCHEMA IF NOT EXISTS patient_auth_db;
ALTER SCHEMA identity_svc OWNER TO identity_migrator;
ALTER SCHEMA patient_db OWNER TO patient_migrator;
ALTER SCHEMA patient_auth_db OWNER TO patient_migrator;

DO $$
DECLARE obj record;
BEGIN
  FOR obj IN
    SELECT n.nspname, c.relname, c.relkind
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('identity_svc', 'patient_db', 'patient_auth_db')
      AND c.relkind IN ('r', 'p', 'S', 'v', 'm', 'f')
  LOOP
    EXECUTE format(
      'ALTER %s %I.%I OWNER TO %I',
      CASE obj.relkind
        WHEN 'S' THEN 'SEQUENCE'
        WHEN 'v' THEN 'VIEW'
        WHEN 'm' THEN 'MATERIALIZED VIEW'
        WHEN 'f' THEN 'FOREIGN TABLE'
        ELSE 'TABLE'
      END,
      obj.nspname,
      obj.relname,
      CASE WHEN obj.nspname = 'identity_svc' THEN 'identity_migrator' ELSE 'patient_migrator' END
    );
  END LOOP;

  FOR obj IN
    SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS identity_args, p.prokind
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('identity_svc', 'patient_db', 'patient_auth_db') AND p.prokind IN ('f', 'p')
  LOOP
    EXECUTE format(
      'ALTER %s %I.%I(%s) OWNER TO %I',
      CASE obj.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END,
      obj.nspname,
      obj.proname,
      obj.identity_args,
      CASE WHEN obj.nspname = 'identity_svc' THEN 'identity_migrator' ELSE 'patient_migrator' END
    );
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS public.schema_migrations(
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
GRANT USAGE ON SCHEMA public TO patient_migrator;
GRANT SELECT, INSERT ON public.schema_migrations TO patient_migrator;

GRANT USAGE ON SCHEMA identity_svc TO identity_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA identity_svc TO identity_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA identity_svc TO identity_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE identity_migrator IN SCHEMA identity_svc
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO identity_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE identity_migrator IN SCHEMA identity_svc
  GRANT USAGE, SELECT ON SEQUENCES TO identity_runtime;

GRANT USAGE ON SCHEMA patient_db, patient_auth_db TO patient_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA patient_db, patient_auth_db TO patient_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA patient_db, patient_auth_db TO patient_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE patient_migrator IN SCHEMA patient_db
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO patient_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE patient_migrator IN SCHEMA patient_db
  GRANT USAGE, SELECT ON SEQUENCES TO patient_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE patient_migrator IN SCHEMA patient_auth_db
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO patient_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE patient_migrator IN SCHEMA patient_auth_db
  GRANT USAGE, SELECT ON SEQUENCES TO patient_runtime;
```

For databases other than `clinic_care`, change the database name in the `GRANT CONNECT` statement and in the temporary `GRANT CREATE` / `REVOKE CREATE` commands below. Configure these GitHub `production` environment secrets with URL-encoded credentials and Compose host `postgres`: `PROD_IDENTITY_DATABASE_URL`, `PROD_IDENTITY_MIGRATION_DATABASE_URL`, `PROD_PATIENT_DATABASE_URL`, and `PROD_PATIENT_MIGRATION_DATABASE_URL`. Each URL must use its corresponding role; the deployment workflow rejects duplicate roles and bootstrap credentials. Also set distinct 64-character hexadecimal secrets `PROD_PATIENT_STAFF_JWT_SECRET`, `PROD_PATIENT_PATIENT_JWT_SECRET`, and `PROD_PATIENT_OTP_HMAC_SECRET`. Never put secret values in source control.

The migration role owns only the PatientService schemas. Neither runtime role can change schemas. Migration 005 additionally needs database-level `CREATE` for schema renames. Immediately before the approved deployment, a DBA must grant it temporarily:

```sql
GRANT CREATE ON DATABASE clinic_care TO patient_migrator;
```

After the PatientService migration succeeds or fails, revoke it:

```sql
REVOKE CREATE ON DATABASE clinic_care FROM patient_migrator;
```

The DBA who grants this privilege owns its cleanup, including after a failed or interrupted deployment. Confirm the migration container is no longer running, revoke the grant, and verify it is gone before closing the deployment:

```sql
SELECT has_database_privilege('patient_migrator', 'clinic_care', 'CREATE') AS patient_migrator_has_create;
```

Replace `clinic_care` with the configured database name when it differs. The result must be `false`. The deployment workflow does not manage this DBA grant. Do not grant database-level `CREATE` to either runtime role or leave it on `patient_migrator` between cutovers. Keep migration URLs available only to the controlled deployment workflow. The PatientService migrator cannot access other service schemas without separate schema/table grants.

### Controlled production deployment

The workflow runs the PatientService unit, API, view, and security suites on pull requests and before production deployment. A passing test job gates the production job. Each run for `main` joins a single `clinic-care-production` concurrency group, so main runs are queued rather than run in parallel, and pull requests are grouped separately. GitHub may start queued runs in any order, so the deploy job additionally verifies that its own `GITHUB_SHA` is the current tip of `main` before it builds anything, runs any migration, or contacts the deployment host, and fails without side effects when a newer commit exists; the newer run owns the release. The same check applies to a manual `workflow_dispatch` deploy, which runs the tip of `main` and therefore passes it. A **re-run** of a failed run is the only case that may proceed when its commit is no longer the tip, and only to finish recovery for its own release (see [Who resumes a failed release](#who-resumes-a-failed-release)). It is evaluated before the deployment job touches the host, so a refused run cannot leave migrations or containers half-changed. The deploy job builds and pushes versioned images to GHCR, then starts PostgreSQL, records which PatientService and IdentityService containers are running on the deployment host, and stops them before migrations. If preparation fails or is cancelled before Identity migration starts, recovery starts those existing containers and waits for health before clearing the host-side recovery marker; this handles a lost SSH acknowledgement after a stop took effect. Once Identity migration starts, the marker is cleared and Identity migration recovery owns restoration. If the Identity migrator fails or is cancelled, recovery reruns it using the same release image; the runner reads `identity_svc.schema_migrations`, skips each committed migration, and applies only pending files (each file and its history row commit in one transaction). Shared services start only after that succeeds; PatientService remains stopped because its migration was skipped. If the PatientService migration fails or is cancelled after Identity migrations succeed, recovery restores IdentityService, the Gateway, frontend, and Caddy while leaving PatientService stopped. In either case, resolve the migration state and explicitly deploy PatientService afterward.

#### Who resumes a failed release

The deploy job refuses to run when its commit is no longer the tip of `main`, so a failed release cannot be resumed by dispatching a new deployment once `main` has advanced, and the newer tip does not inherit the failed release's recovery. Images are tagged with the release SHA, so a fresh dispatch cannot resume the failed release either.

Recovery is owned by a named operator, and these are the only supported routes:

1. **Re-run the failed run** (keeps the release's own SHA, its images, and its migration state). Use **Re-run failed jobs** on the original run in the Actions UI. The freshness check permits a re-run because `github.run_attempt` is greater than 1, and the run then confirms on the deployment host that PatientService is not running before it proceeds. If PatientService is still running, or the host cannot be inspected, or the deployment directory is missing, the re-run stops: there is no interrupted release to resume, so deploy the newest `main` commit instead. A resumed run records a `::warning::` because its commit is no longer the tip; put that in the incident log.
2. **Deploy the newest `main` tip normally** once the fault is resolved. This releases the newer commit and starts PatientService from its own migration state, but it does not complete a partially applied PatientService migration. If migration 005 is mid-way, finish it with route 1 before deferring to this route.

A new `workflow_dispatch` run can never bypass the check; only re-running the original failed run can.

In both routes, PatientService stays stopped until a deployment succeeds. If neither route can run (for example the newer commit's tests fail), start PatientService by hand on the deployment host with `docker compose -f docker-compose.prod.yml up -d --wait patient-service` only after confirming the migration state, and record it in the incident log. Do not leave PatientService stopped without an owner and a ticket.

Production PatientService staff API requests validate the signed access token locally and ask IdentityService to confirm its current account state on every request. There is no revocation cache: an account deactivation is enforced on the next request, while an in-flight request may complete. If IdentityService cannot be reached, staff API requests fail with HTTP 503. The deployment uses GitHub secret `PROD_IDENTITY_INTERNAL_SERVICE_TOKEN` as the shared `INTERNAL_SERVICE_TOKEN` for IdentityService and PatientService; set it to 32 random bytes encoded as 64 hexadecimal characters.

The workflow derives the Identity public key from `PROD_IDENTITY_JWT_PRIVATE_KEY` and injects only the public key into PatientService. For local Compose, put the public half in `PATIENT_IDENTITY_JWT_PUBLIC_KEY` (for example, `openssl pkey -in identity-private-key.pem -pubout`) and set `IDENTITY_ACCESS_TOKEN_AUDIENCE=cliniccare-staff-apis`. Coordinate public-key rotation by deploying the matching new key before Identity starts signing with it.

Identity access tokens issued before the shared audience was introduced do not contain `aud` and will be rejected by PatientService after this deployment. Allow affected staff clients to refresh or sign in again.

Until a real notification sender is configured, production registration and OTP request/verification return HTTP 503. A valid, unexpired password-reset token already issued after OTP proof remains usable without the sender because completing the reset sends no message. Before production traffic, replace stub integrations, configure durable/shared photo storage, set up backups/restore tests and secret rotation, define audit retention/forwarding, configure monitoring/alerts, and verify performance on representative infrastructure. Do not treat `/health` as a readiness or dependency-health check.
