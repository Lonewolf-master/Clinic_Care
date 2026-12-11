# Notification Events

Candidate trigger sources:

- Appointment service: appointment booked/rescheduled/cancelled/queue updates.
- Laboratory service: result release/validation.
- Maternity service: approved ANC reminder trigger.
- Reporting: scheduled report notification only if approved; email remains excluded.

Event names and payloads are not source-approved contracts. Consumers must be idempotent and correlate by source event ID.
