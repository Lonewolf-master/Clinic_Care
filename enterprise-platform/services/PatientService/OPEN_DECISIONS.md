# Open decisions and external approvals

| Marker | Question / current safe behavior |
|---|---|
| `OD-01` | Confirm the provisional `CC-YYYY-NNNNNN-C` clinic ID format and printed-card requirements. |
| `OPEN(CLOUD)` | Decide between Neon and self-hosted PostgreSQL for production. The `DB_DRIVER` adapter supports both. |
| `OPEN(DB-ROLES)` | Provision least-privilege database roles outside these migrations. |
| `OPEN(DEC-PAT-03)` | Confirm the configured maximum patient age; the implementation defaults to 150 years. |
| `OPEN(DEC-PAT-06)` | Define duplicate merge/link semantics; both actions return not implemented. |
| `OPEN(DEC-PAT-07)` | Confirm lifecycle policy for the `DECEASED` status and patient reactivation. Admin deactivation access was approved 2026-12-12; reactivation remains absent. |
| `OPEN(DEC-PAT-08)` | Confirm partial history behavior when a downstream category is unavailable. |
| `OPEN(DEC-PAT-09)` | Define whether doctors should be restricted to their own queue. That restriction is not implemented. |
| `OPEN(DEC-PAT-10)` | Confirm village/neighbourhood length, apostrophes in names, and whether date of birth / sex can be amended. |
| `OPEN(DEC-PAT-12)` | Confirm Sync Service ownership for rewriting provisional IDs in other services. |
| `OPEN(DEC-PAT-15)` | Resolve disputed CASHIER, LABORATORY, and PHARMACY access. Current policy is least privilege. |
| `OPEN(PORTAL-PHONE-CHANGE)` | Confirm whether changing the portal phone should trigger verification before the profile phone is usable. |
| `OPEN(PORTAL-SHARED-PHONE)` | Account phone numbers remain unique; relatives sharing a phone cannot each create an account. |
| `OPEN(OD-08)` | Choose an asynchronous broker and approve PatientService event consumers. Interim behavior uses the HTTP outbox adapter; events without approved consumers are marked `UNROUTED`. |
| `OPEN(PORTAL-API)` | Confirm the proposed password-reset and refresh API routes absent from TechStack v2. |
| `OPEN(STAFF-TOKEN-SHAPE)` | Resolved with Identity Service: production staff tokens are RS256 and include issuer, UUID subject, role, and the `cliniccare-staff-apis` audience; PatientService validates those claims using pinned public-key material. |
| `OPEN(OD-PRINTER)` | Confirm barcode printer output requirements; the service returns CODE_128 data only. |
| `OPEN(VIEWS-IN-SERVICE)` | This implementation keeps EJS Views inside PatientService as requested, deviating from the separated React apps described by the broader TechStack material. |
| `OPEN(OFFLINE-PAGES)` | Offline pages and client-side storage are explicitly not part of this server-only service. |

