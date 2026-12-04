# Integrations — Laboratory Management (M4)

> Source: SRS §9 Integration Interfaces; SRS-INT-23, SRS-INT-25, SRS-INT-28; §6.6 Out of Scope

---

## Integration Principles

| Principle | SRS Reference | Rule |
|-----------|--------------|------|
| No cross-service DB access | SRS-INT-23 | The Laboratory Service MUST NOT query another service's database directly. All data exchange via API or event bus. |
| Versioned event schemas | SRS-INT-25 | All published events carry a version suffix in `eventType`. Breaking changes require a new version. |
| Idempotent event consumption | SRS-INT-28 | Processing `lab.request.created.v1` more than once MUST be safe (no duplicate rows). |

---

## Service Integration Map

```
┌───────────────────┐     event: lab.request.created.v1     ┌────────────────────────┐
│  Clinical Service │  ─────────────────────────────────►   │  Laboratory Service    │
│  (producer)       │                                        │  (consumer / producer) │
└───────────────────┘                                        └────────────────────────┘
                                                                        │
                                                 event: lab.result.validated.v1
                                                                        │
                                                                        ▼
                                                             ┌────────────────────────┐
                                                             │  Notification Service  │
                                                             │  (consumer)            │
                                                             └────────────────────────┘

Doctor reads results via:
┌─────────────────┐     GET /api/lab-requests/{id}     ┌────────────────────────┐
│  Clinical UI    │  ────────────────────────────────►  │  Laboratory Service    │
│  (FR-CLN-08)    │  ◄────────────────────────────────  │  API                   │
└─────────────────┘     result data (AVAILABLE only)   └────────────────────────┘

Audit trail:
┌─────────────────────┐  audit event (all mutations)   ┌────────────────────────┐
│  Laboratory Service │  ─────────────────────────────► │  Audit Service         │
└─────────────────────┘                                 └────────────────────────┘
```

---

## Integration Details

### 1. Clinical Service → Laboratory Service

**Type:** Asynchronous event  
**Event:** `lab.request.created.v1`  
**Direction:** Inbound  
**Trigger:** Doctor creates a lab test order in a clinical encounter (FR-CLN-06)

**Purpose:** The Clinical Service publishes the event; the Laboratory Service consumes it to create a new `lab_request` record in its own database.

**Idempotency key:** `labRequestId` (UUID). If the event is delivered more than once, the Laboratory Service checks for an existing record and skips insertion (SRS-INT-28).

**Failure handling:** If the event cannot be processed, it should be placed in a dead-letter queue for retry. The Laboratory Service MUST NOT call the Clinical Service's API to fetch the request — it uses only event data.

---

### 2. Laboratory Service → Notification Service

**Type:** Asynchronous event  
**Event:** `lab.result.validated.v1`  
**Direction:** Outbound  
**Trigger:** Result validated → AVAILABLE transition

**Purpose:** Notifies the requesting doctor that their lab result is ready to view (FR-NOT-02).

**PHI minimisation:** No PHI in the event payload. The Notification Service sends an alert with identifiers only. The doctor fetches the full result via the Laboratory API.

---

### 3. Clinical UI → Laboratory Service API

**Type:** Synchronous REST  
**Endpoint:** `GET /api/lab-requests/{id}` (and `GET /api/lab-requests`)  
**Direction:** Inbound API call  
**Trigger:** Doctor opens a clinical encounter that has associated lab requests (FR-CLN-08)

**Access control:** DOCTOR role returns only `status = AVAILABLE` records. Results with any other status are not returned.

**Purpose:** Provides read-only access to validated lab results for display within the clinical encounter view.

---

### 4. Laboratory Service → Audit Service

**Type:** Asynchronous audit event  
**Direction:** Outbound  
**Trigger:** Any status change, result entry, validation, out-of-range override, or catalogue mutation

**Purpose:** Maintains a tamper-evident audit trail for all sensitive laboratory operations.

**Key audit events:** See `04-security-quality/audit-and-observability.md`.

---

## Out-of-Scope Integrations

| Integration | Status | Reference |
|-------------|--------|-----------|
| ASTM/HL7 laboratory instrument interface | **OUT OF SCOPE** | SRS §6.6 |
| External reference laboratory APIs | **OUT OF SCOPE** | SRS §6.6 |
| Radiology Service | Not integrated in M4 | — |
| Pharmacy Service | Not integrated in M4 | — |

> ASTM/HL7 integration with physical laboratory instruments is explicitly excluded from this release. Result values are entered manually by laboratory staff.

---

## Cross-Service Data Ownership

| Data | Owned by | Accessed by |
|------|----------|-------------|
| `lab_request` records | Laboratory Service | Laboratory Service (R/W), Clinical Service (R via API) |
| `test_catalogue` entries | Laboratory Service | Laboratory Service (R/W), Clinical UI (R via API) |
| Patient demographics | Patient Service | Laboratory Service (read-only via API — not via DB) |
| Encounter records | Clinical Service | Laboratory Service (reference by ID only — no DB access) |
| Notification delivery | Notification Service | Triggered by event from Laboratory Service |
| Audit log | Audit Service | Laboratory Service (write-only via event) |
