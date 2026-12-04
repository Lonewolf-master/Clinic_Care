# Constraints

- Module 7 is the only feature source in this checkout; its cited FRS/SRS originals are absent.
- Root service catalog, event catalog, API standards, documentation standard, development workflow, contribution guide, and root `Agent.md` are missing. The platform `AGENTS.md` is present and governs implementation.
- Event broker selection is unresolved under OD-08; producer payloads, ordering, retry, dead-letter, and audit-service contracts are unspecified.
- Module 7 OD-12 specifies MINSANTE/DHIS2 format; Module 6 also uses OD-12 for unrelated Billing policy. Module 7 OD-13 (doctor-productivity visibility) needs clarification; the service denies doctor financial/productivity comparisons.
- The source does not define exact producer payloads for patient, clinical, laboratory, pharmacy, inventory, and billing events. Internal mappings are proposals.
- The module describes Dashboard/UI experiences, but this is a backend service only; no web frontend is in scope.
- Data freshness, 3-second query latency, 60-second projection latency, export timeouts, availability, and retention cannot be claimed without operational decisions and measurements.
- Neon is cloud-hosted; there is no offline event ingestion or offline reporting guarantee.
- No real clinic logo, MINSANTE template, approved translations, or operational dataset has been supplied.
