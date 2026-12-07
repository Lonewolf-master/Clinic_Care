# Notification Data Model

Candidate entities:

- `Notification`: recipient, channel, template, locale, source event, status, timestamps.
- `DeliveryAttempt`: provider/adapter, attempt, outcome, redacted response, timestamp.
- `Template`: template key, locale, approved version, content reference.
- `RecipientPreference`: locale/contact/preference fields if approved.

PHI minimization and exact fields remain subject to `OD-NOT-01`, `OD-NOT-05`, `OD-NOT-08`, and `OD-NOT-10`.
