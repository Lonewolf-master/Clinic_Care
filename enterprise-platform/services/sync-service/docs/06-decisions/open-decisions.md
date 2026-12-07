# Open Decisions — Synchronisation Service

- `[OPEN DECISION]` FRS and SRS reuse `FR-SYN-01` through `FR-SYN-05` for different meanings; preserve source-qualified IDs until a formal crosswalk is approved.
- `[DECISION - USER CLARIFICATION]` Deployment may use a local clinic server with approved cloud backup. This resolves the earlier local-only/cloud-scope conflict at a high level; exact backup, failover and retention architecture remains an operations decision.
- `[DECISION - USER CLARIFICATION]` Offline cash payment recording is in scope.
- `[DECISION - USER CLARIFICATION]` Offline medicine dispensing is in scope.
- `[DECISION - USER CLARIFICATION]` Offline queue-number issuance is in scope.
- `[OPEN DECISION]` FRS OD-19 permits/defines offline payment scenarios while SRS-INT-32 indicates payment transactions are server-only. Exact reconciliation, settlement, reversal and audit rules remain required even though the workflow is in scope.
- `[OPEN DECISION]` FRS OD-03 and SRS OD-03 are reused with different meanings (offline workflow scope/conflict policy versus database engine).
- `[OPEN DECISION]` FRS OD-04 and SRS OD-04 are reused with different meanings (offline scope versus cloud scope).
- `[OPEN DECISION]` Exact conflict-review roles, resolution workflow, and precedence are not approved.
- `[OPEN DECISION]` Cursor, replay window, queue retention, retry/backoff, batch size, and device expiry values are not specified.
- `[OPEN DECISION]` Exact state names and physical sync data model are proposals requiring approval.
