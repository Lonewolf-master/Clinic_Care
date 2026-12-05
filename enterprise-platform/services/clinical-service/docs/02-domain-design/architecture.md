# Architecture — Clinical/EMR Service (M3)

> Source: SRS §4.3, §7 (Interface Requirements), SRS-INT-21..29

---

## Service Position in the System

```
Android Tablet (Doctor/Nurse)
        │  REST/HTTPS
        ▼
┌───────────────────────┐
│  Clinical/EMR Service │  ← M3 (this service)
│  Node.js ≥ 18 LTS     │
│  clinical_db (PG)     │
└───────────┬───────────┘
            │  Events (async, at-least-once)
     ┌──────┴──────────────────────────────┐
     │                                     │
     ▼                                     ▼
┌──────────────────┐           ┌──────────────────┐
│  Pharmacy Service│           │  Laboratory Svc  │
│  (M5)            │           │  (M4)            │
└──────────────────┘           └────────┬─────────┘
                                        │  lab.result.validated.v1
                                        ▼
                               ┌──────────────────┐
                               │ Notification Svc │
                               │  → Doctor alert  │
                               └──────────────────┘

Additional read dependencies (not event-driven):
  Patient Service ← queried on encounter creation (SRS-BRL-02)
  Appointment Service ← optional link at creation
```

---

## Communication Patterns

| Pattern | Used for |
|---|---|
| Synchronous REST (HTTPS) | Client → Clinical/EMR Service for all CRUD operations |
| Async events (event bus) | Clinical → Pharmacy (`prescription.created.v1`) |
| Async events (event bus) | Clinical → Laboratory (`lab.request.created.v1`) |
| Async events (event bus, consumed) | Laboratory → Notification → Doctor alert (`lab.result.validated.v1`) |
| Synchronous REST | Clinical → Patient Service (validate active patient) |

Rules:
- SRS-INT-21: Synchronous REST for client-to-service calls.
- SRS-INT-22: Async events for service-to-service notifications.
- SRS-INT-23: Services do NOT access each other's databases directly.
- SRS-INT-24: All inter-service calls carry a `X-Correlation-ID` header.

---

## Internal Architecture

```
┌────────────────────────────────────────────┐
│          Clinical/EMR Service              │
│                                            │
│  ┌──────────────────────────────────────┐  │
│  │  REST API Layer (Express / Fastify)  │  │
│  │  Route: /api/v1/encounters           │  │
│  └───────────────┬──────────────────────┘  │
│                  │                         │
│  ┌───────────────▼──────────────────────┐  │
│  │  Service / Domain Logic              │  │
│  │  - Encounter management              │  │
│  │  - SOAP note validation              │  │
│  │  - Finalisation rules                │  │
│  │  - ICD-10 search (bundled catalogue) │  │
│  │  - Conflict resolution (offline sync)│  │
│  └──────┬────────────────────┬──────────┘  │
│         │                    │             │
│  ┌──────▼──────┐    ┌────────▼──────────┐  │
│  │  Data Layer │    │  Event Publisher  │  │
│  │  (PostgreSQL│    │  prescription.    │  │
│  │  clinical_db│    │  created.v1,      │  │
│  │  )          │    │  lab.request.     │  │
│  └─────────────┘    │  created.v1       │  │
│                     └───────────────────┘  │
└────────────────────────────────────────────┘
```

---

## Technology Stack

| Component | Technology |
|---|---|
| Runtime | Node.js ≥ 18 LTS |
| API framework | Express.js or Fastify (team choice) |
| Database | PostgreSQL — schema `clinical_db` |
| ORM / query builder | Knex.js or TypeORM (team choice) |
| Offline (Android) | SQLite + SQLCipher (AES-256) |
| Event bus | Internal async message bus |
| Auth | JWT bearer tokens (SRS-INT-12) |
| ICD-10 catalogue | Bundled JSON/SQLite (no internet) |
| Process manager | PM2 |
| Migration tool | Flyway |
| Test framework | Jest (unit + integration) |

---

## Deployment

- On-premises server only (SRS-CON-01).
- Single Node.js process managed by PM2.
- PostgreSQL co-located on the same server.
- Android tablets connect over local WiFi (SRS-CON-01).
- No external network required for clinical operations.
