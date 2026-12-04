# Reporting Service open decisions

## Existing Module 7 decisions

- **Module 7 OD-12 — MINSANTE/DHIS2 morbidity template:** confirm column layout, disease grouping, and age/sex stratification with Clinic Director/District Health Service. Until then, the morbidity aggregate is not an official submission.
- **Module 7 OD-13 — doctor productivity visibility:** confirm whether comparisons are visible to Doctors or restricted to Admin. This implementation does not expose doctor-level productivity comparisons.

Module 6 independently uses OD-12 for Billing discount/payer/charge timing. Preserve the source-module label for each ID; an authoritative decision catalog must resolve the collision before referring to either as global OD-12.

## Integration and data decisions

- **OD-08 (platform):** select broker and approve schemas, producer ownership, retry/DLQ, ordering, security, and replay policies before connecting handlers.
- Approve per-event minimal payloads, timestamp/clinic-date semantics, data quality, diagnosis classification, source uniqueness, event correction/retraction, and retention.
- Define Appointment/Queue events and a safe active-queue state model.
- Define Billing events sufficient for gross billing, discounts, receivables, credit notes, and department attribution; establish parity criteria.
- Define Pharmacy inventory snapshot/low-stock/expiry events and valuation rules.
- Approve Audit Service interface, export audit semantics, retention, and delivery guarantees.
- Confirm Identity role names/claim/scopes, API Gateway path, health/docs policy, and rate limits.
- Approve official EN/FR translations, clinic letterhead/logo asset, PDF/XLSX report templates, MINSANTE format, and doctor-data access.
- Confirm performance/latency/freshness targets, event lag monitoring, and export timeout/async fallback.
- Confirm dedicated database, migration tooling, least privilege, backups, rebuild/forward recovery, and controlled rollout.

No new requirement/decision IDs are assigned here. Event payload mappings and physical read model remain proposals until approval.
