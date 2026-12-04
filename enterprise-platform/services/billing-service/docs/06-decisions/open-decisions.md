# Open decisions and implementation proposals

See the [root open-decision record](../../../../../docs/open-decisions.md) for shared platform gaps and the existing OD-04, OD-08, and OD-12 records.

## Billing scope not yet approved or implementable

- **OD-12 (Module 6):** discount ceiling/approval, approved Insurance/Corporate payer list and co-payment semantics, and whether lab/pharmacy charges are billed before or after service. Discount logic and insurance posting are disabled; insurer requests fail closed.
- **Tariff seed values:** Finance/Admin must supply approved XAF codes, names, categories, and prices. There are no defaults or seed rows.
- **Event contract and transport (OD-08):** confirm broker, event schemas/envelopes, event source IDs, ordering/retry/DLQ, and service ownership. Current internal payload shape is proposed only. Approve pharmacy SKU/quantity/tariff mapping before medication billing.
- **Standalone event scope:** the logical model permits a nullable encounter for walk-in lab/pharmacy, while the internal handler requires an encounter. Confirm how those events map to an invoice before supporting standalone billing.
- **Event transaction policy:** confirm how a failed tariff lookup/unknown patient/encounter is retried or dead-lettered and how upstream event changes are handled.
- **Patient lookup and Receptionist scope:** approve Patient Service contract, data minimization, and row-level access before receptionist or patient-name access is added.
- **Payment/reversal policy:** define Insurance, refund, void, CreditNote accounting, financial audit requirements, receipt signature/tamper evidence, and receipt localization/printing before implementing.
- **Shift close/reconciliation:** define cashier sessions, timezone/date cutoffs, expected vs declared tender, variance handling, provider statement reconciliation, and permissions.
- **Offline mode (OD-04):** define authoritative offline payment/receipt/synchronization and conflict rules; current Neon-backed service is online-only.
- **Platform API/Identity contract:** approve root API envelope/status conventions, role claim, health/docs exposure, Gateway routing, and rate-limit policy before publishing outside an isolated environment.
- **Migration/deployment:** select the approved migration runner, owner DB/user/schema, validation/recovery process, and production deployment gates.

No replacement decision identifiers are invented here. Until these are resolved, proposed routes, payloads, and schema remain an implementation scaffold and unsupported operations must stay disabled.
