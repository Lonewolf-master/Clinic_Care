# Audit and Observability — M5 Pharmacy and Inventory Management

---

## Audit Requirements

| Reference | Requirement |
|-----------|-------------|
| SRS-AUD-01 | All clinical and financial operations must be logged to an immutable audit trail |
| SRS-ERR-08 | Credentials, JWT, and PHI SHALL NEVER appear in logs |
| SRS-SEC-12 | PHI SHALL NEVER appear in error responses |

---

## Audit Events

All state-changing pharmacy operations emit an audit event. PHI field values are excluded from audit log payloads.

| Event | Trigger | PHI Risk | Logged |
|-------|---------|----------|--------|
| `pharmacy.drug.dispensed` | Dispense action | prescriptionId (non-PHI UUID only) | ✓ |
| `pharmacy.stock.received` | Stock receipt | None | ✓ |
| `pharmacy.stock.adjusted` | Stock adjustment | None | ✓ |
| `pharmacy.drug.created` | New drug added | None | ✓ |
| `pharmacy.drug.deactivated` | Drug deactivated | None | ✓ |
| `pharmacy.drug.threshold_updated` | Min stock level changed | None | ✓ |

### Audit Entry Schema

```json
{
  "auditId": "uuid",
  "eventType": "pharmacy.drug.dispensed",
  "timestamp": "ISO 8601 UTC",
  "userId": "uuid",
  "resourceType": "prescription",
  "resourceId": "uuid",
  "action": "DISPENSE",
  "metadata": {
    "drugId": "uuid",
    "quantityDispensed": 30,
    "stockBefore": 50,
    "stockAfter": 20,
    "prescriptionStatus": "DISPENSED"
  }
}
```

**Explicitly excluded from all audit entries:** `patientId`, `patientName`, `items` content (drug name in metadata is acceptable; patient data is not).

---

## Application Logging

### Log Levels

| Level | Usage |
|-------|-------|
| ERROR | Unhandled exceptions, DB failures, event bus failures |
| WARN | Business rule rejections (zero stock, invalid status), retried operations |
| INFO | Dispense operations, stock receipts, drug catalogue changes |
| DEBUG | Event processing, DB query plans (not in production) |

### Structured Log Format

```json
{
  "timestamp": "ISO 8601",
  "level": "INFO",
  "service": "pharmacy-service",
  "traceId": "uuid",
  "userId": "uuid",
  "action": "DISPENSE_PRESCRIPTION",
  "prescriptionId": "uuid",
  "drugId": "uuid",
  "result": "SUCCESS",
  "durationMs": 45
}
```

### Log Scrubbing Rules (SRS-ERR-08)

Fields that MUST be redacted before writing to log sink:

| Field | Replacement |
|-------|------------|
| `patientId` | `[REDACTED]` |
| `patientName` | `[REDACTED]` |
| `prescription.items` | `[REDACTED]` |
| `Authorization` header | `[REDACTED]` |
| Any field named `password`, `secret`, `token`, `credential` | `[REDACTED]` |

---

## Metrics

The Pharmacy Service exposes the following metrics for monitoring (NFR-PERF-01):

| Metric | Type | Description |
|--------|------|-------------|
| `pharmacy_dispense_total` | Counter | Total dispense requests (labels: status=success/failed/partial) |
| `pharmacy_dispense_duration_ms` | Histogram | Dispense operation latency |
| `pharmacy_stock_level` | Gauge | Current stock per drugId |
| `pharmacy_low_stock_alerts_total` | Counter | Low-stock alerts triggered |
| `pharmacy_event_consumer_lag` | Gauge | Event bus consumer lag |
| `pharmacy_api_requests_total` | Counter | API requests (labels: endpoint, method, status) |
| `pharmacy_api_duration_ms` | Histogram | API request latency per endpoint |

**Performance target (NFR-PERF-01):** API response ≤ 2 seconds under 20 concurrent users. Alert threshold: p95 latency > 1.5s.

---

## Health Check Endpoints

```
GET /health/live
  Response: 200 { "status": "UP" }
  Purpose: Liveness check — confirms service process is running

GET /health/ready
  Response: 200 { "status": "READY", "checks": { "db": "UP", "eventBus": "UP" } }
  Purpose: Readiness check — confirms DB and event bus connectivity
  Response 503 when any check fails
```

---

## Tracing

All requests include a `traceId` propagated from the API gateway. Inter-service events carry the same `traceId` to enable distributed trace correlation.

```
API request → traceId generated at gateway
           → passed as X-Trace-ID header to Pharmacy Service
           → included in all log entries for that request
           → included in published events (metadata.traceId)
           → audit entries reference traceId for correlation
```

---

## Alerting Rules

| Alert | Condition | Severity |
|-------|-----------|----------|
| High dispense failure rate | Error rate > 5% over 5 min | CRITICAL |
| API latency degradation | p95 > 1.5s over 5 min | WARNING |
| Event consumer lag | Lag > 100 messages | WARNING |
| Low stock drug count | ≥ 1 drug below minimum threshold | INFO (also in-app to PHARMACY/ADMIN) |
| DB connection failure | Health check `/health/ready` returns 503 | CRITICAL |
