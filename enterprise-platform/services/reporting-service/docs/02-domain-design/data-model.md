# Logical read-model entities

All entities are Reporting-owned, event-derived, and exclude direct patient identifiers. `sourceEventId` and other source IDs are retained only for deduplication/integrity and are not exposed in reports.

| Entity | Key dimensions/measures | Source |
|---|---|---|
| ReportingEventInbox | event ID/type, producer service, occurred/processed timestamps, correlation ID, payload hash | All supported events |
| DailyPatientRegistrationFact | report date, sex, age cohort, registration event | `patient.registered.v1` |
| DailyClinicalFact | deterministic fact ID, encounter type, date, sex, age cohort, ICD-10 array, optional wait/duration | `consultation.completed.v1` |
| DailyLabFact | source test ID, report date, test type, abnormal flag, received/validated times, TAT minutes | `lab.results.validated.v1` |
| DailyPharmacyFact | dispense ID, date, medication code/name, quantity | `medication.dispensed.v1` |
| DailyRevenueFact | payment ID, date, method, positive XAF amount | `payment.recorded.v1` |
| ReportGenerationLog | user, report, non-PII filters, UTC timestamp, correlation | Successful report query |
| ReportExportLog | user, report, non-PII filters, format/language, UTC timestamp, correlation | Successful export operation |

No encounter/patient identifiers appear in analytic response rows. Inventory snapshot/low-stock/expiry, active queue, invoice gross/discount/receivable, department allocation, credit notes, and doctor-comparison entities are not modeled because required semantics/payloads are missing or unresolved.
