# Synchronisation Data Integrity

- Stable operation UUID prevents duplicate creation.
- Server version or equivalent optimistic concurrency is needed for conflict detection.
- Both competing versions must survive a conflict; neither is silently overwritten.
- Offline operations must remain intact until accepted or deliberately resolved.
- Resolution must record actor, timestamp, and outcome.
