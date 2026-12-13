# Open decisions

This page consolidates unresolved items from `../OPEN_DECISIONS.md` and `../ASSUMPTIONS.md`. Current behavior is described to make existing constraints explicit; it does not imply product or operational approval.

| ID | Decision needed | Current behavior / owner |
|---|---|---|
| OD-01 | Approve the `CC-YYYY-NNNNNN-C` format and printed-card requirements. | Format is implemented with a Luhn check digit; Product Owner to confirm. |
| OPEN(CLOUD) | Select Neon or self-hosted PostgreSQL for production. | `DB_DRIVER` supports `pg` and optional Neon adapter; deployment choice external. |
| OPEN(DB-ROLES) | Provision least-privilege database roles. | Not provisioned by migrations; database operator responsibility. |
| OPEN(DEC-PAT-03) | Confirm maximum patient age. | Defaults to 150 years through `DOB_MAX_AGE_YEARS`. |
| OPEN(DEC-PAT-06) | Define duplicate merge/link semantics. | Both decisions return not implemented. |
| OPEN(DEC-PAT-07) | Confirm lifecycle policy for the `DECEASED` status and patient reactivation. | Admin deactivation access was approved 2026-12-12; reactivation remains absent. |
| OPEN(DEC-PAT-08) | Define behavior when only some history categories are available. | **Approved interim behavior:** categories with an explicit unavailable result are listed in `unavailableCategories`; unexpected provider errors remain errors. No history consumer is configured yet. |
| OPEN(DEC-PAT-09) | Decide whether doctors are restricted to their own queue. | No queue-specific restriction is implemented. |
| OPEN(DEC-PAT-10) | Confirm village/neighbourhood limit, apostrophes in names, and DOB/sex amendment policy. | Limit 200; apostrophes rejected; DOB and sex are not editable. |
| OPEN(DEC-PAT-12) | Assign ownership for rewriting provisional IDs in other services. | Sync Service responsibility; PatientService does not rewrite other services. |
| OPEN(DEC-PAT-15) | Resolve CASHIER/LABORATORY/PHARMACY access policy. | Current least-privilege role policy applies; CASHIER gets payment history only. |
| OPEN(PORTAL-PHONE-CHANGE) | Decide when changed portal phone becomes usable. | Requires current password and resets account verification; OTP must be completed for login. |
| OPEN(PORTAL-SHARED-PHONE) | Decide whether relatives may share portal phone numbers. | Account phone is unique; shared phone cannot be used for multiple portal accounts. |
| OPEN(OD-08) | Choose asynchronous broker and approve PatientService event consumers. | **Approved interim behavior:** use an HTTP outbox adapter; no PatientService consumer route is approved, so events are `UNROUTED`. Broker and consumer mappings remain deferred. **Proposed consumer (2026-12-13, not approved, needs the PatientService owners):** clinical-service, for a local patient copy (clinical-service OD-CLN-009). It would need the event envelope to carry the patient id and changed fields (no names or other demographics), and a new service-only read of a patient's name and status. No PatientService change has been made. |
| OPEN(OD-05) | Approve SMS/OTP provider, content, and delivery policy. | **Approved interim behavior:** delivery is disabled; portal verification/recovery endpoints report 503 rather than issue undeliverable codes. |
| OPEN(PORTAL-API) | Confirm password-reset and refresh API routes absent from TechStack v2. | Routes are implemented in PatientService; contract requires approval/alignment. |
| OPEN(STAFF-TOKEN-SHAPE) | Confirm Identity Service staff JWT claims. | Resolved with Identity Service: production staff tokens are RS256, carry the `cliniccare-staff-apis` audience, and include issuer, UUID subject, and role; PatientService validates each claim. |
| OPEN(OD-PRINTER) | Confirm barcode printer output. | API returns CODE_128 data only; no rendering/printing. |
| OPEN(VIEWS-IN-SERVICE) | Approve EJS views being part of PatientService rather than separate React apps. | Current implementation keeps staff and portal pages in this service. |
| OPEN(OFFLINE-PAGES) | Decide whether offline pages/local browser storage are required. | Explicitly out of scope; only server-side batch sync is implemented. |

Resolve decisions with the relevant Product Owner, security, operations, and integration owners, then update implementation, tests, and this document together.
