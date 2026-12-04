# Workflows

## Tariff catalogue

1. Admin lists active catalogue entries, or explicitly requests inactive ones.
2. Admin creates a unique code with category, bilingual names, and whole-XAF price, using an idempotency key.
3. Admin updates names/price or deactivates with a required reason and idempotency key.
4. Each mutation and before/after state are committed with an append-only audit row. Existing invoice lines retain the original name/price snapshot.

## Manual invoice item

1. Cashier/Admin supplies invoice ID, tariff code, quantity, and `Idempotency-Key`—never a price.
2. Repository checks replay, locks the invoice, verifies it is unpaid, reads an active tariff, calculates integer-XAF totals, inserts an immutable line, and updates totals atomically.
3. A duplicate request replays the invoice; changed payload/key reuse conflicts. A concurrent unique-key race is recovered as an idempotent replay.

## Payment

1. Cashier submits positive whole-XAF amount, supported payment method, required Mobile Money reference where applicable, and idempotency key.
2. Within one transaction, the repository locks the invoice, verifies its state and balance, allocates a clinic-year receipt number, writes the immutable payment, updates balance/status, and persists outbox event(s).
3. Commit returns itemized invoice, payment metadata, and escaped printable HTML. A same-key retry replays; different request reuse conflicts.

## Upstream billable event proposal

The internal consumer validates a versioned event envelope, rejects medication billing pending pricing approval, deduplicates by source-service/entity, serializes first-invoice creation per encounter, and appends a matching tariff line transactionally. No event reaches this code from another service until the contract and broker are approved.
