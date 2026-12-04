# Acceptance criteria

| Source case | Scenario | Expected behavior | Delivery status |
|---|---|---|---|
| TC-BIL-001 | Consultation, lab, and pharmacy events consolidate once | Event transport creates one encounter invoice with deduplicated lines | Partial: internal consultation/lab handler only; pharmacy and transport blocked |
| TC-BIL-002 | Cash partial payment then Mobile Money settlement | Exact XAF values; `UNPAID → PARTIALLY_PAID → PAID`; receipt per payment | Core transaction implemented; requires PostgreSQL integration test |
| TC-BIL-003 | Overpayment, zero/negative payment, or missing Mobile Money reference | Reject with validation response and no payment mutation | Implemented in rules/repository; unit coverage for validation, DB behavior not integration-tested |
| TC-BIL-004 | Receipt sequence and post-payment line immutability | Sequential receipt; manual line changes conflict after first payment | Implemented; printing and database/concurrency acceptance remain unverified |
| TC-BIL-005 | Credit note and cashier reconciliation | Reversal and totals reconcile with ledger | Not implemented |

Additional implemented checks: malformed/unknown request fields are rejected; cashier cannot view inactive tariffs or administer catalogues; Admin-only tariff mutations require audit reason for updates; idempotency replay returns a stable response; OpenAPI parses and lists implemented routes.

Do not treat these criteria as production acceptance until repository integration, migration, Identity, and upstream event tests run against approved test infrastructure.
