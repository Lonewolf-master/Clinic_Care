# Business rules

| Source rule | Enforced behavior |
|---|---|
| BR-BIL-01 / SRS-BRL-07 — no overpayment | A payment transaction locks the invoice, compares amount to current balance, updates invoice and payment together, and returns 422 when the amount exceeds balance. |
| BR-BIL-02 / SRS-BRL-08 — immutability | Manual additions are allowed only while unpaid with no committed payment. Payment rows have no update/delete API. Credit-note correction is not implemented. |
| BR-BIL-03 — XAF integer precision | Inputs are unsigned whole-number decimal strings; arithmetic uses `BigInt`; PostgreSQL stores `bigint`; API serializes money as strings. |
| BR-BIL-04 — event idempotency | Internal consumer uses source service/entity uniqueness and verifies replay data before returning the original invoice. No broker guarantees are claimed. |
| BR-BIL-05 — Mobile Money reference | MTN MoMo and Orange Money require a non-empty reference of at most 100 characters. |
| BR-BIL-06 / OD-12 — discount and insurance policy | Unresolved. Discount and Insurance/Corporate posting are unavailable; insurance requests fail closed. |

Additional implementation rules: service codes are unique; tariff prices are not client-supplied; tariff updates are audited and do not rewrite captured invoice line descriptions/prices; deactivation prevents future use but retains history. Database triggers reject changes/deletes to audit, line, and payment history. Admin changes and manual-line/payment requests require idempotency keys. Invoice and receipt counters are allocated transactionally in clinic timezone. No rounding is performed.

The four API tariff categories are the Module 6 SRS proposal. The Pharmacy invoice category exists in schema vocabulary but pharmacy tariff/event mapping is not enabled.
