# Synchronisation Service Overview

Offline capture, replay, deduplication, conflict handling, and server-change retrieval are proposed capabilities, not implemented product behavior. This repository contains no Synchronisation Service runtime or Android client queue/replay integration.

## Boundaries

- Capture: Android client plus owning source services.
- Coordination: this service.
- Device-local storage and encryption: client responsibility.
- Cloud replication: `[DECISION - USER CLARIFICATION]` Local clinic-server operation with approved cloud backup is allowed. Exact failover, encryption, retention and cloud ownership remain to be approved.
