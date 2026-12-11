# Synchronisation Acceptance Criteria

- Queued operations are durable on the originating tablet.
- Reconnection triggers approved automatic or manual synchronization.
- The same operation is not applied twice.
- UUID reconciliation or equivalent collision handling is traceable.
- Conflicts preserve competing versions and route to the designated reviewer: `[OPEN DECISION]`.
- Sync state is visible to the user and actionable failures are visible to Administration.
- Server-only payment capture remains out of scope unless `SRS-INT-32` and the FRS/SRS conflict are resolved.
