# Migrations

`migrations/001_billing_core.sql` is a proposed initial schema. It has not been applied or validated against a live/isolated PostgreSQL instance and contains no tariff seeds.

Before any non-disposable deployment:

1. Obtain database/Architect review and confirm the Billing-owned Neon database, role, schema/search path, migration tooling, backup, lock, and recovery procedure.
2. Test the migration on an isolated PostgreSQL database at the supported version; verify constraints, indexes, transaction behavior, and application queries.
3. Record an explicit backup/rollback or forward-recovery plan. The file wraps DDL in a transaction but has no separately verified down migration.
4. Apply once as a controlled deployment step—not from application startup and not concurrently from replicas.
5. Verify `/health/ready`, then tariff administration and payment behavior against synthetic fixtures.

The service currently has no migration runner, version table, seed data, or production rollback command. Never manually alter production schema or use this proposal to imply migration approval.
