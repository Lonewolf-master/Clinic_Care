# Requirements traceability

The only available source is the consolidated Module 6 document. Its original FRS/SRS baselines are referenced there but absent from this checkout. IDs are retained exactly; duplicate identifiers from separate baselines must be interpreted with the source labels shown below.

| Source requirement | Implemented behavior | Status / gap |
|---|---|---|
| FRS FR-BIL-02; SRS FR-BIL-02 | Itemized invoice reads and Admin-managed tariff catalogue | Partial: no patient-name lookup; API paths/schema are proposals |
| FRS FR-BIL-03 | Append an active tariff line to an unpaid invoice | Implemented; depends on approved tariff entries |
| FRS FR-BIL-04; BR-BIL-03 | Whole-XAF `BigInt` calculations, decimal-string API amounts, and grouped values on the HTML receipt | Implemented for covered operations; frontend display formatting is outside this backend |
| FRS FR-BIL-05; SRS FR-BIL-03 | Partial/full cash or Mobile Money payments, state update | Partial: no Insurance/Corporate settlement |
| FRS FR-BIL-06; BR-BIL-05 | Cash and MTN/Orange Mobile Money reference validation | Implemented; insurance is blocked pending OD-12 |
| FRS FR-BIL-07; SRS FR-BIL-04 | Sequential `REC-YYYY-NNNNNN` and escaped 80 mm HTML receipt | Partial: no PDF, A4, bilingual rendering, or tamper-evident signature |
| FRS FR-BIL-08; BR-BIL-02; SRS FR-BIL-05 | Line changes blocked after first payment; payment rows are immutable through API | Partial: credit-note correction path is absent |
| SRS FR-BIL-01; BR-BIL-04 | Internal idempotent consumer for consultation/lab event proposals | Partial: no broker/transport, medication billing blocked, payload shape proposed |
| SRS FR-BIL-06; FRS FR-BIL-09; BR-BIL-06 | — | Not implemented; discount authority remains unresolved |
| FRS FR-BIL-10; SRS FR-BIL-07 | — | Not implemented; shift and reconciliation policy/schema absent |
| FRS FR-BIL-11 | Bounded clinic invoice listing | Partial: no patient ledger/history scope or receptionist summary |
| FRS FR-BIL-12; SRS FR-BIL-05 | — | Not implemented; credit-note and void workflow requires approval |
| SRS FR-BIL-08 | Transactional payment outbox rows | Partial: rows are not dispatched; broker and consumers are unapproved |
| BR-BIL-01 / SRS-BRL-07 | Payment amount cannot exceed locked invoice balance | Implemented in payment transaction |

FR-BIL-01 and related event requirements are not considered complete: code for an internal consumer does not establish event delivery or invoice creation in a running integration.
