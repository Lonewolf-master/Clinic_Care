# Integrations

| Integration | Port/adapter | Current implementation and boundary |
|---|---|---|
| PostgreSQL / Neon | Database adapter in `src/config/database.js` | Local default is `pg`; optional Neon driver is selected with `DB_DRIVER=neon`. Schema migrations target PostgreSQL. |
| Identity/staff authentication | Staff JWT verifier | Production validates IdentityService RS256 access tokens against pinned public-key material and requires the configured issuer, subject, role, and `STAFF_API_AUDIENCE`. This must match IdentityService's `ACCESS_TOKEN_AUDIENCE` (`cliniccare-staff-apis` by default). Local staff tokens use a separate HS256 secret and audience. |
| Patient authentication | Patient JWT and portal account service | Separate secret/audience from staff tokens; patient claims require PATIENT role and access scope. |
| Clinical history | `HistoryProvider` port | No downstream history consumer is configured. The adapter returns an explicit unavailable result (`null`), which is surfaced in `unavailableCategories`; provider errors are not converted into empty history. Role-based categories: clinical roles receive encounter/lab/prescription/payment; cashier receives payment only. |
| SMS/OTP | `NotificationSender` port | Delivery is explicitly disabled in all environments until an approved provider/content contract is configured. Registration, OTP request, and OTP verification return 503 without creating a deliverable code; no OTP is logged. |
| Cross-service events | HTTP `EventPublisher` and transactional outbox | HTTP is the interim transport; the route map is empty because no PatientService consumer contract is approved. Events become `UNROUTED`, not successful publications. Configured routes require `INTERNAL_SERVICE_TOKEN` and receive metadata only. Async broker selection remains open. |
| Patient photo storage | `PhotoStorage` port | Memory adapter for tests; disk adapter used in server composition. Cloud/shared storage is not configured by default. |
| Central audit service | Access audit adapter/model boundary | Access audit is stored locally. Forwarding to a central Identity audit service is not implemented. |
| Sync Service | Offline registration endpoint | Returns accepted/rejected/conflict mappings. Rewriting provisional IDs in other services is owned by Sync Service. |

Before deploying, replace or explicitly approve stub adapters, define operational ownership, credentials, timeouts, retry policy, and data-handling agreements for each external integration.
