# Domain events

## Consumed event proposal

`BillingService.consumeBillableEvent(event)` accepts an internal event object shaped as:

```json
{
  "eventId": "5966f6b3-314f-4fa9-8c6b-ec3af6274bd1",
  "type": "consultation.completed.v1",
  "occurredAt": "2026-12-04T10:00:00.000Z",
  "correlationId": "request-12345678",
  "data": {
    "patientId": "809f0c49-67c4-48b0-8d91-5f5ca45ef0aa",
    "encounterId": "7df7ceea-e702-4ea6-9d22-23e693c312d5",
    "sourceEntityId": "encounter-0001",
    "serviceCode": "CONSULT-GEN",
    "quantity": 1
  }
}
```

This payload is an implementation proposal, not an approved event schema. Supported internal types map to `clinical-service` / `CONSULTATION` and `laboratory-service` / `LABORATORY`. The implementation currently requires a non-null encounter ID; standalone walk-in events need an approved invoice-linking policy. Source entity uniqueness prevents repeat billing; a duplicate with changed patient, encounter, code, category, or quantity conflicts. `medication.dispensed.v1` is deliberately rejected pending approved pharmacy tariff mapping. No event HTTP endpoint, broker client, consumer subscription, retry policy, dead-letter queue, or event catalog entry exists.

## Produced event proposal

Payment and invoice settlement events are inserted into `billing_event_outbox` in the same transaction as the payment. `payment.recorded.v1` contains invoice/patient/payment/receipt identifiers, amount, method, and paid time; `invoice.settled.v1` contains invoice/patient IDs, net amount, and settlement time. Envelope fields include event ID/type, occurrence time, and correlation ID.

Rows remain `PENDING`; no dispatcher is implemented. Do not claim Reporting or Notification receives these events. Broker choice is unresolved under OD-08.
