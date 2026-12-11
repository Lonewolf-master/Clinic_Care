# Notification Validation and Errors

- Missing recipient or phone: reject or record as failed by approved channel policy.
- Missing locale: use approved fallback only after `OD-NOT-05`.
- Missing approved template: do not dispatch unapproved content.
- Provider failure: retain redacted failure and apply approved retry policy.
- Authorization failure: fail closed.
