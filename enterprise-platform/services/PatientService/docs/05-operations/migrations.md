# Migrations

## Applying migrations

From `services/PatientService`:

```sh
npm run migrate
```

The script loads database-only configuration and applies sorted files matching `NNN_*.sql`. Each file and its migration-record insert run in a transaction. Already recorded filenames are skipped. In production, a database administrator must provision `public.schema_migrations` and grant the migration role `SELECT` and `INSERT`; the production runner refuses to create it with its restricted role.

## Current sequence

| File | Change |
|---|---|
| `001_init_schema.sql` | Enable `pg_trgm`; create patient schemas, patient table, ID counter, and search indexes. |
| `002_audit_and_outbox.sql` | Add append-only audit/history tables and transactional outbox. |
| `003_offline_registrations.sql` | Add offline-sync idempotency and result storage. |
| `004_patient_portal_auth.sql` | Add portal accounts, refresh tokens, and OTP challenge tables. |
| `005_rename_service_schemas.sql` | Rename `patient_db` to `patient_svc` and `patient_auth_db` to `patient_auth_svc` without dropping data. |
| `006_outbox_unrouted_status.sql` | Add `UNROUTED` as a terminal outbox state for events without an approved consumer. |

### Production cutover and recovery for migration 005

Migration 005 is a coordinated database/application cutover, not an image-only deployment. Before running `npm run migrate`, back up the database and stop or replace every PatientService instance and any other consumer that queries either old schema name. PostgreSQL requires database-level `CREATE` to rename a schema. Immediately before the deployment runs PatientService migrations, a DBA must temporarily grant that privilege to `patient_migrator`:

```sql
GRANT CREATE ON DATABASE clinic_care TO patient_migrator;
```

Use the configured production database name in place of `clinic_care` when it differs.

Run the migration container once with `patient_migrator`; only after it succeeds should the new PatientService image start. The deploy workflow runs Identity migrations and then PatientService migrations before starting the application services. As soon as the cutover succeeds (or the migration fails and rolls back), revoke the temporary privilege:

```sql
REVOKE CREATE ON DATABASE clinic_care FROM patient_migrator;
```

Use the same configured database name for the revoke. The DBA who granted `CREATE` owns its cleanup, including after a failed or interrupted workflow. Confirm the migrator is no longer active, revoke the privilege, and verify it before closing the deployment:

```sql
SELECT has_database_privilege('patient_migrator', 'clinic_care', 'CREATE') AS patient_migrator_has_create;
```

Replace `clinic_care` with the configured database name when it differs. The result must be `false`; the deployment workflow does not manage this DBA grant.

Do not grant database-level `CREATE` to either runtime role or leave it on `patient_migrator` between cutovers. The migration and its history insert are transactional; if it fails, PostgreSQL rolls back both renames and the runner does not record 005. Resolve the cause and rerun after verifying both schemas.

If the migration succeeded but the new application must be rolled back, first stop all new PatientService instances. Confirm no later migration depends on the new schema names. Then, as a database administrator, reverse both schema names and remove the recorded migration row in one transaction so the runner can reapply 005:

```sql
BEGIN;
ALTER SCHEMA patient_svc RENAME TO patient_db;
ALTER SCHEMA patient_auth_svc RENAME TO patient_auth_db;
DELETE FROM public.schema_migrations WHERE name = '005_rename_service_schemas.sql';
COMMIT;
```

If any statement fails, issue `ROLLBACK` and leave the newer application stopped. After `COMMIT`, verify both old schemas exist, both new schemas are absent, and the 005 history row is absent before starting an application that queries the old schema names:

```sql
SELECT
  EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_db') AS patient_db_exists,
  EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_db') AS patient_auth_db_exists,
  EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_svc') AS patient_svc_exists,
  EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'patient_auth_svc') AS patient_auth_svc_exists,
  EXISTS (SELECT 1 FROM public.schema_migrations WHERE name = '005_rename_service_schemas.sql') AS migration_005_recorded;
```

The expected result is `true, true, false, false, false`. Do not reverse only one schema or delete the history row without reversing both renames. An application release predating the RS256 verifier accepts HS256 staff tokens only, so restarting it against IdentityService-issued RS256 tokens causes staff API authentication to fail. Prefer forward recovery: keep the renamed schemas and migration record, then deploy a PatientService release that supports the current schemas and IdentityService RS256 tokens. If the schema rollback already committed, reapply migration 005 through the controlled migrator before deploying that compatible release; do not restart the HS256-only image.

## Change procedure

1. Make schema changes in a new, sequentially numbered migration; do not edit an already applied migration.
2. Keep changes compatible with deployed data and document any required backfill or downtime.
3. Exercise migration behavior against a disposable PostgreSQL database and test rollback/recovery procedures operationally.
4. Back up the target database and verify the connection/environment before applying in production.
5. Provision runtime and migration roles and grants outside these migrations using the PatientService runbook. Do not run migration commands with either runtime role.

The migration runner does not create database roles, configure central backups, or automatically roll back an already applied migration.
