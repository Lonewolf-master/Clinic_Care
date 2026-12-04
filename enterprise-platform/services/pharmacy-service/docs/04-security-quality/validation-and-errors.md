# Validation and Errors — M5 Pharmacy and Inventory Management

---

## Input Validation Rules

### Dispense Request (`POST /api/prescriptions/{id}/dispense`)

| Field | Rule | Error |
|-------|------|-------|
| `id` (path) | Valid UUID v4 | 422 ERR_VALIDATION |
| `items` | Non-empty array | 422 ERR_VALIDATION |
| `items[].drugId` | Valid UUID v4; must exist in drug table | 422 ERR_VALIDATION / 404 ERR_NOT_FOUND |
| `items[].quantityDispensed` | Integer > 0 | 422 ERR_VALIDATION |
| `items[].batchNumber` | String ≤ 100 chars (optional) | 422 ERR_VALIDATION |
| Prescription status | Must be `PENDING` or `PARTIALLY_DISPENSED` | 422 ERR_BUSINESS_RULE |
| Drug `isActive` | Must be `true` to dispense | 422 ERR_BUSINESS_RULE |
| Stock check (SRS-BRL-05) | `currentStock > 0` for ANY dispense | 422 ERR_BUSINESS_RULE |

### Add Drug (`POST /api/drugs`)

| Field | Rule | Error |
|-------|------|-------|
| `drugName` | Non-empty string; ≤ 200 chars; unique among active drugs | 422 ERR_VALIDATION / 409 ERR_DUPLICATE |
| `unit` | Non-empty string; ≤ 50 chars | 422 ERR_VALIDATION |
| `category` | Non-empty string; ≤ 100 chars | 422 ERR_VALIDATION |
| `dosageForms` | Non-empty string; ≤ 200 chars | 422 ERR_VALIDATION |
| `minimumStockLevel` | Integer ≥ 0 | 422 ERR_VALIDATION |
| `isControlledSubstance` | Boolean | 422 ERR_VALIDATION |

### Receive Stock (`POST /api/inventory/receive`)

| Field | Rule | Error |
|-------|------|-------|
| `drugId` | Valid UUID; must exist and be active | 422 ERR_VALIDATION |
| `quantity` | Integer > 0 | 422 ERR_VALIDATION |
| `reason` | Non-empty string; ≤ 500 chars | 422 ERR_VALIDATION |

---

## Error Response Format

All errors follow a consistent envelope (SRS §11.2):

```json
{
  "error": {
    "code": "ERR_BUSINESS_RULE",
    "message": "Human-readable description",
    "details": {
      // Structured context — NEVER include PHI
    }
  }
}
```

### PHI Exclusion Rules (SRS-SEC-12, SRS-ERR-08)

The `details` object MUST NOT contain:
- `patientId` or `patientName`
- Prescription `items` content
- JWT token values
- Database connection strings or internal IDs beyond resource IDs

---

## HTTP Error Code Reference

| HTTP | Code | When |
|------|------|------|
| 400 | `ERR_VALIDATION` | Malformed request body or query params |
| 401 | `ERR_AUTH_REQUIRED` | Missing `Authorization` header |
| 401 | `ERR_TOKEN_INVALID` | Expired, malformed, or revoked JWT |
| 403 | `ERR_FORBIDDEN` | Valid token but insufficient role |
| 404 | `ERR_NOT_FOUND` | Prescription, drug, or movement not found |
| 409 | `ERR_DUPLICATE` | Drug name already exists in active formulary |
| 422 | `ERR_VALIDATION` | Business-layer field validation failure |
| 422 | `ERR_BUSINESS_RULE` | SRS-BRL-05 violation or invalid state transition |
| 503 | `ERR_SERVICE_UNAVAILABLE` | Pharmacy service temporarily unavailable |
| 500 | `ERR_INTERNAL` | Unexpected server error |

---

## Example Error Responses

### Zero-Stock Dispense (SRS-BRL-05)

```json
HTTP 422
{
  "error": {
    "code": "ERR_BUSINESS_RULE",
    "message": "Cannot dispense: drug has zero stock",
    "details": {
      "rule": "SRS-BRL-05",
      "drugId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "drugName": "Amoxicillin 500mg",
      "currentStock": 0
    }
  }
}
```

### Invalid Prescription Status

```json
HTTP 422
{
  "error": {
    "code": "ERR_BUSINESS_RULE",
    "message": "Cannot dispense a prescription with status CANCELLED",
    "details": {
      "prescriptionId": "uuid",
      "currentStatus": "CANCELLED",
      "allowedStatuses": ["PENDING", "PARTIALLY_DISPENSED"]
    }
  }
}
```

### Authentication Required

```json
HTTP 401
{
  "error": {
    "code": "ERR_AUTH_REQUIRED",
    "message": "Authentication token is required"
  }
}
```

### Insufficient Permission

```json
HTTP 403
{
  "error": {
    "code": "ERR_FORBIDDEN",
    "message": "Insufficient permissions for this operation"
  }
}
```

### Drug Name Duplicate

```json
HTTP 409
{
  "error": {
    "code": "ERR_DUPLICATE",
    "message": "A drug with this name already exists in the active formulary",
    "details": {
      "field": "drugName",
      "value": "Amoxicillin"
    }
  }
}
```

---

## Logging Rules (SRS-ERR-08)

| Must log | Must NOT log |
|----------|-------------|
| `userId` | `patientId`, `patientName` |
| `prescriptionId` | Prescription `items` content |
| `drugId`, `drugName` | JWT token values |
| HTTP method + path | Authorization header value |
| HTTP status code | Database credentials or connection strings |
| Error `code` | Stack traces in production logs |
| Timestamp | PHI of any kind |
