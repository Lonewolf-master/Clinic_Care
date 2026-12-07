# Notification Audit and Observability

Log notification creation, template version/locale, recipient class, dispatch attempt, redacted outcome, and replay actor where permitted.

Do not log SMS content or provider secrets unless legally and technically approved. Metrics should include delivery success/failure and queue age without leaking PHI.
