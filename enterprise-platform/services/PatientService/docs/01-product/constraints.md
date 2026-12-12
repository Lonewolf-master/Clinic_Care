# Constraints

## Runtime and infrastructure

- Node.js 22 or newer; Express 4; PostgreSQL 16 is used by the local Compose setup.
- The service defaults to port `8002`. Database driver is `pg` by default, with an optional Neon adapter.
- Migrations create `patient_svc` and `patient_auth_svc` schemas and do not provision least-privilege production roles.
- Default photo storage is local disk; production storage durability and sharing need deployment-specific configuration.

## Product and data

- Patient name fields and identification/contact data are constrained by schema and validators; see [data model](../02-domain-design/data-model.md).
- Village/neighbourhood maximum is 200 characters pending approval. DOB/sex cannot be edited through the current update APIs.
- Primary phone uniqueness is not enforced for patient records, but portal account phone uniqueness is enforced.
- Maximum allowed age defaults to 150 years pending product-owner confirmation.
- Deactivation is supported; merge/link, reactivation, and permanent deletion are not.

## External service and experience

- Downstream history is read through an adapter stub. Partial availability is reported but category-level paging is not provided.
- OTP notification is not integrated with a real SMS provider.
- Outbox delivery uses HTTP as an interim transport; PatientService has no approved consumer mappings, so emitted events are marked `UNROUTED`. Asynchronous broker selection remains open.
- The service returns barcode data, not a printable card or barcode image.
- Offline sync accepts server-side batches only; no offline client application/storage is included.
- EJS pages are served by this service, differing from the separated React app layout proposed by the broader technical specification.

## Security and operations

- Production requires distinct, strong staff JWT, patient JWT, and OTP HMAC secrets; each must contain at least 32 bytes.
- Integration tests are intended for a dedicated PostgreSQL database whose name ends in `_test`. Never point them at production.
- Performance results depend on representative data, database resources, and environment; the repository test alone does not establish a production SLA.
