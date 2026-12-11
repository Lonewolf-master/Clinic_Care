# Synchronisation Workflows

## Queue and reconnect

1. Client persists approved operation locally.
2. Client attaches stable operation ID and source record identifiers.
3. Synchronisation service validates and orders replay.
4. Owning service applies or rejects the operation.
5. Conflict or failure state is retained for review.

## Change retrieval

Server changes are retrieved using the approved cursor/version contract. Exact cursor semantics, retention, and replay windows are `[OPEN DECISION]`.
