# Notification Runbook

## Delivery backlog

1. Verify service health and source event backlog.
2. Check provider configuration only if `OD-05` is resolved.
3. Inspect redacted failure categories and queue age.
4. Do not replay without approved retry/replay policy.

## SMS unavailable

Keep dispatch disabled and preserve trigger state until provider configuration and approved content are available.
