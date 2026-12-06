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

### Production cutover and recovery for migration 005

Migration 005 is a coordinated database/application cutover, not an image-only deployment. Before running `npm run migrate`, back up the database and stop or replace every PatientService instance and any other consumer that queries either old schema name. Run the migration container once with `patient_migrator`; only after it succeeds should the new PatientService image start. The deploy workflow runs Identity migrations and then PatientService migrations before starting the application services. The migration and its history insert are transactional; if it fails, PostgreSQL rolls back both renames and the runner does not record 005. Resolve the cause and rerun after verifying both schemas.

If the migration succeeded but the new application must be rolled back, first stop all new PatientService instances. Confirm no later migration depends on the new schema names. Then, as a database administrator, reverse both schema names and remove the recorded migration row so the runner can reapply 005:

```sql
ALTER SCHEMA patient_svc RENAME TO patient_db;
ALTER SCHEMA patient_auth_svc RENAME TO patient_auth_db;
DELETE FROM public.schema_migrations WHERE name = '005_rename_service_schemas.sql';
```

Do not reverse only one schema or delete the history row without reversing both renames. If later migrations depend on the new names, use forward recovery by restoring a compatible PatientService release or preparing a reviewed recovery migration; do not use the simple rollback above.

## Change procedure

1. Make schema changes in a new, sequentially numbered migration; do not edit an already applied migration.
2. Keep changes compatible with deployed data and document any required backfill or downtime.
3. Exercise migration behavior against a disposable PostgreSQL database and test rollback/recovery procedures operationally.
4. Back up the target database and verify the connection/environment before applying in production.
5. Provision runtime and migration roles and grants outside these migrations using the PatientService runbook. Do not run migration commands with either runtime role.

The migration runner does not create database roles, configure central backups, or automatically roll back an already applied migration.
