# Database schema

The proposed physical model is in [`migrations/001_billing_core.sql`](../../migrations/001_billing_core.sql). It creates tariff, audit, invoice, line, payment, number-counter, and outbox tables with primary keys, constraints, and indexes for current filters and idempotency.

Highlights:

- Currency is PostgreSQL `bigint`; IDs are UUIDs; timestamps are `timestamptz`.
- `billing_invoices.encounter_id` is unique when populated; Patient/Encounter IDs do not have physical FKs.
- Invoice checks enforce nonnegative totals, `net = subtotal - discount`, `balance = net - paid`, and state/balance consistency.
- Line checks enforce quantity/total consistency. Partial unique indexes support event-source deduplication and manual idempotency.
- Payment checks enforce positive amounts and method/reference combinations; unique indexes protect receipts and payment retries.
- Tariff audit keys are unique per actor and request key; before/after JSON captures catalogue changes.
- Database triggers reject update/delete attempts on audit, invoice-line, and payment history tables.
- Counter row upsert allocates sequence numbers atomically.
- Outbox index supports pending rows but is not a delivery mechanism.

Migration status: **not applied or tested against PostgreSQL**. No down migration, schema version table, seed file, deployment lock, or approved migration tool is provided. Production application requires DBA/Architect review and a controlled, tested migration plan.
