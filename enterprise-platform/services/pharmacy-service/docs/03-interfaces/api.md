# API — M5 Pharmacy and Inventory Management

**Base URL:** `/api`  
**Auth:** Bearer JWT (all endpoints require authentication)  
**Content-Type:** `application/json`

---

## Endpoints

### INT-PHA-01 — List Pending Prescriptions

```
GET /api/prescriptions?status=PENDING
```

**Authorization:** `PHARMACY`, `ADMIN`

In addition to the role requirement, a present signed `permissions` claim must include the action and `deniedPermissions` may veto it. Missing `permissions` retains legacy role-based access.

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| status | string | No | Filter by status. Enum: `PENDING`, `DISPENSED`, `PARTIALLY_DISPENSED`, `CANCELLED`. Default: `PENDING` |
| page | integer | No | Page number (1-based). Default: 1 |
| pageSize | integer | No | Items per page. Max 100. Default: 20 |

**Response 200:**

```json
{
  "data": [
    {
      "prescriptionId": "uuid",
      "patientId": "uuid",
      "patientName": "string",
      "encounterId": "uuid",
      "prescribedBy": "uuid",
      "prescribedAt": "ISO 8601",
      "status": "PENDING",
      "items": [
        {
          "drugId": "uuid",
          "drugName": "string",
          "dosage": "string",
          "frequency": "string",
          "duration": "string",
          "route": "string",
          "notes": "string"
        }
      ],
      "receivedAt": "ISO 8601"
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 100
  }
}
```

---

### INT-PHA-02 — Dispense Prescription

```
POST /api/prescriptions/{id}/dispense
```

**Authorization:** `PHARMACY`

**Path Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| id | UUID | Prescription ID |

**Request Body:**

```json
{
  "items": [
    {
      "drugId": "uuid",
      "quantityDispensed": 30,
      "batchNumber": "string (optional)"
    }
  ]
}
```

**Response 200 — Full dispense:**

```json
{
  "prescriptionId": "uuid",
  "status": "DISPENSED",
  "dispensedAt": "ISO 8601",
  "dispensedBy": "uuid",
  "items": [
    {
      "drugId": "uuid",
      "drugName": "string",
      "quantityDispensed": 30,
      "stockAfter": 70
    }
  ]
}
```

**Response 200 — Partial dispense (SRS-BRL-05):**

```json
{
  "prescriptionId": "uuid",
  "status": "PARTIALLY_DISPENSED",
  "dispensedAt": "ISO 8601",
  "dispensedBy": "uuid",
  "items": [
    {
      "drugId": "uuid",
      "drugName": "Amoxicillin",
      "quantityDispensed": 20,
      "stockAfter": 0,
      "note": "Partial dispense: insufficient stock for full quantity"
    },
    {
      "drugId": "uuid",
      "drugName": "Paracetamol",
      "quantityDispensed": 30,
      "stockAfter": 50,
      "note": "Fully dispensed"
    }
  ]
}
```

**Response 422 — Zero stock (SRS-BRL-05):**

```json
{
  "error": {
    "code": "ERR_BUSINESS_RULE",
    "message": "Cannot dispense: drug has zero stock",
    "details": {
      "rule": "SRS-BRL-05",
      "drugId": "uuid",
      "drugName": "string",
      "currentStock": 0
    }
  }
}
```

**Response 404:**

```json
{
  "error": {
    "code": "ERR_NOT_FOUND",
    "message": "Prescription not found"
  }
}
```

---

### INT-PHA-03 — Get Inventory

```
GET /api/inventory
```

**Authorization:** `PHARMACY`, `ADMIN`

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| lowStock | boolean | No | If `true`, return only drugs below minimum stock level |
| category | string | No | Filter by drug category |
| search | string | No | Search by drug name (partial match) |
| isActive | boolean | No | Default: `true` |
| page | integer | No | Default: 1 |
| pageSize | integer | No | Max 100. Default: 20 |

**Response 200:**

```json
{
  "data": [
    {
      "drugId": "uuid",
      "drugName": "string",
      "brandName": "string",
      "unit": "tablet",
      "category": "Antibiotic",
      "currentStock": 50,
      "minimumStockLevel": 20,
      "isLowStock": false,
      "isActive": true,
      "isControlledSubstance": false
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 85
  }
}
```

---

### Drug Catalogue — Admin Endpoints

#### Add Drug to Formulary

```
POST /api/drugs
```

**Authorization:** `ADMIN`

**Request Body:**

```json
{
  "drugName": "Amoxicillin",
  "brandName": "Amoxil",
  "unit": "capsule",
  "category": "Antibiotic",
  "dosageForms": "capsule, suspension",
  "isControlledSubstance": false,
  "minimumStockLevel": 50
}
```

**Response 201:**

```json
{
  "drugId": "uuid",
  "drugName": "Amoxicillin",
  "isActive": true,
  "createdAt": "ISO 8601"
}
```

#### Update Drug / Low-stock Threshold

```
PATCH /api/drugs/{id}
```

**Authorization:** `ADMIN`

**Request Body (all fields optional):**

```json
{
  "minimumStockLevel": 100,
  "isActive": true,
  "brandName": "string"
}
```

**Response 200:** Updated drug object

---

### Stock Management

#### Record Stock Receipt

```
POST /api/inventory/receive
```

**Authorization:** `PHARMACY`, `ADMIN`

**Request Body:**

```json
{
  "drugId": "uuid",
  "quantity": 200,
  "reason": "Monthly delivery from supplier",
  "batchNumber": "BATCH-2024-001"
}
```

**Response 201:**

```json
{
  "movementId": "uuid",
  "drugId": "uuid",
  "movementType": "RECEIVED",
  "quantity": 200,
  "stockAfter": 250,
  "movedAt": "ISO 8601"
}
```

#### Get Stock Movement History

```
GET /api/inventory/{drugId}/movements
```

**Authorization:** `PHARMACY`, `ADMIN`

**Query Parameters:** `page`, `pageSize`, `from` (ISO 8601 date), `to` (ISO 8601 date), `type` (movement type)

**Response 200:**

```json
{
  "drugId": "uuid",
  "drugName": "string",
  "currentStock": 50,
  "data": [
    {
      "movementId": "uuid",
      "movementType": "DISPENSED",
      "quantity": -30,
      "reason": "string",
      "userId": "uuid",
      "movedAt": "ISO 8601",
      "referenceId": "uuid"
    }
  ],
  "pagination": { "page": 1, "pageSize": 20, "total": 42 }
}
```

---

## Common Error Codes

| HTTP | Code | Scenario |
|------|------|----------|
| 400 | `ERR_VALIDATION` | Invalid or missing request fields |
| 401 | `ERR_AUTH_REQUIRED` | No JWT token |
| 401 | `ERR_TOKEN_INVALID` | Expired or invalid JWT |
| 403 | `ERR_FORBIDDEN` | Insufficient role permissions |
| 404 | `ERR_NOT_FOUND` | Resource not found |
| 409 | `ERR_DUPLICATE` | Drug name already exists |
| 422 | `ERR_BUSINESS_RULE` | Violation of SRS-BRL-05 (zero stock) or state machine |
| 503 | `ERR_SERVICE_UNAVAILABLE` | Pharmacy service unavailable |
| 500 | `ERR_INTERNAL` | Unexpected server error |

**PHI rule (SRS-SEC-12, SRS-ERR-08):** Error responses MUST NOT contain patient names, IDs, item details, or any PHI.

---

## Implemented endpoints — cURL examples (pharmacy-svc, [PROPOSED])

Through the gateway (`http://localhost:8000`) or directly (`http://localhost:3005`). `$TOKEN` is `data.accessToken`
from identity-svc `POST /api/v1/auth/login`. Full contract: `/docs` (Swagger UI) and `openapi/openapi.yaml`.

```bash
# Formulary (ADMIN changes; PHARMACY, ADMIN and DOCTOR read; DOCTOR read approved in OD-PHA-008)
curl -X POST http://localhost:8000/api/v1/drugs -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"drugName":"Amoxicillin 500mg","brandName":"Amoxil","unit":"capsule","category":"Antibiotic","dosageForms":"capsule","isControlledSubstance":false,"minimumStockLevel":50}'
curl "http://localhost:8000/api/v1/drugs?search=amox" -H "Authorization: Bearer $TOKEN"
curl http://localhost:8000/api/v1/drugs/categories -H "Authorization: Bearer $TOKEN"
curl -X PATCH http://localhost:8000/api/v1/drugs/$DRUG_ID -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"minimumStockLevel":100}'

# Inventory
curl "http://localhost:8000/api/v1/inventory?lowStock=true" -H "Authorization: Bearer $TOKEN"
curl -X POST http://localhost:8000/api/v1/inventory/receive -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"drugId":"'$DRUG_ID'","quantity":200,"reason":"Monthly delivery","batchNumber":"BATCH-2027-001"}'
curl -X POST http://localhost:8000/api/v1/inventory/adjust -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"drugId":"'$DRUG_ID'","movementType":"EXPIRED","quantity":-12,"reason":"Batch expired"}'
curl "http://localhost:8000/api/v1/inventory/$DRUG_ID/movements?type=RECEIVED" -H "Authorization: Bearer $TOKEN"

# Prescriptions (dispense: PHARMACY only)
curl "http://localhost:8000/api/v1/prescriptions?status=PENDING" -H "Authorization: Bearer $TOKEN"
curl http://localhost:8000/api/v1/prescriptions/$RX_ID -H "Authorization: Bearer $TOKEN"
curl -X POST http://localhost:8000/api/v1/prescriptions/$RX_ID/dispense -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"items":[{"drugId":"'$DRUG_ID'","quantityDispensed":30,"batchNumber":"BATCH-2027-001"}]}'
curl -X POST http://localhost:8000/api/v1/prescriptions/$RX_ID/cancel -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"reason":"Prescriber withdrew the prescription"}'

# Event intake (service-to-service, direct to the service; the gateway does not route /internal)
curl -X POST http://localhost:3005/api/v1/internal/events -H "X-Internal-Token: $INTERNAL_SERVICE_TOKEN" -H "X-Service-Name: clinical-svc" \
  -H "Content-Type: application/json" -d @prescription-created.json
```
