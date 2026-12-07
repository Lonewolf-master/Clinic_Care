# Notification Requirements

- `FR-NOT-01`: Send appointment SMS only after the exact template/content has been approved and a phone number and gateway are available. Do not dispatch a fallback message while `OD-NOT-01` is unresolved.
- `FR-NOT-02`: Provide an in-app notification when a laboratory result is released, subject to recipient approval.
- `FR-NOT-03`: Dispatch an approved ANC reminder when the approved trigger/timing is available.
- `FR-NOT-04`: Support approved bilingual notification templates.

Consolidated `CMP-NOT-*` IDs may aid traceability only. Dispatched SMS must contain only approved, minimal logistical information. Approval of a field in principle does not approve an unreviewed template or fallback message.
