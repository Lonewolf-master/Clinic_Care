# Service Overview — Laboratory Management (M4)

## 1. Module Identity

| Attribute | Value |
|-----------|-------|
| Module ID | M4 |
| Module Name | Laboratory Management |
| Microservice | Laboratory Service |
| Runtime | Node.js ≥ 18 LTS |
| Deployment | On-premises local server (SRS-CON-01) |
| Sprint | Sprint 4 |
| SRS Source | ClinicCare_SRS_v1.0 §4.4 |

## 2. Purpose

The Laboratory Service owns the laboratory request lifecycle end-to-end. It:

1. Receives test requests published by the Clinical Service when a doctor orders a lab test.
2. Provides Laboratory Staff with a worklist of pending requests.
3. Records specimen receipt with timestamps and collector identity.
4. Accepts result entry in multiple data types.
5. Enforces a mandatory validation gate before results become visible to the clinical team.
6. Triggers in-app notification to the requesting doctor on result validation.
7. Supports generation of a printable result report.
8. Manages a configurable test catalogue (Admin function).

## 3. Primary Actors

| Actor | Role | Device |
|-------|------|--------|
| Laboratory Staff | Receives specimens, enters results, validates (or a separate reviewer validates) | Android tablet / Desktop |
| Doctor | Orders tests via Clinical module; views validated results in encounter | Android tablet |
| Admin | Manages test catalogue entries | Desktop browser |
| System | Creates lab request on behalf of Clinical Service via event | — |

## 4. Module Boundaries

**Laboratory Service owns:**
- `LabRequest` entity and its full status lifecycle.
- `TestCatalogue` entity.
- Result values, reference ranges, file attachments.
- Validation records (`validatedBy`, `validatedAt`).
- Published events: `lab.result.validated.v1`.

**Laboratory Service does NOT own:**
- Patient demographics (Patient Service).
- Encounter content — SOAP notes, diagnoses (Clinical Service).
- Notifications delivery (Notification Service).
- User authentication (Identity Service).
- Invoice line items (Billing Service).

**Laboratory Service MUST NOT:**
- Access any other service's database directly (SRS-INT-23).
- Release results to Clinical until `status = VALIDATED` (SRS-BRL-04).

## 5. Supported Workflows

1. **Test Request Reception** — receive `lab.request.created.v1` event from Clinical Service.
2. **Specimen Receipt** — lab staff acknowledges specimen arrival; records collection metadata.
3. **Result Entry** — numerical, categorical, free text, or file upload; out-of-range flagging.
4. **Result Validation** — authorised lab user validates; override with audit recording if out-of-range confirmed.
5. **Result Availability** — status transitions to AVAILABLE; doctor notified via Notification Service.
6. **Report Print** — generate formatted PDF/printable report with patient details, result, reference ranges, validator.
7. **Catalogue Management** — Admin CRUD on TestCatalogue entries.

## 6. Offline Support

| Workflow | Offline Support | Notes |
|----------|----------------|-------|
| Lab request creation | Full | Created by Clinical Svc; stored locally on Android; notified to Lab on sync |
| Lab result entry | Full | Stored locally; clinical team notified on sync |
| Test catalogue read | Partial (cache) | Cached from last sync; updates require connectivity |
| Printable report generation | NOT SUPPORTED | Requires server |
