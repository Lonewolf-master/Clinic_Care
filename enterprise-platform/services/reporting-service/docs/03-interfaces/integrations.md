# Integrations

| System | Intended use | Status |
|---|---|---|
| Identity Service | JWKS signature, issuer, audience, subject, and role claim | `JWT_AUDIENCE` must match IdentityService `ACCESS_TOKEN_AUDIENCE` (`cliniccare-staff-apis` by default); role claim remains environment-configured |
| API Gateway | Client routing and edge authentication/rate control | Not wired |
| Reporting PostgreSQL/Neon | Dedicated owned read model and export audit | `pg` pool uses SSL-required URL and certificate validation; schema is proposed/unapplied |
| Patient Service | Registration events | Internal projection handler only; event shape unapproved |
| Clinical Service | Consultation/diagnosis/cohort facts | Internal handler only; ICD/demographic payload shape unapproved |
| Laboratory Service | Test volume and specimen-to-validation TAT | Internal handler only; timestamps/event semantics unapproved |
| Pharmacy Service | Dispensed medicine volume and inventory alerts | Quantity projection only; no snapshot/alert event integration or valuation |
| Billing Service | Payment collections and settlement facts | Payment event handler only; no broker or Billing parity test; no OLTP access |
| Appointment/Queue | Active queue, attendance, wait metrics | No adapter or accepted event shapes; active queue is unavailable |
| Audit Service | Central immutable export audit | Local immutable `report_export_logs` is written; Audit Service contract/call is absent |
| MINSANTE/DHIS2 | Monthly morbidity submission | Template and grouping policy unresolved under Module 7 OD-12 |

No synchronous source-service calls or cross-database queries are made. All reporting reads use the Reporting-owned database.
