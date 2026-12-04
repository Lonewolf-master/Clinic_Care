# Assumptions

- Cameroon phone numbers may be entered with `+237`, `00237`, or `237`; stored values are canonical nine-digit numbers.
- `villageNeighbourhood` has a 200-character maximum because its approved limit is not set. Apostrophes in names are rejected because the source rule permits letters, spaces, and hyphens only.
- An update request may contain any non-empty subset of permitted fields. Optional fields may be cleared with `null`; mandatory values cannot be blanked.
- Duplicate detection is advisory. Concurrent requests may both pass the check; a database uniqueness constraint is not imposed on phone numbers because relatives can share a phone.
- Patient IDs remain unique under concurrent registrations because they are UUIDs and the clinic counter is advanced atomically in PostgreSQL.
- `patient.updated` is used for deactivation with `changedFields: ["status"]`; no dedicated deactivation event is specified.
- The patient refresh-token lifetime is seven days. Portal passwords use 8–72 UTF-8 bytes with at least one letter and one digit.
- After successful phone verification the client signs in separately. Password reset clears lock state, failure count, and all refresh tokens.
- Page CSRF protection checks an allowed `Origin`, or `Sec-Fetch-Site: same-origin` when there is no Origin; requests without either signal are rejected. API routes do not read cookies.
- Audit records are local until the central Identity audit service is available. The access-audit model isolates the future redirect.
- Offline registration creates a patient and provisional-ID mapping in one transaction per item. Foreign-service provisional-ID rewrites remain the Sync Service's responsibility.
- The server accepts offline sync batches only; no offline tablet pages, local queue, or browser storage are included.
- A small async-handler adapter is present because Express 4 does not route rejected promises to its error middleware automatically.
- The notification adapter deliberately has no real SMS integration; only development mode prints a code, with the final three phone digits masked.
- In-memory adapters use synthetic test fixtures. Integration and performance suites need an operator-provided PostgreSQL environment.

