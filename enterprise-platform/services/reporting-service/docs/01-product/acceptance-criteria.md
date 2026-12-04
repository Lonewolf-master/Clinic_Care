# Acceptance criteria

| Source case | Scenario | Expected result | Status |
|---|---|---|---|
| TC-RPT-001 | Ingest clinical, lab, pharmacy, and payment events | Dashboard updates within 60 seconds and loads within 3 seconds | Not end-to-end testable; no event transport or production-like data |
| TC-RPT-002 | Query ICD-10 report across cohorts | Correct cohort counts with no patient PII | Aggregation query implemented; depends on proposed event shape |
| TC-RPT-003 | Reconcile revenue with Billing | Exact parity by tender and department | Not supported/verified; collection-only event projection |
| TC-RPT-004 | Export in three formats/languages | Valid file, approved clinic header, correct filters, audit entry | Basic CSV/PDF/XLSX and EN/FR headings implemented; official branding/template unapproved |
| TC-RPT-005 | Nurse/Doctor requests financial report | HTTP 403, no financial fields returned | Doctor denied in route and service; no Nurse role scope exists |

Additional implementation checks cover 366-day date boundaries, invalid format, event idempotency, role separation, synthetic export contents, OpenAPI parsing, and immutable report-generation/export audit schema. PostgreSQL integration, real JWT, source event, data reconciliation, file-reader, and template acceptance remain unverified.
