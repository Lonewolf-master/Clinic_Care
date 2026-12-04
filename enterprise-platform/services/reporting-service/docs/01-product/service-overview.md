# Service overview

Reporting Service owns a read-optimized, event-derived analytics store and report/export audit records. It provides role-scoped JSON reports and tabular export; it is not the dashboard frontend and does not query Patient, Clinical, Billing, Laboratory, Pharmacy, or Appointment OLTP databases.

## Users

| Role | Scope in this proposal |
|---|---|
| Admin | Dashboard, clinical, financial collections, lab, pharmacy, and exports |
| Doctor | Clinical dashboard/morbidity and clinical exports only |
| Laboratory (Identity role may be `Lab`) | Lab dashboard and TAT report |
| Pharmacist | Pharmacy dashboard and dispensing-volume report |

Roles are taken from the configured Identity JWT claim and require contract confirmation. The source uses both `Laboratory` and `Lab`; both are currently accepted for the same lab-only scope. No other roles receive access. Financial access remains Admin-only; the source's optional Accountant profile is not enabled.

## Delivery status

Partial implementation proposal. Fact handlers are broker-neutral internal methods; no approved event adapter connects them to source services. Reports correctly expose missing data coverage rather than synthesizing values. See [docs.md](../../docs.md).

## Exclusions

No source-service database access, frontend, patient-level output, MINSANTE final template, department-level financial allocation, billed/discount/receivables reconciliation, stock valuation/expiry projection, Audit Service call, event broker, or asynchronous export job is provided.
