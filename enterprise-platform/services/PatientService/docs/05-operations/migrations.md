# Migrations

## Applying migrations

From `services/PatientService`:

```sh
npm run migrate
```

The script needs only `DATABASE_URL` (and optionally `DB_DRIVER`). It takes an advisory lock, creates `patient_db.schema_migrations` if needed, and applies the pending sorted files matching `NNN_*.sql` and their ledger rows in one transaction. Already recorded filenames are skipped.

Run it as a controlled deployment step, before the new service version starts (AGENTS.md §5.4, §13.10); the server does not migrate at start-up. Under docker-compose this is the one-shot `patient-service-migrate` job, which `patient-service` waits for (`service_completed_successfully`).

**Ledger move.** Releases before this one recorded applied files in `public.schema_migrations` (the legacy ledger).

- *Import, once.* While `patient_db.schema_migrations` is still empty, the runner copies this service's rows from the legacy ledger, keeping their original `applied_at`, so an already-migrated database is not replayed. Once the new ledger has rows the legacy ledger is never read again, so a role without access to it does not block later runs. If the legacy ledger exists but the role cannot read it on that first run, the runner stops with an error instead of replaying: run it once with a role that can read it, or copy the rows into `patient_db.schema_migrations` by hand.
- *Mirror.* When the legacy ledger exists and the role may insert into it, every newly applied file is recorded there too, so an older runner does not treat it as pending. When it may not, the runner prints a warning naming the files.

**Rollback.** Rolling back the server alone runs no SQL. Do not run the previous release's migration CLI against a database the new runner has migrated unless every file in `patient_db.schema_migrations` is also in `public.schema_migrations` (true whenever no mirroring warning was printed); otherwise first copy the missing rows across:

```sql
INSERT INTO public.schema_migrations(name, applied_at)
SELECT name, applied_at FROM patient_db.schema_migrations
ON CONFLICT (name) DO NOTHING;
```

The two runners do not share a lock (the previous CLI takes none), so never run them at the same time.

## Current sequence

| File | Change |
|---|---|
| `001_init_schema.sql` | Enable `pg_trgm`; create patient schemas, patient table, ID counter, and search indexes. |
| `002_audit_and_outbox.sql` | Add append-only audit/history tables and transactional outbox. |
| `003_offline_registrations.sql` | Add offline-sync idempotency and result storage. |
| `004_patient_portal_auth.sql` | Add portal accounts, refresh tokens, and OTP challenge tables. |

## Change procedure

1. Make schema changes in a new, sequentially numbered migration; do not edit an already applied migration.
2. Keep changes compatible with deployed data and document any required backfill or downtime.
3. Exercise migration behavior against a disposable PostgreSQL database and test rollback/recovery procedures operationally.
4. Back up the target database and verify the connection/environment before applying in production.
5. Provision production database roles and grants outside these migrations using least privilege.

The migration runner does not create database roles, configure central backups, or automatically roll back an already applied migration.
