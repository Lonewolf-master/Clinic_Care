# Security & Privacy — M5 Pharmacy and Inventory Management

---

## Security Requirements Summary

| Reference | Requirement | Scope |
|-----------|-------------|-------|
| SRS-SEC-06 | PHI classification: patientId, patientName, prescription items | Pharmacy Service |
| SRS-SEC-07 | SQLCipher encryption for Android SQLite databases | Mobile tablet |
| SRS-SEC-12 | PHI SHALL NEVER appear in error responses | All endpoints |
| SRS-ERR-08 | Credentials, JWT tokens, PHI SHALL NEVER appear in logs, error responses, or crash reports | All layers |
| SRS-INT-23 | No direct cross-service database access | Service layer |
| NFR-SEC-01 | All traffic encrypted in transit (TLS 1.2+) | Network layer |
| NFR-SEC-02 | JWT authentication on all endpoints | API layer |

---

## Authentication & Authorization

### JWT Authentication

All API endpoints require a valid JWT token in the `Authorization: Bearer <token>` header. The token is issued by the Identity Service and verified locally using a shared public key.

```
Token validation steps:
1. Verify signature against Identity Service public key
2. Check expiry (exp claim)
3. Extract roles from claims
4. Reject with 401 if invalid; 403 if insufficient role
```

### Role-Based Access Control

| Role | Permitted Operations |
|------|---------------------|
| `PHARMACY` | View pending prescriptions; dispense prescriptions; view inventory; receive stock |
| `ADMIN` | All PHARMACY operations + add/update/deactivate drugs; set low-stock thresholds |
| `DOCTOR` | Read the formulary only (`VIEW_FORMULARY`: search, categories, one drug) to prescribe by name (OD-PHA-008, approved 2026-12-13). Requires the signed `VIEW_FORMULARY` code: a DOCTOR token without a `permissions` claim is refused (no role-only fallback). Prescriptions still arrive via the event bus, not a direct API call. |

**No cross-role delegation.** Apart from formulary read, a `DOCTOR` cannot call Pharmacy API endpoints: no prescriptions queue, dispensing, inventory, stock movements or formulary changes.

After JWT verification, an action must be present in the signed `permissions` array when that optional claim exists; a signed action code in `deniedPermissions` also vetoes it. Both return `403` before the existing role check. Missing `permissions` preserves role-based behavior; missing `deniedPermissions` is an empty deny list. Role mappings and prescription/inventory object policies are unchanged.

The existing action codes are `VIEW_PRESCRIPTIONS`, `DISPENSE`, `VIEW_INVENTORY`, `RECORD_STOCK_MOVEMENT`, `VIEW_FORMULARY`, `MANAGE_FORMULARY`, and `CANCEL_PRESCRIPTION`.

---

## PHI Protection

### PHI Fields in Pharmacy Service

| Field | Table | Classification |
|-------|-------|----------------|
| `patientId` | prescription | PHI |
| `patientName` | prescription | PHI |
| `items` (JSONB) | prescription | PHI (contains clinical data) |

### PHI Rules

**SRS-SEC-12:** PHI SHALL NEVER appear in API error responses.

```json
// CORRECT — no PHI in error
{
  "error": {
    "code": "ERR_BUSINESS_RULE",
    "message": "Cannot dispense: drug has zero stock",
    "details": { "rule": "SRS-BRL-05", "drugId": "uuid" }
  }
}

// WRONG — PHI exposed
{
  "error": {
    "message": "Cannot dispense Amoxicillin for patient John Doe"
  }
}
```

**SRS-ERR-08:** PHI, JWT tokens, and credentials SHALL NEVER appear in log files or crash reports.

Log scrubbing rules:
- Mask fields: `patientId`, `patientName`, `items`, `Authorization` header values
- Replace with: `[REDACTED]`
- Apply at logger middleware level before writing to log sink

---

## Data Encryption

### In Transit

- All API traffic: TLS 1.2 minimum (NFR-SEC-01)
- Event bus messages: TLS 1.2 minimum
- Internal service-to-service: TLS on the local network

### At Rest (Android Tablet)

- SQLite database encrypted with SQLCipher (SRS-SEC-07)
- Encryption key stored in Android Keystore
- Drug catalogue cache (read-only) is the only data stored on-device

### At Rest (Server)

- PostgreSQL `pharmacy_db` on-premises: encrypted at the OS/volume level per infrastructure policy (SRS-CON-01)
- No application-level field encryption required beyond PostgreSQL access controls

---

## Audit and Non-Repudiation

All state-changing operations are logged with:
- `userId` — who performed the action
- `timestamp` — when it occurred
- `resource` — what was affected (drugId, prescriptionId, etc.)
- `action` — what was done
- `ipAddress` — source IP (server-side only)

PHI is never included in audit log entries.

---

## Vulnerability Controls

| Threat | Mitigation |
|--------|-----------|
| SQL injection | Parameterized queries only; ORM layer |
| JWT forgery | RS256 signature verification; short expiry |
| Privilege escalation | Role claims from JWT; no user-supplied role |
| Over-fetching PHI | Minimal PHI returned (IDs, not full records) in non-prescription endpoints |
| Concurrent stock over-dispense | `FOR UPDATE` row lock in dispense transaction |
| Replay attacks on events | Idempotency key (prescriptionId) deduplication |
| Offline data exposure | SQLCipher encryption on device; drug catalogue only (no PHI cached) |
