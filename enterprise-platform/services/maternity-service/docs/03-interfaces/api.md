# Maternity/ANC API

Open the interactive contract at [`/docs`](/docs). Staff operations are protected by Identity-issued bearer tokens and action permissions. Production disables API documentation; `/docs` and `/docs/openapi.json` are available only when `API_DOCS_ENABLED=true`.

| Method and route | Purpose | Example workflow | Contract notes |
| --- | --- | --- | --- |
| `GET /health/live` | Check that the process is responding; does not check the database. | Call during process liveness monitoring. See [`/docs`](/docs) for the OpenAPI contract. | Unauthenticated. Returns the standard success envelope. |
| `GET /health/ready` | Check database readiness. | Call before routing staff requests or after a migration. See [`/docs`](/docs) for the OpenAPI contract. | Unauthenticated; returns 503 when the database check fails. |
| `GET /docs` | Open the interactive Swagger UI. | Use the Authorize control with a staff token, then try an operation. | Available only when `API_DOCS_ENABLED=true`; disabled in production by default. |
| `GET /docs/openapi.json` | Retrieve the canonical OpenAPI JSON contract. | Use it to inspect or validate client integrations. See [`/docs`](/docs) for the interactive view. | Available only when `API_DOCS_ENABLED=true`; contract records proposed reminder behavior as unresolved. |

| Operation | Purpose | Example workflow | Known contract gaps |
| --- | --- | --- | --- |
| `POST /api/v1/maternity/pregnancies` | Enroll an existing patient in ANC. | Look up an eligible patient, then submit LMP and required pregnancy data with an idempotency key. | Clinical ranges and reminder timing remain open. |
| `GET /api/v1/maternity/pregnancies?patientId={uuid}` | List a patient's pregnancy episodes. | Retrieve episodes before opening the required episode summary. | Patient access is revalidated through Patient Service. |
| `GET /api/v1/maternity/pregnancies/{pregnancyId}` | Read a pregnancy summary. | Select an episode from the patient list and retrieve its summary. | Admin read scope and risk taxonomy remain approval-dependent. |

The canonical operation schemas, status codes, and examples are in [`/docs`](/docs). Reminder delivery is not represented as an active workflow until OD-MAT-05 is resolved.
