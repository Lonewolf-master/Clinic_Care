# Testing and QA

Run the service test suite from `enterprise-platform` after workspace installation:

```powershell
npm --workspace services/reporting-service test
```

Automated tests cover report date/range bounds, role separation, event shape and idempotent handler behavior using a fake transaction client, CSV formula protection, CSV/PDF/XLSX rendering, and OpenAPI parsing. They do not prove PostgreSQL query isolation, DDL, triggers, or transaction semantics.

## Manual QA prerequisites

Use an isolated Reporting database, synthetic event fixtures, and Identity test tokens for Admin, Doctor, Laboratory/`Lab`, and Pharmacist roles. Review/apply the migration only after approval. No real producer subscription or Gateway is available.

1. With no events, verify the dashboard has `NO_EVENTS`, empty/zero aggregates, and null/unavailable metrics are distinguished.
2. Apply synthetic approved-shape fixture events through the internal subscriber in an isolated test harness. Replay the same event; verify no count changes. Reuse an ID with changed body; verify conflict.
3. Query clinical report for a 366-day inclusive window; inspect cohort groups and verify no direct patient identifier is present.
4. Attempt a 367-day or reversed window and verify 422.
5. Request revenue as Doctor and verify 403. As Admin, verify payment totals by tender and explicit unavailable billing coverage.
6. Request Lab/Pharmacy reports with corresponding/incorrect role; verify scope and missing inventory measures.
7. Export each implemented report format and locale; open the file, check formulas cannot be injected from values, and verify one append-only audit row per successful export.
8. Check readiness against a database before/after migration in an isolated environment.

PostgreSQL integration/migration, real JWT, event broker, source-service contract, MINSANTE acceptance, Billing reconciliation, output accessibility/layout, performance SLAs, and Docker image tests are not run. Mock tests do not prove DB trigger or transaction behavior.
