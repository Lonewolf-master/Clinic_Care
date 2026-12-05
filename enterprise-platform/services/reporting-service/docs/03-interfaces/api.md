# HTTP API

The canonical proposed contract is [`openapi/openapi.yaml`](../../openapi/openapi.yaml). With valid local configuration, development Swagger UI is public at `http://localhost:3007/docs` so callers can authorize interactively; the parsed contract is at `/docs/openapi.json`. Production docs are disabled by default and configuration rejects enabling them in production. Report operations require bearer JWT. No public health/docs policy was supplied.

Success responses use `{ "data": ..., "meta": { "correlationId": "...", "projection": { "status": "HAS_EVENTS|NO_EVENTS", "lastEventProcessedAt": "...", "eventCount": "..." } } }`. `HAS_EVENTS` reports the latest observed processing time, not an SLA/freshness guarantee. Export responds with the selected file media type, not a JSON body; the downloaded file includes clinic, report, date range, generator, UTC timestamp, and projection-status metadata. Errors use a safe error envelope and correlation ID. Report dates are inclusive ISO `YYYY-MM-DD`; the range is at most 366 calendar days.

| Method/path | Roles | Purpose |
|---|---|---|
| `GET /api/v1/reports/dashboard` | Admin, Doctor, Laboratory (`Lab`), Pharmacist | Role-scoped current clinic-day metrics |
| `GET /api/v1/reports/clinical/attendance` | Admin, Doctor | Completed visits and registration demographics; `encounterType` filters visits only; returning-patient count unavailable |
| `GET /api/v1/reports/clinical/morbidity` | Admin, Doctor | Aggregated ICD-10 frequency by cohort |
| `GET /api/v1/reports/financial/revenue` | Admin | Collected payment totals by tender; coverage gaps included |
| `GET /api/v1/reports/operations/lab-tat` | Admin, Laboratory (`Lab`) | Test volume/abnormal count/mean and median TAT |
| `GET /api/v1/reports/operations/pharmacy` | Admin, Pharmacist | Dispensed quantity ranking; inventory measures explicitly unavailable |
| `GET /api/v1/reports/operations/wait-times` | Admin | Daily average/p90 wait and average consultation duration; department split unavailable |
| `POST /api/v1/reports/export` | Admin; Doctor clinical-only | CSV, PDF, or XLSX in EN/FR for attendance, morbidity, finance, lab, pharmacy, and wait-time reports |
| `GET /health/live` | Public | Process liveness only |
| `GET /health/ready` | Any authenticated role | Database/schema readiness |

Signed action codes map to `REPORT_DASHBOARD`, `REPORT_CLINICAL_ATTENDANCE`, `REPORT_CLINICAL_MORBIDITY`, `REPORT_FINANCIAL_REVENUE`, `REPORT_LAB_TAT`, `REPORT_PHARMACY`, `REPORT_WAIT_TIMES`, and `REPORT_EXPORT`, respectively, in the order of the report operations listed above. If the optional signed `permissions` claim is present, it must include the action; `deniedPermissions` can veto it. Both checks precede role authorization; missing allow-lists preserve existing role behavior.
| `GET /docs`, `/docs/openapi.json` | Public in development only | API docs; disabled in production |

Financial reports omit and mark unavailable billed gross, discount, outstanding receivable, credit-note, and departmental attribution because the approved source contracts do not supply those dimensions. Pharmacy reports do not invent current stock valuation, low-stock, or expiry counts. Active queue length and departmental wait-time attribution are unavailable.

## Synthetic cURL examples

Use a token from the configured Identity service. Do not copy production tokens into logs or shell history.

```powershell
curl.exe -H "Authorization: Bearer $env:TOKEN" `
  "http://localhost:3007/api/v1/reports/clinical/morbidity?startDate=2026-12-01&endDate=2026-12-31&ageCohort=25-49"
```

```powershell
curl.exe -H "Authorization: Bearer $env:TOKEN" `
  "http://localhost:3007/api/v1/reports/financial/revenue?startDate=2026-12-01&endDate=2026-12-31"
```

```powershell
curl.exe -X POST -H "Authorization: Bearer $env:TOKEN" -H "Content-Type: application/json" `
  -d '{"reportType":"clinical_morbidity","startDate":"2026-12-01","endDate":"2026-12-31","format":"CSV","language":"EN"}' `
  -o morbidity.csv http://localhost:3007/api/v1/reports/export
```

The service returns empty/no-event projections until an approved event adapter is configured. This is not a real-time data feed or frontend implementation.
