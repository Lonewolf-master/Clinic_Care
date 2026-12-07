# Synchronisation Requirements

## FRS baseline

- `FRS::FR-SYN-01` Offline patient registration and provisional IDs.
- `FRS::FR-SYN-02` Offline appointment/queue operations.
- `FRS::FR-SYN-03` Offline clinical data entry and Maternity data capture.
- `FRS::FR-SYN-04` Offline dispensing and pharmacy stock update handling.
- `FRS::FR-SYN-05` Offline read-only access for completed records.
- `FRS::FR-SYN-06` Automatic or manual sync initiation, as approved.
- `FRS::FR-SYN-07` Preserve local operation order and use device/server reconciliation.
- `FRS::FR-SYN-08` Detect and prevent duplicate processing.
- `FRS::FR-SYN-09` Detect conflicts and preserve both versions.
- `FRS::FR-SYN-10` Visible sync status and failed-operation details.
- `FRS::FR-SYN-11` Administrative visibility and resolution support.
- `FRS::FR-SYN-12` Retain queued data securely until accepted or explicitly resolved.

## SRS baseline

- `SRS::FR-SYN-01` Continued core clinical workflow support offline.
- `SRS::FR-SYN-02` Automatic and manual synchronization.
- `SRS::FR-SYN-03` Conflict detection and resolution support.
- `SRS::FR-SYN-04` Status reporting and administrator visibility.
- `SRS::FR-SYN-05` Reliable delivery and duplicate prevention.

The identifiers above collide. Do not merge their meanings without an approved source crosswalk.
