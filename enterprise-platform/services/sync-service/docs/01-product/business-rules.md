# Synchronisation Business Rules

- Replayed operations retain their original actor and operation intent.
- Ordering and idempotency are mandatory, with operation IDs used for deduplication.
- Do not silently discard either side of a conflict.
- Offline scope is limited to approved source-service operations.
- Payment remains server-only under the source conflict: `FRS OD-19` versus `SRS-INT-32`; `[OPEN DECISION]`.
- Cloud replication is not approved while `FRS C-03` and `SRS OD-04` conflict.
