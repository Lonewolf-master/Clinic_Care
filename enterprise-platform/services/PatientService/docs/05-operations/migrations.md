# Migrations

## Applying migrations

From `services/PatientService`:

```sh
npm run migrate
```

The script loads configuration, connects to the configured PostgreSQL-compatible database, creates `public.schema_migrations` if needed, and applies sorted files matching `NNN_*.sql`. Each file and its migration-record insert run in a transaction. Already recorded filenames are skipped.

## Current sequence

| File | Change |
|---|---|
| `001_init_schema.sql` | Enable `pg_trgm`; create patient schemas, patient table, ID counter, and search indexes. |
| `002_audit_and_outbox.sql` | Add append-only audit/history tables and transactional outbox. |
| `003_offline_registrations.sql` | Add offline-sync idempotency and result storage. |
| `004_patient_portal_auth.sql` | Add portal accounts, refresh tokens, and OTP challenge tables. |
| `005_rename_service_schemas.sql` | Rename the legacy data and auth schemas to `patient_svc` and `patient_auth_svc` without moving or dropping their data. |

## Change procedure

1. Make schema changes in a new, sequentially numbered migration; do not edit an already applied migration.
2. Keep changes compatible with deployed data and document any required backfill or downtime.
3. Exercise migration behavior against a disposable PostgreSQL database and test rollback/recovery procedures operationally.
4. Back up the target database and verify the connection/environment before applying in production.
5. Provision production database roles and grants outside these migrations using least privilege.

The migration runner does not create database roles, configure central backups, or automatically roll back an already applied migration.
