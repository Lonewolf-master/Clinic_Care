# Notification Configuration

`OD-05`-dependent provider configuration must remain disabled until provider and contract approval. Other open settings include retry count/backoff/expiry, retention, template management mode, locale fallback, and replay permissions.

## SMS Delivery

Notification Service currently accepts supported events and records notification entries, but it has no sender/dispatch worker. SMS provider configuration is therefore not exposed through Compose or GitHub Actions. WhatsSMS SMS/WhatsApp delivery is configured in Identity Service for its implemented invitation and password-reset flows; it is not a Notification event dispatcher. Select and approve a future Notification delivery contract before adding provider credentials here.

Appointment events are accepted only for the explicitly supported notification-trigger event names. Accepted records have `deliveryStatus: DISABLED` and `deliveryReason: PROVIDER_NOT_CONFIGURED`; no SMS or email is sent.
