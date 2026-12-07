# Synchronisation Service Overview

The Synchronisation Service enables approved clinical and operational work to continue on a disconnected Android tablet and coordinates replay, deduplication, conflict handling, and server change retrieval when connectivity returns.

## Boundaries

- Capture: Android client plus owning source services.
- Coordination: this service.
- Device-local storage and encryption: client responsibility.
- Cloud replication: `[DECISION - USER CLARIFICATION]` Local clinic-server operation with approved cloud backup is allowed. Exact failover, encryption, retention and cloud ownership remain to be approved.
