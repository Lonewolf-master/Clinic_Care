# Notification Audit and Observability

Log notification creation, template version/locale, recipient class, dispatch attempt, redacted outcome, and replay actor where permitted.

Never log provider secrets. Do not log SMS content or PHI. Metrics should include delivery success/failure and queue age without leaking PHI.
