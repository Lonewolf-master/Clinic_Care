# Synchronisation Data Integrity

- A stable operation UUID identifies a replayable operation. The owning source service must atomically persist that UUID and the result needed to recognize the replay with the business mutation; otherwise a retry after commit can apply the operation again.
- Server version or equivalent optimistic concurrency is needed for conflict detection.
- Both competing versions must survive a conflict; neither is silently overwritten.
- Offline operations must remain intact until accepted or deliberately resolved.
- Resolution must record actor, timestamp, and outcome.
