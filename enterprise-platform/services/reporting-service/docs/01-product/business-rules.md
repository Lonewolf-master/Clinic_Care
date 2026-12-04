# Business rules

- **BR-RPT-01 / SRS-BRL-09:** every analytic query reads the Reporting database only. No cross-service SQL or synchronous OLTP fan-out is allowed.
- **BR-RPT-02:** parity with committed Billing payments/credit notes is required by source, but this implementation only projects `payment.recorded` amounts. It does not claim parity or model credit notes.
- **BR-RPT-03:** aggregate projections omit patient name, phone, address, national ID, and patient ID. Cohort/diagnosis reports never return source encounter IDs.
- **BR-RPT-04:** financial report is Admin-only; Doctor is limited to clinical reports; Laboratory (`Lab` alias) and Pharmacist roles are limited to their respective operational reports. Both route middleware and application service enforce role scope.
- **BR-RPT-05 / SRS FR-RPT-07:** each successful export writes an immutable local record with user, report type, non-PII filters, format, language, UTC time, and correlation ID. External Audit Service delivery is not implemented.
- **BR-RPT-06 / Module 7 OD-12:** MINSANTE/DHIS2 column layout and disease-group rules remain open; no official submission template is claimed.
- Report date filters are inclusive and capped at 366 calendar days. API dates are ISO `YYYY-MM-DD`; event occurrence timestamps remain UTC and report dates use configured clinic timezone.
- Replayed event IDs with identical payload hash are no-ops; the same ID with different content conflicts.
- Empty projections report `NO_EVENTS` freshness rather than asserting that no clinic activity occurred.
- Missing source dimensions remain unavailable: no synthetic zero is used for active queue count, inventory valuation, low-stock/expiry, billed amount, discounts, receivables, or departmental revenue.
