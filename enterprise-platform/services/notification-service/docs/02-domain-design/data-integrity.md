# Notification Data Integrity

- Notification delivery records must be idempotent for repeated source events.
- Provider callback updates must not create duplicate delivery records.
- Template/locale selection must be traceable.
- Audit fields must avoid raw PHI and provider secrets.
- Operationally necessary messages must not be overwritten by unresolved opt-out policy.
