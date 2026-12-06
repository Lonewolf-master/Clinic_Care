# Data integrity

## Transaction boundaries

- Staff patient creation and clinic-ID allocation occur in one database transaction, along with the registered event and configured access-audit write.
- Patient updates write the patient row, before/after history, and outbox event together.
- Deactivation writes patient status/reason, history, event, and access audit transactionally.
- Portal self-registration creates a patient and account in one transaction. OTP delivery occurs after commit.
- Offline sync commits each operation independently, so one bad/conflicting operation does not roll back the entire batch.

## Uniqueness and concurrency

- UUID patient IDs are generated uniquely; `clinic_id` has a unique constraint.
- Clinic ID sequence allocation is atomic per year via the counter model and transaction.
- Patient phone numbers are deliberately not unique; duplicate detection is advisory and concurrent registrations may both pass it.
- A `USE_EXISTING` registration decision is checked against the fresh duplicate lookup. If the selected candidate is no longer a match, the service rejects the request before patient or outbox insertion.
- Portal account phone and ClinicCare ID are unique, as are account patient references and refresh-token hashes.
- Offline idempotency keys and provisional patient IDs are unique in their table.

## Audit and event consistency

- Audit/history tables reject mutation and truncate via database triggers.
- Before/after patient values are stored as JSONB. Audit records should not be treated as a substitute for backups.
- Outbox payloads are committed with patient state to avoid publishing an event for a rolled-back patient change.
- Event delivery is at least once; downstream consumers must deduplicate by `eventId`.

## Operational safeguards

- Apply migrations using the service migration runner and back up the target database according to deployment policy.
- Configure production least-privilege grants outside the SQL migrations.
- Do not run integration tests against production. The integration suite expects a dedicated `_test` database.
- Review index/query plans and performance with representative data before asserting the 50,000-record target.
