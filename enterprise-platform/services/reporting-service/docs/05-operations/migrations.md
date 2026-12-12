# Migrations

`migrations/001_reporting_read_model.sql` defines the Reporting projection schema and export audit log. It has no seeds or operational datasets. The migration runner applies numbered migrations once, under an advisory lock, records checksums, and verifies all eight append-only triggers.

**Approved 2026-12-11:** the current migration behavior is approved for the disposable local Compose database and the configured production bootstrap/migrator. Production currently targets the shared `clinic_care` database; long-term database ownership remains open in the [platform decision register](../../../../../docs/open-decisions.md). This approval is not evidence that a production deployment has run or passed health checks.

For any future migration change:

1. Confirm the Reporting-owned Neon database, least-privilege role/search path, migration runner, PostgreSQL version, backup, lock, and recovery procedure.
2. Review event payload fields, classification, timestamps, and storage with source owners/Privacy.
3. Test the DDL, indexes, constraints, immutable triggers, repository queries, migration order, and recovery on an isolated PostgreSQL instance.
4. Apply the migration through the reviewed one-shot migration process—not from service startup and not concurrently from replicas.
5. Verify `/health/ready`, synthetic projection ingestion, role-separated queries, and export audit.

No down migration or rollback is claimed. Use a documented forward-recovery plan if schema changes are applied.
