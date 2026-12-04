# Architecture

```mermaid
flowchart LR
  Sources[Patient / Clinical / Lab / Pharmacy / Billing events]
  Sources -. broker OD-08 and contracts missing .-> Adapter[Future transport adapter]
  Adapter -. not wired .-> Subscriber[Broker-neutral subscriber]
  Subscriber --> Service[Reporting application service]
  Service --> Repo[Reporting repository]
  Repo --> DB[(Reporting-owned PostgreSQL read model)]
  Client[Gateway / authorized report client] --> API[Express API + JWT]
  API --> Controller[Report controller]
  Controller --> Service
  Service --> Export[CSV / PDF / XLSX renderer]
  Export --> Audit[Append-only export audit]
  Audit --> DB
```

HTTP flow is Route → authentication/authorization and validator → controller → report application service → repository → Reporting-owned PostgreSQL. Event application is a separate internal application-service entry point and is not exposed as an unauthenticated route or connected to a broker.

Reports read only local projections and write immutable local generation/export audit rows. Projection facts are written only by internal event handlers. No source-service database is read or changed. JWT verifies against configured JWKS/issuer/audience; local route and service checks use configured roles. The Gateway is not wired in this increment.
