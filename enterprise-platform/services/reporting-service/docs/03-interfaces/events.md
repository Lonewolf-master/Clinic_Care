# Events

## Broker-neutral handlers

`ReportingService.consumeEvent(event)` supports these versioned types internally:

- `patient.registered.v1`: proposed `data.sex`, `data.ageCohort`.
- `consultation.completed.v1`: proposed `data.encounterId`, `encounterType`, `patientSex`, `ageCohort`, `icd10Codes[]`, optional `waitTimeMinutes`, optional `consultationDurationMinutes`.
- `lab.results.validated.v1`: proposed `data.sourceTestId`, `testType`, `specimenReceivedAt`, `validatedAt`, `isAbnormal`.
- `medication.dispensed.v1`: proposed `data.dispenseId`, `medicationCode`, `medicationName`, `quantity`.
- `payment.recorded.v1`: proposed `data.paymentId`, `paidAt`, decimal-string `amountXaf`, `paymentMethod`.

All types require a UUID event ID, parseable occurrence timestamp, and correlation ID. Event names appear in Module 7, but these payload schemas are **not approved or present in a shared event catalog**. They are implementation proposals solely for projection/test work. Data is minimized; the handlers do not persist patient IDs or direct PII.

No producer contract handshake, broker client, consumer subscription, public event route, retry/backoff, DLQ, offset management, source ordering/version strategy, or event replay/rebuild command exists. Do not deploy the subscriber until OD-08 and producer contracts are approved.

## Projection effects

Registration increments aggregate registration facts by date/sex/cohort; consultation stores a de-identified encounter fact; lab validation stores test type, abnormal flag and calculated TAT; dispense stores medication code/name and quantity; payment stores XAF collected by method. The Reporting service emits no business domain events.
