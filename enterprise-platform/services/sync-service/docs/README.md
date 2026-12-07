# Synchronisation Service Documentation

## Source baseline

- **ClinicCare_Offline_Operations_Synchronisation_Module_Consolidated_v1.0.txt**
- Consolidated source DOCX files: `ClinicCare_FRS_v1_0.docx` and `ClinicCare_SRS_v1_0.docx`.
- Responsible microservice: Synchronisation Service (SRS Module M10 / SYN).
- Source status: consolidated baseline; conflicts and proposals remain open and require approval.

## Scope

Coordinates durable offline-operation submission, deduplication, UUID reconciliation, conflict detection, server change retrieval, status reporting, and administrative visibility. Android/offline capture remains in source owning services and the client.

## Source-ID rule

Preserve source qualifiers exactly. FRS and SRS both reuse `FR-SYN-01` to `FR-SYN-05`, but they are not equivalent. Use `FRS::FR-SYN-*` and `SRS::FR-SYN-*` in traceability.

## Canonical structure

This directory follows `enterprise-platform/services/doc.md`: product, domain design, interfaces, security/quality, operations, and decisions.
