# Workflows

## Event projection proposal

1. A future adapter calls the broker-neutral event subscriber with a versioned event envelope.
2. Validator checks envelope and type-specific dimensions, bounds, and formats.
3. In a short transaction, repository inserts event ID/type/hash into its own inbox. Matching replays return without incrementing; changed-content reuse conflicts.
4. Repository stores a de-identified fact in the appropriate Reporting table and commits the inbox row with it.
5. Read APIs aggregate only these local facts and provide `dataAsOf`/`NO_EVENTS` metadata.

No transport currently invokes this workflow. The per-event shape is proposed; producer owners must approve it.

## Dashboard/report

1. JWT principal and role are verified; route and application service both authorize the report.
2. Date/filter validators enforce ISO dates, supported dimensions, and the 366-day maximum.
3. Repository runs bounded aggregates against local read-model tables only.
4. Response includes aggregated data, freshness, and explicit unavailable-coverage flags. Non-financial roles never query/receive financial collections.

## Export

1. Admin selects any implemented report; Doctor can select clinical morbidity only.
2. Service reuses role/date/report validators and builds a bounded tabular dataset.
3. Renderer produces CSV, PDF, or XLSX in EN/FR.
4. After rendering, the repository records an append-only export audit row in the same Reporting database; response streams the file buffer with a safe attachment name. Successful JSON report queries also record an immutable generation-audit row.

The official clinic letterhead and MINSANTE layout remain unapproved.
