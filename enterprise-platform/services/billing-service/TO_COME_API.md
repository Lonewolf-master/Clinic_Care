# Billing APIs Not Yet Available

This list distinguishes currently implemented Billing Service operations from
features that have no approved or usable HTTP API. It does not define future
routes or approve unresolved business policy. The implemented operations are
listed in [README.md](./README.md) and [openapi/openapi.yaml](./openapi/openapi.yaml).

## Unavailable capabilities

| Capability | Current status | Blocker before an API can be designed |
| --- | --- | --- |
| Invoice creation | No public invoice-create endpoint. Existing invoices must come from an approved integration or isolated fixture. | Approve the authoritative invoice-creation workflow, actor, source records, and event/API contract. |
| Patient lookup or patient names | Billing stores opaque patient IDs; it does not search Patient Service or return patient names/contact details. The service accepts a patient UUID as an invoice-list query parameter, but the frontend omits that filter to keep UUIDs out of URLs. | Approve Patient Service integration, minimum data disclosure, patient-scope authorization, and a non-URL filtering contract if frontend UUID filtering is required. |
| Insurance/Corporate settlement | `INSURANCE_CORPORATE` is reserved in the payment-method enum but the service rejects settlement. | Resolve OD-12 payer eligibility, co-payment, claims, settlement, and reconciliation policy. |
| Discounts | No discount mutation endpoint or discount authority workflow is implemented. | Approve discount limits, authority, approval/audit requirements, and accounting rules. |
| Refunds, voids, and credit notes | No correction or reversal endpoints exist; payment records are immutable through the current API. | Approve reversal policy, accounting treatment, audit requirements, and authorization. |
| Cashier shifts and reconciliation | No cashier-session, close-shift, variance, or provider-statement endpoints exist. | Define cashier sessions, local time cutoffs, tender reconciliation, variance handling, and permissions. |
| Payment-provider processing and status | Cash and Mobile Money payments can be recorded; no MTN/Orange provider is contacted and no provider-status or callback API exists. | Confirm providers, credentials/configuration, transaction lifecycle, callback verification, retry rules, and reconciliation policy. |
| Billable-event ingress and outbox delivery | The internal event consumer is not exposed over HTTP or connected to a broker; persisted outbox rows are not dispatched. | Approve OD-08 broker, event schemas/envelopes, ownership, ordering, retries, dead-letter handling, and an outbox dispatcher. |
| Pharmacy billing | Medication-dispatch billing is rejected by the internal consumer. There is no approved SKU-to-tariff mapping endpoint or workflow. | Approve pharmacy payloads, tariff mapping, pricing ownership, and event behavior. |
| Offline payments and receipts | The service is online-only; there is no offline payment, synchronization, or conflict-resolution API. | Approve offline scope, authoritative payment behavior, receipt numbering, and synchronization/conflict policy. |
| Signed or PDF receipts | The payment response contains escaped printable HTML only; no signed/tamper-evident artifact or PDF endpoint is provided. | Approve receipt format, signature/tamper-evidence requirements, localization, and printer/PDF requirements. |
| Financial report delivery | Billing has no reporting/export API. Payment outbox rows are not consumed by Reporting Service. | Approve reporting read models, data contract, access scope, and delivery/integration mechanism. |

## Implemented operations — not future API work

The following service operations are already implemented and must not be
duplicated as proposed endpoints in this file:

- List active tariffs; Admin may request inactive tariffs.
- Create, update, and deactivate tariffs with required idempotency/audit data.
- List and retrieve invoices.
- Append an active tariff item to an unpaid invoice.
- Record supported cash or Mobile Money payments and return receipt details.

The API Gateway route is present in the checked-in configuration, but runtime
availability and the unified Gateway OpenAPI document must still be verified
in the target environment.
