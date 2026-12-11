// WHAT: Session management (FR-ADM-02/06): list and revoke refresh sessions for the caller's own
// account or, for an Admin, any account. Access tokens are short-lived and verify statelessly;
// the revocable session is the refresh-token chain.
// COVERS: session inventory and revocation with auditing
// USES: auth/session (revokeAllSessions), audit records, http errors, db pool
import { recordAudit } from '../audit/records.js';
import { revokeAllSessions } from '../auth/session.js';
import { withTransaction } from '../db/pool.js';
import { forbidden, notFound } from '../http/errors.js';
import { isUuid } from '../http/validate.js';

const toSession = (row) => ({
  sessionId: row.token_id,
  activeRole: row.active_role,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  lastUsedAt: row.last_used_at ?? row.created_at,
  status: row.revoked_at ? 'REVOKED' : (row.expires_at <= new Date() ? 'EXPIRED' : 'ACTIVE'),
  revokeReason: row.revoke_reason,
});

const requireAccess = (userId, actor) => {
  if (userId !== actor.userId && actor.role !== 'ADMIN') throw forbidden();
};

/** GET /api/v1/security/sessions?userId= — defaults to the caller; other accounts need Admin. */
export async function listSessions(db, query, actor) {
  const userId = typeof query?.userId === 'string' && query.userId ? query.userId : actor.userId;
  requireAccess(userId, actor);
  if (!isUuid(userId)) throw notFound();
  const { rows } = await db.query(
    `SELECT token_id, active_role, created_at, expires_at, last_used_at, revoked_at, revoke_reason
       FROM refresh_tokens WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId],
  );
  return { userId, items: rows.map(toSession) };
}

/** DELETE /api/v1/security/sessions/{id} — revokes one active session (owner or Admin). */
export async function revokeSession(db, id, actor, audit) {
  if (!isUuid(id)) throw notFound();
  return withTransaction(db, async (client) => {
    const { rows: [row] } = await client.query('SELECT * FROM refresh_tokens WHERE token_id = $1 FOR UPDATE', [id]);
    if (!row || row.revoked_at) throw notFound();
    requireAccess(row.user_id, actor);
    const reason = row.user_id === actor.userId ? 'SELF_REVOKED' : 'ADMIN_REVOKED';
    await client.query('UPDATE refresh_tokens SET revoked_at = NOW(), revoke_reason = $2 WHERE token_id = $1', [id, reason]);
    await recordAudit(client, {
      ...audit, action: 'SESSION_REVOKED', resourceType: 'SESSION', resourceId: row.user_id,
      details: { sessionId: id, reason },
    });
    return { sessionId: id, revoked: true };
  });
}

/** DELETE /api/v1/security/sessions?userId= — revokes every active session of one account. */
export async function revokeUserSessions(db, userId, actor, audit) {
  const target = typeof userId === 'string' && userId ? userId : actor.userId;
  requireAccess(target, actor);
  if (!isUuid(target)) throw notFound();
  return withTransaction(db, async (client) => {
    const reason = target === actor.userId ? 'SELF_REVOKED' : 'ADMIN_REVOKED';
    const revokedSessions = await revokeAllSessions(client, target, reason);
    await recordAudit(client, {
      ...audit, action: 'SESSIONS_REVOKED', resourceType: 'SESSION', resourceId: target,
      details: { revokedSessions, reason },
    });
    return { userId: target, revokedSessions };
  });
}
