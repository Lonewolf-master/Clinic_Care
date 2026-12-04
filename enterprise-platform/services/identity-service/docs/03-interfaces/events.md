# Domain Events — Module M9 (`identity-svc`)

Follows `SRS-INT-25`–`29` (unique versioned `eventType`, minimal PHI, at-least-once delivery, idempotent consumers via `processed_events`, dead-letter store + Admin alert). Transport technology is governed by `OD-08` (in-process/HTTP prototype vs Redis/RabbitMQ).

---

## 1. Events Consumed by `identity-svc` (Audit Ingestion)

| Event Type | Producers | Payload | Action |
|---|---|---|---|
| **`audit.recorded.v1`** *(or module-specific events)* | All ClinicCare microservices (`M1`–`M8`, `M10`, `SYN`) | `eventId`, `timestamp`, `userId`, `role`, `action`, `resourceType`, `resourceId`, `sourceIp`, `outcome`, `details` (PHI-free), `correlationId` | Idempotency check in `processed_events` → insert immutable row into `identity_svc.audit_logs`. |
| **`sync.conflict.detected.v1`** (`SRS-INT-42`) | Sync Service (`M10 SYN`) | `eventId`, `userId`, `resourceType`, `resourceId`, local & server versions (sanitized), `correlationId` | Record sync conflict in `audit_logs`. |

---

## 2. Events Published by `identity-svc`

| Event Type | Trigger | Consumers | Payload |
|---|---|---|---|
| **`identity.user.created.v1`** | Admin creates user | Reporting / Patient Svc (if linked) | `userId`, `role`, `isActive`, `createdAt` *(no password/secret)* |
| **`identity.user.updated.v1`** | Role change / deactivation | API Gateway / Services (cache invalidation) | `userId`, `role`, `isActive`, `updatedAt` |
| **`identity.account.locked.v1`** | 5th failed login (`SRS-BRL-09`) | Notification / Admin Alerting | `userId`, `username`, `lockedAt`, `sourceIp` |
| **`identity.mfa.otp_requested.v1`** | Admin login *(only if SMS OTP selected in `OD-02`)* | Notification Service (`M10`) | `userId`, `phone` (if configured), `otpCode` |
