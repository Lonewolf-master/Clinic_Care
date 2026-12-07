# Notification Architecture

Proposed components:

- Trigger/consumer adapters for approved source events.
- Template resolver.
- Channel adapters (in-app and SMS; email disabled).
- Delivery/outbox persistence.
- Retry and replay coordinator.
- Admin visibility adapter behind approved permissions.

The event bus and notification-specific retry contract require approval.
