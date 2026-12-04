# Service overview

## Purpose

Billing Service is the proposed owner of service tariffs, encounter invoices, invoice lines, payments, receipt numbering, and billing audit records. It applies XAF-denominated charges and cashier payments without reading another service's database.

## Actors

| Actor | Implemented access |
|---|---|
| Cashier | Read invoices and active tariffs, append tariff lines to unpaid invoices, record cash or Mobile Money payment |
| Admin | Cashier read capabilities plus tariff create/update/deactivate |
| Receptionist | No access pending a patient-lookup and patient-scope contract |
| Upstream services | No broker or HTTP event integration; an internal event consumer accepts only proposed consultation/lab payloads |
| Reporting/Notification | No event delivery; payment events are persisted to an outbox only |

## Delivery status

Partial implementation proposal. See [docs.md](../../docs.md) for limitations. No frontend is included. The API contract is reachable through optional, JWT-protected Swagger UI when the service is configured and running.

## Explicitly out of scope for this increment

Discounts, insurance settlement, credit notes/void workflow, cashier shift close/reconciliation, patient search, offline receipts, signed receipt artifacts, tariff seed data, pharmacy billing, broker transport, outbox publishing, and report consumption.
