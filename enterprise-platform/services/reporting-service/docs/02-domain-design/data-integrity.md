# Data integrity

- Event inbox insertion and its fact projection share one PostgreSQL transaction. Update/delete triggers make the inbox, facts, and audit records append-only.
- Unique event/source keys plus payload digests provide idempotent replay detection and reject the same event ID with changed content.
- Reporting queries select only local fact tables; architectural isolation is enforced in code and documented as BR-RPT-01 / SRS-BRL-09.
- Aggregations are parameterized and date-bounded. No dynamic SQL identifiers are accepted from users.
- XAF values remain PostgreSQL `bigint` / decimal strings and are summed with PostgreSQL integer arithmetic; JavaScript floating point is not used for money.
- Reports and exports write local audit rows; export rows are inserted after successful render. Both audit tables are immutable at the DB trigger level.
- No patient ID or direct PII is stored in fact tables or returned in analytic output.

Not implemented: upstream event ordering/version handling, corrections/retractions, financial credit-note parity, repeatable event-store rebuild, active queue/inventory snapshots, external Audit Service delivery, and PostgreSQL integration/concurrency tests.
