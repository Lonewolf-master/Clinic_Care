# Synchronisation Runbook

## Queue or replay failure

1. Identify device, operation ID, source service, and source record ID.
2. Confirm whether the failure is transient, validation, authorization, or conflict.
3. Do not manually replay without an idempotency and source-service check.
4. Preserve operation payload and audit evidence.
5. Escalate unresolved conflict to the designated reviewer.

## Connectivity outage

Verify tablet and local-server reachability; avoid changing source data without reconciliation.
