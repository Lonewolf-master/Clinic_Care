# HTTP API

The canonical proposed contract is [`openapi/openapi.yaml`](../../openapi/openapi.yaml). With valid local configuration and `API_DOCS_ENABLED=true`, try the API at `http://localhost:3006/docs` and retrieve the parsed contract at `/docs/openapi.json`. The Identity role-claim configuration is required for all routes, including health and docs; no public health/docs policy was supplied.

All success responses use `{ "data": ..., "meta": { "correlationId": "..." } }`. Lists add `meta.page`; idempotent mutations add `meta.idempotentReplay`. Errors use `{ "error": { "code": "...", "message": "...", "details": {} }, "correlationId": "..." }`. XAF values are whole decimal strings. `X-Correlation-ID` is echoed or generated. Mutations require `Idempotency-Key` (8–128 permitted characters).

## Operations and permissions

| Method and path | Roles | Effect |
|---|---|---|
| `GET /api/v1/billing/tariffs` | Cashier, Admin | Active catalogue page by default; only Admin may request `isActive=false` |
| `POST /api/v1/billing/tariffs` | Admin | Create a unique bilingual tariff; idempotent |
| `PATCH /api/v1/billing/tariffs/{serviceCode}` | Admin | Update names/price or deactivate; requires `reason`; idempotent |
| `GET /api/v1/billing/invoices` | Cashier, Admin | Bounded clinic invoice list; optional patient ID/status filter |
| `GET /api/v1/billing/invoices/{id}` | Cashier, Admin | Read invoice, captured lines, and payments |
| `POST /api/v1/billing/invoices/{id}/items` | Cashier, Admin | Append active tariff to an unpaid invoice; no client-supplied price |
| `POST /api/v1/billing/invoices/{id}/payments` | Cashier | Record cash or Mobile Money payment and return receipt |
| `GET /health/live`, `/health/ready`, `/docs`, `/docs/openapi.json` | Any authenticated role | Health probes and optional developer documentation |

Action veto codes map to these operations: `BILLING_VIEW_TARIFFS` (`listBillingTariffs`), `BILLING_CREATE_TARIFF` (`createBillingTariff`), `BILLING_UPDATE_TARIFF` (`updateBillingTariff`), `BILLING_LIST_INVOICES` (`listBillingInvoices`), `BILLING_GET_INVOICE` (`getBillingInvoice`), `BILLING_ADD_INVOICE_ITEM` (`appendManualInvoiceItem`), and `BILLING_RECORD_PAYMENT` (`recordInvoicePayment`). A present signed `permissions` claim must include the action; `deniedPermissions` can veto it. Both checks precede the listed role check; missing allow-lists preserve existing role behavior.

Receptionist, Insurance/Corporate, discount, credit-note, reconciliation, patient search, invoice-create, and event-ingress operations are not available.

## Example workflow

The following values are synthetic. Replace `$TOKEN` with a JWT issued by the configured Identity environment and `$INVOICE_ID` with an invoice from an approved integration fixture. There are no tariff seeds or public invoice creation route.

```powershell
$headers = @{
  Authorization = "Bearer $env:TOKEN"
  "Idempotency-Key" = "tariff-create-0001"
  "Content-Type" = "application/json"
}
Invoke-RestMethod -Method Post `
  -Uri http://localhost:3006/api/v1/billing/tariffs `
  -Headers $headers `
  -Body '{"serviceCode":"CONSULT-GEN","category":"CONSULTATION","nameEn":"General consultation","nameFr":"Consultation generale","unitPriceXaf":"7500"}'
```

```powershell
$headers = @{
  Authorization = "Bearer $env:TOKEN"
  "Idempotency-Key" = "payment-attempt-0001"
  "Content-Type" = "application/json"
}
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3006/api/v1/billing/invoices/$env:INVOICE_ID/payments" `
  -Headers $headers `
  -Body '{"amountXaf":"2500","paymentMethod":"MTN_MOMO","externalRef":"SYNTHETIC-MOMO-001"}'
```

For safe retries, repeat the same key and semantic request. A changed request using that key returns 409. A payment must be positive and no greater than the current balance; Mobile Money requires `externalRef`. Insurance/Corporate requests return 409 pending OD-12. Overpayment returns 422.

## Contract limitations

Paths and detailed payloads are proposed because the root API standards are absent. This service is not wired to the API Gateway. Receipt content is escaped HTML, not a signed receipt or PDF. All routes have bearer security inherited from OpenAPI; callers still need the exact Identity role claim. A service that starts without migrations is not ready.
