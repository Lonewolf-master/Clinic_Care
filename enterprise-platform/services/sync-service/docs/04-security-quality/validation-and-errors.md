# Synchronisation Validation and Errors

- Invalid operation payload: reject without destructive replay.
- Duplicate operation ID: return accepted existing outcome or approved idempotent response.
- Version conflict: preserve both versions and surface `CONFLICTED`.
- Authorization failure: fail closed and audit.
- Unknown source service or operation: reject without applying.
- Error payload and retry policy require approval.
