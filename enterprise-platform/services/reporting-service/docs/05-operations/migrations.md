# Migrations

`migrations/001_reporting_read_model.sql` defines the proposed first Reporting-owned projection schema and export audit log. It has not been applied or validated against PostgreSQL. There are no seeds or operational datasets.

Before any shared or production deployment:

1. Confirm the Reporting-owned Neon database, least-privilege role/search path, migration runner, PostgreSQL version, backup, lock, and recovery procedure.
2. Review event payload fields, classification, timestamps, and storage with source owners/Privacy.
3. Test the DDL, indexes, constraints, immutable triggers, repository queries, migration order, and recovery on an isolated PostgreSQL instance.
4. Apply the migration as a controlled deployment step—not from server startup and not concurrently from replicas.
5. Verify `/health/ready`, synthetic projection ingestion, role-separated queries, and export audit.

No down migration or rollback is claimed. Use a documented forward-recovery plan if schema changes are applied. The service includes no migration runner/version table.
