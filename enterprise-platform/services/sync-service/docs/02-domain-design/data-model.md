# Synchronisation Data Model

Candidate entities:

- `SyncOperation`: operation ID, source service, source record ID, operation type, payload reference, ordering key, actor, timestamps, status.
- `SyncAttempt`: operation ID, attempt, outcome, error code, server response, timestamp.
- `SyncConflict`: operation ID, server version, submitted version, conflict class, reviewer, resolution.
- `SyncCursor`: client/device scope, server change position, last successful sync.

The exact physical model is `[OPEN DECISION]` and must not be copied into runtime schemas without approval.
