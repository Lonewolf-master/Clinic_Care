# Physical PostgreSQL schema

The proposed physical model is [`migrations/001_reporting_read_model.sql`](../../migrations/001_reporting_read_model.sql). It contains:

- `reporting_event_inbox` with unique event ID and payload digest.
- Append-only inbox and daily registration, clinical, lab, pharmacy, and revenue fact tables with uniqueness for source events/source entities; update/delete triggers reject mutation.
- Date/dimension indexes for date-range aggregates and ICD-10 expansion.
- `report_export_logs` and `report_generation_logs` with immutable update/delete triggers.
- Check constraints for known category/cohort values, nonnegative durations/quantities, and positive XAF collection amounts.

Source event IDs are logical identifiers; there are no cross-service foreign keys. Only approved, minimized dimensions are persisted; no names, phones, addresses, national IDs, or patient ID are stored in the fact tables.

Migration status: proposed, not applied or tested against PostgreSQL. The repository has no approved migration runner, version table, seed data, tested down migration, or deployment/rollback process. See [migration operations](../05-operations/migrations.md).
