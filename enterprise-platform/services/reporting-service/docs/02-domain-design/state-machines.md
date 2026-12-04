# State and projection lifecycle

Reporting facts are append-only projections, not source-of-truth records.

| Event state | Action | Result |
|---|---|---|
| Event ID absent | Validate and transactionally insert inbox + fact | Committed projection |
| Event ID already present, hash identical | Return idempotent replay | No fact increment |
| Event ID already present, hash different | Reject conflict | No mutation |
| Projection insert fails | Roll back inbox and fact together | Adapter may retry under approved delivery policy |
| Event type/schema unsupported | Reject before persistence | No success-shaped fallback |
| Report export successfully rendered | Append export audit record, then return file | Audit record is immutable |
| Report query successfully completed | Append report-generation audit record, then return aggregate | Audit record is immutable |
| Export render fails | Return error; no successful export audit is asserted | Client can retry after correction |

The repository does not update/replace source facts. Correction, retraction, out-of-order resolution, replay/rebuild, retention, and schema evolution policies are not defined by the source and remain open. No event watermark is used to infer current queue or inventory state.
