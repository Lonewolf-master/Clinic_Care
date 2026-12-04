/**
 * Append-only audit writer (FR-IDN-03, SRS-SEC-10). `db` is a pool or a transaction client:
 * pass the transaction client when the entry must commit together with the change, or the pool
 * when it must survive a failed request (e.g. a rejected login).
 * `details` must never hold PHI, passwords, tokens or secrets.
 */
export const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';
export const SYSTEM_ROLE = 'SYSTEM';
export const UNKNOWN_ROLE = 'UNKNOWN';

export async function recordAudit(db, {
  actorId = SYSTEM_USER_ID, actorRole = SYSTEM_ROLE, action, resourceType, resourceId = null,
  outcome = 'SUCCESS', details = null, sourceIp, correlationId = null,
}) {
  await db.query(
    `INSERT INTO audit_logs (user_id, role, action, resource_type, resource_id, source_ip, outcome, details, correlation_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [actorId, actorRole, action, resourceType, resourceId, String(sourceIp || 'unknown').slice(0, 45), outcome,
      details === null ? null : JSON.stringify(details), correlationId],
  );
}

/** Audit context of the current request: who, from where, which correlation id. */
export function auditContext(req) {
  return {
    actorId: req.user?.userId,
    actorRole: req.user?.role ?? undefined,
    sourceIp: req.ip,
    correlationId: req.id,
  };
}
