# Requirements traceability

The consolidated Module 7 specification is the only available source; the cited FRS/SRS originals are not present. Identically numbered FRS and SRS requirements are kept distinct by their source label.

| Source requirement | Implemented capability | Status |
|---|---|---|
| FRS FR-RPT-01; SRS FR-RPT-02 | Role-specific dashboard counts/trends, including top 10 ICD-10 diagnoses for Admin/Doctor and daily collected payments for Admin | Partial: no active queue projection; 60-second/3-second targets unverified |
| FRS FR-RPT-02 | `/api/v1/reports/clinical/attendance` | Partial: completed-visit and registration demographic counts; returning-patient deduplication is unavailable without an approved deduplication key |
| FRS FR-RPT-03; SRS FR-RPT-03 | Aggregated ICD-10 code/age/sex morbidity report | Partial: depends on proposed clinical event shape; no patient identifiers returned |
| FRS FR-RPT-04; SRS FR-RPT-04 | Collections totals by payment method | Partial: no gross billed/discount/receivable/department breakdown or Billing parity proof |
| FRS FR-RPT-05 | — | Not implemented: line-item department revenue events are unavailable |
| FRS FR-RPT-06; SRS FR-RPT-05 | Lab test volume, abnormal count/rate, mean/median TAT | Partial: requires specimen-received and validation times in an unapproved payload |
| FRS FR-RPT-07; SRS FR-RPT-05 | Dispensed medication quantity ranking | Partial: no stock valuation, low-stock, or near-expiry read model |
| FRS FR-RPT-08 | Admin-only `/api/v1/reports/operations/wait-times` with daily average/p90 wait and average consultation duration | Partial: requires unapproved event timing fields; no department split or active queue |
| FRS FR-RPT-09; SRS FR-RPT-06 | CSV, PDF, XLSX tabular export with EN/FR headings | Partial: final approved letterhead/template and all report-source coverage unresolved |
| FRS FR-RPT-10; SRS FR-RPT-07 | Service-side role checks, de-identified projections, immutable local report-generation/export audits | Partial: no Gateway or Audit Service integration |
| BR-RPT-01 / SRS-BRL-09 | Queries read only Reporting-owned tables | Implemented architectural boundary |
| BR-RPT-02 | — | Not met until Billing source contracts and reconciliation tests are approved |
| BR-RPT-03 | No direct patient identifiers in fact tables or aggregate report output | Implemented for current projections |
| BR-RPT-04 | Role-specific route and service checks | Implemented; Identity role claim itself needs approval |
| BR-RPT-05 | Export metadata stored in append-only local audit table | Implemented locally; external Audit Service hand-off absent |
| BR-RPT-06 / Module 7 OD-12 | — | Open: final MINSANTE/DHIS2 layout |

SRS FR-RPT-01 event-driven projections have only internal handlers; without broker transport/source schemas this is not an end-to-end subscription.
