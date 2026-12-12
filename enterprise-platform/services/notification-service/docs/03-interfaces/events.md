# Notification Events

`POST /internal/events` validates these event names:

- Laboratory: `lab.result.validated.v1`
- Pharmacy: `pharmacy.drug.dispensed.v1`, `pharmacy.stock.low.v1`
- Appointment: `appointment.booked`, `appointment.rescheduled`,
  `appointment.cancelled`, `appointment.reminder_due`
- Queue: `queue.called`

This allowlist does not establish that every producer is configured or that the
event contracts have been approved. Maternity and Reporting event names are not
accepted. The receiver stores only event metadata in process memory; records are
lost on restart, and delivery remains `DISABLED` until provider, content, and
consent decisions are approved. Consumers must be idempotent and correlate by
source event ID.
