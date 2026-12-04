# User stories

These source-aligned stories are descriptive only; they do not create new requirement IDs or approved permissions.

- **Admin dashboard:** as an Admin, I can review current-day operational facts and payment collections with a freshness indicator.
- **Clinical lead:** as a Doctor, I can review aggregated ICD-10 morbidity by cohort and date without seeing patient identity or financial data.
- **Department leads:** as Laboratory (or `Lab`) or Pharmacist, I can review only the corresponding department's available throughput/dispensing summary.
- **Admin financial view:** as an Admin, I can review collected XAF by tender method and see explicit coverage gaps for billing, discount, balances, and department attribution.
- **Admin wait-time report:** as an Admin, I can review daily average and p90 wait and average consultation duration where supplied event facts allow it.
- **Authorized exporter:** as Admin, or Doctor for clinical-only reports, I can export a bounded tabular report in CSV/PDF/XLSX with language selection and an audit record.
- **Event producer integration:** a future approved adapter can replay versioned events safely into the read model; current handlers are internal only.

MINSANTE submissions, individual doctor comparisons, inventory valuation, reporting of current queue state, and final Audit Service integration are not delivered.
