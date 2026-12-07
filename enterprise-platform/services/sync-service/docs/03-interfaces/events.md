# Synchronisation Events

No approved source event contract is specified solely for Synchronisation. Cross-service events must follow platform versioning, correlation, at-least-once delivery, and idempotency conventions if adopted.

Candidate event families require separate approval:

- operation accepted/rejected
- conflict detected/resolved
- sync completed/failed

Do not publish or consume a contract based on naming alone.
