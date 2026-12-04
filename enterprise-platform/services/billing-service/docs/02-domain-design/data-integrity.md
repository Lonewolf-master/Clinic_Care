# Data integrity

- Invoice row locks serialize concurrent payment and manual line updates.
- Payment record, invoice totals/status, number counter, and outbox rows commit or roll back as one transaction.
- Manual tariff append is protected by unique `(created_by, idempotency_key)` and replays after both normal retry and unique-constraint races.
- Tariff mutations write before/after audit and catalogue state in one transaction. Retry keys are unique per actor across tariff operations.
- Event input uses a natural `(source_service, source_entity_id)` unique key; duplicates are verified against patient, encounter, service, category, and quantity.
- Monetary values remain integer XAF in memory and PostgreSQL; API JSON exposes decimal strings, avoiding JSON number precision loss.
- PostgreSQL checks and unique constraints reinforce service validation.
- Database triggers reject updates/deletes of tariff audit, invoice-line, and payment rows; no correction/deletion route is provided.
- Cross-service identities are not fetched or verified here; their validity/authorization contract is outstanding.

Known gaps: no database integration/concurrency test run, no historical data migration, no credit-note or void ledger, no broker inbox/outbox delivery, and no reconciliation against external provider statements.
