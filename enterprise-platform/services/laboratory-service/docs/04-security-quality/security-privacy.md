# Security & Privacy — Laboratory Management (M4)

> Source: SRS §10 Security Requirements (SRS-SEC-06, SRS-SEC-07, SRS-SEC-12); SRS §5 Constraints (SRS-CON-01)

---

## 1. PHI Fields

The following fields in the `lab_request` table contain Protected Health Information and are subject to enhanced security controls:

| Field | DB Column | Sensitivity | Control |
|-------|-----------|-------------|---------|
| Result value | `result_value` | PHI | Encrypted at rest (AES-256) |
| Report file URL | `result_file_url` | PHI | Encrypted at rest (AES-256) |
| Clinical notes | `clinical_notes` | PHI | Encrypted at rest (AES-256) |

**Rule:** PHI fields MUST NOT appear in log output under any circumstances (SRS-ERR-08, SRS-SEC-12).

---

## 2. Encryption at Rest (SRS-SEC-06)

**Requirement:** PHI fields must be encrypted at rest using AES-256.

**Implementation:**
- Encryption/decryption is handled at the application layer before writes and after reads.
- The database stores ciphertext; plaintext never touches the filesystem or database logs.
- Encryption keys are managed via the system's key management solution (not stored in source code or environment variables in plaintext).

**Android SQLite (SRS-SEC-07):**
- SQLCipher is used to encrypt the entire SQLite database on Android devices.
- This covers offline-cached lab request data stored locally on mobile.

---

## 3. Role-Based Access Control (RBAC)

| Role | Permitted Actions |
|------|------------------|
| `LABORATORY` | View worklist, record specimen receipt, enter results, validate results, generate print report |
| `ADMIN` | Create/update/deactivate test catalogue entries; view all requests (read-only) |
| `DOCTOR` | Read lab results with status `AVAILABLE` only; no write access |
| `NURSE` | No Laboratory Service access (not in scope) |

**Validation gate (SRS-BRL-04):** Only a user with the `LABORATORY` role may set a request to `VALIDATED`. The API enforces this check server-side — role claims in the JWT are verified, not trusted from the client.

After JWT verification, an action must be present in the signed `permissions` array when that optional claim exists; a signed action code in `deniedPermissions` also vetoes it. Both return `403` before the existing role check. Missing `permissions` preserves role-based behavior; missing `deniedPermissions` is an empty deny list. Role mappings and request visibility/PHI filtering are unchanged.

The existing action codes are `VIEW_LAB_REQUESTS`, `UPDATE_LAB_STATUS`, `ENTER_RESULT`, `VALIDATE_RESULT`, `PRINT_REPORT`, `VIEW_CATALOGUE`, and `MANAGE_CATALOGUE`.

---

## 4. Logging and PHI Exclusion (SRS-SEC-12, SRS-ERR-08)

**Rules:**
- PHI fields (`resultValue`, `resultFileUrl`, `clinicalNotes`) MUST NEVER appear in:
  - Application logs
  - Error messages returned to clients
  - Event bus payloads (beyond what's explicitly defined in `events.md`)
  - Audit log detail fields

**Log format:** Log entries reference entities by UUID only.

```
✅ ALLOWED:  "Result entered for labRequestId=abc-123 by userId=def-456"
❌ FORBIDDEN: "Result entered: Hb=18.2 g/dL for patientId=..."
```

**Error responses:** Client-facing error messages MUST NOT echo back submitted PHI values in validation errors.

---

## 5. Transport Security

- All API communication over HTTPS/TLS.
- Internal service-to-service communication also over TLS.
- JWT tokens validated on every request; expired tokens return `401 Unauthorized`.

---

## 6. Deployment Security (SRS-CON-01)

- System deployed exclusively on-premises; no cloud connectivity.
- All PHI remains within the clinic's physical network perimeter.
- No data transmitted to external services.

---

## 7. Android Offline Security

| Concern | Control |
|---------|---------|
| SQLite database on device | SQLCipher encryption (SRS-SEC-07) |
| PHI visible if device lost | Full-disk encryption via SQLCipher |
| Sync over network | TLS; sync only over trusted clinic WiFi |
| Session expiry offline | JWT expiry enforced; re-authentication required after expiry |

---

## 8. Access to Validated Results

Before a lab result transitions to `AVAILABLE`:
- The result is not accessible via the Doctor-facing API endpoint.
- The event `lab.result.validated.v1` is not published.
- No notification is sent to the requesting doctor.

This ensures that unvalidated results cannot inadvertently reach clinical decision-making (SRS-BRL-04).
