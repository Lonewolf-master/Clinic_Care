# Changelog — Synchronisation Service

## [Unreleased]

### Documentation
- Clarified in the service overview that offline capture, queue/replay, and synchronization behavior are proposed and that no Sync runtime or Android queue/replay integration is implemented in this repository.
- Strengthened the data-integrity rule: the owning source service must atomically persist each operation UUID and replay result with the mutation.
- Corrected the audit/observability link to the service-relative open-decisions document.
- Recorded the FRS OD-19 / SRS-INT-32 offline-payment storage conflict in the root decisions register; payment persistence remains unresolved pending authorized approval.
- Validation: Markdown whitespace and reference checks performed; no Sync runtime tests exist in this repository.
