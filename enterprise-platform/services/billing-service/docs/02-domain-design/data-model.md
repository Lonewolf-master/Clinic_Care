# Logical data model

Billing Service owns all tables below. `patientId`, `encounterId`, `actorId`, and event source IDs are logical references; there are no cross-service foreign keys.

| Entity | Important fields | Ownership and notes |
|---|---|---|
| ServiceTariff | code, category, English/French names, XAF unit price, active flag | Admin-managed; no approved seed values |
| Invoice | ID/number, patient and optional encounter IDs, subtotal/discount/net/paid/balance XAF, state | Encounter unique where present; financial invariants checked in database |
| InvoiceLineItem | invoice ID, source identity/event, idempotency, code/category, captured description/quantity/unit/net XAF | Immutable through current API; source identity unique for event replay |
| Payment | invoice ID, receipt number, positive XAF amount, method/reference, cashier ID, timestamp, idempotency | Append-only through current API; invoice-locked payment |
| BillingAuditEntry | actor, action, tariff code, reason, before/after JSON, idempotency key | Append-only tariff mutation history; does not include patient data |
| NumberCounter | kind, clinic year, last number | Atomic `INV` and `REC` sequences |
| EventOutbox | event ID/type, aggregate ID, payload, delivery state/time | Payment/settlement records; no publisher/dispatcher exists |

CreditNote, cashier shift, discount approval, and reconciliation entities are not present. Their requirements remain unresolved/unimplemented.
