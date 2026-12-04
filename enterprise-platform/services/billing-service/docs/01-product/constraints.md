# Constraints and assumptions

- **Source gap:** the referenced approved FRS/SRS originals are not in the repository; the supplied consolidated Module 6 specification is the only feature source.
- **Platform contract gap:** root `docs/api-standards.md`, service catalog, event catalog, documentation standard, repository contribution guidance, and the root instruction file referenced by backend guidance are absent. This proposal uses local response and naming conventions without asserting platform approval.
- **Database:** the schema is an unexecuted PostgreSQL proposal. Each service must use its own least-privilege Neon database and SSL-required URL.
- **Identity:** JWT issuer, audience, JWKS URL, and role claim are configured externally. Role names (`Cashier`, `Admin`) and `sub` UUID interpretation require Identity contract confirmation.
- **Events:** OD-08 broker and upstream payload/contract are unresolved. Internal consultation/lab event fields include patient, encounter, source entity, tariff code, and quantity as an implementation proposal.
- **Commercial policy:** OD-12 discount ceiling, payer list, and charge timing unresolved. No insurer accounting or discount calculations are enabled.
- **Operations:** no approved migration runner, deployment pipeline, gateway routing, rate limit, public health policy, audit retention rule, or recovery objective is available.
- **Offline:** Neon is cloud-hosted; this service does not support authoritative offline payments or provisional receipts.
- **Tariffs:** no clinic-approved price list was supplied. No default fees are inserted.
- **Runtime:** Node 18+ ESM/Express; these are implementation choices under the agreed Node requirement, not product-level decisions.
