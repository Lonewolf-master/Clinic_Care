# Open Decisions — Notification Service

- `[OPEN DECISION]` `OD-05` / `SRS-CON-08`: SMS gateway provider, contract, credentials, sender ID, callback and sandbox.
- `[DECISION - USER CLARIFICATION]` SMS may include appointment logistics, patient and doctor names, and clinic context. Exact templated wording and locale-specific formatting remain approval items.
- `[OPEN DECISION]` `OD-NOT-02`: ANC reminder trigger/timing. FRS 24-hour pre-appointment reminder conflicts with missed-visit reminder traceability.
- `[OPEN DECISION]` `OD-NOT-03`: scope of legacy appointment and queue SMS alongside SRS `FR-NOT-01`.
- `[OPEN DECISION]` `OD-NOT-04`: laboratory result recipient matrix and patient recipient scope.
- `[OPEN DECISION]` `OD-NOT-05`: locale storage, selection, update and fallback.
- `[DECISION - USER CLARIFICATION]` Email delivery is included in scope. Provider, templates, recipient consent and operational policy remain open.
- `[OPEN DECISION]` `OD-NOT-07`: retry count, backoff, expiry, dead-letter and replay permissions.
- `[OPEN DECISION]` `OD-NOT-08`: notification/delivery retention and audit fields.
- `[OPEN DECISION]` `OD-NOT-09`: template management by code/configuration or Admin.
- `[OPEN DECISION]` `OD-NOT-10`: notification preferences/opt-out and operationally necessary exceptions.
