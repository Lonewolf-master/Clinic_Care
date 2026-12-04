import { recordAudit } from '../audit/records.js';
import { generateTemporaryPassword, hashPassword, passwordProblem } from '../auth/passwords.js';
import { revokeAllSessions } from '../auth/session.js';
import { ROLES } from '../auth/tokens.js';
import { withTransaction } from '../db/pool.js';
import { AppError, FieldErrors, duplicate, forbidden, notFound } from '../http/errors.js';
import { emailProblem, isNonEmptyString, isUuid, pagination, queryBoolean } from '../http/validate.js';
import { toUser } from './model.js';

const USERNAME = /^[a-z0-9_]{4,50}$/;
const UNIQUE_VIOLATION = '23505';

/** Serialises changes that could remove the last active Admin (two Admins demoting each other at once). */
const lockAdminSet = (client) => client.query(`SELECT pg_advisory_xact_lock(hashtextextended('identity-admin-set', 0))`);

async function otherActiveAdmins(client, userId) {
  const { rows: [r] } = await client.query(
    `SELECT count(*)::int AS n FROM users WHERE role = 'ADMIN' AND is_active AND user_id <> $1`, [userId],
  );
  return r.n;
}

async function lockUser(client, id) {
  if (!isUuid(id)) throw notFound();
  const { rows: [row] } = await client.query('SELECT * FROM users WHERE user_id = $1 FOR UPDATE', [id]);
  if (!row) throw notFound();
  return row;
}

function checkFullName(v, e) {
  if (!isNonEmptyString(v)) e.add('fullName', 'REQUIRED');
  else if (v.trim().length > 200) e.add('fullName', 'TOO_LONG');
}

/** GET /api/v1/users — FR-IDN-06. Filters: role, isActive, isLocked, q (username / full name). */
export async function listUsers({ pool }, query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination(query, e);
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };

  if (query.role !== undefined) {
    if (ROLES.includes(query.role)) add('role = ?', query.role);
    else e.add('role', 'INVALID_ROLE');
  }
  const isActive = queryBoolean(query.isActive, 'isActive', e);
  if (isActive !== undefined) add('is_active = ?', isActive);
  const isLocked = queryBoolean(query.isLocked, 'isLocked', e);
  if (isLocked !== undefined) where.push(isLocked ? 'locked_at IS NOT NULL' : 'locked_at IS NULL');
  if (query.q !== undefined) {
    if (typeof query.q !== 'string' || query.q.length > 100) e.add('q', 'INVALID_VALUE');
    else if (query.q.trim()) add(`(username ILIKE ? OR full_name ILIKE $${params.length + 1})`, `%${query.q.trim().replace(/[\\%_]/g, '\\$&')}%`);
  }
  e.throwIfAny();

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { rows: [{ total }] } = await pool.query(`SELECT count(*)::int AS total FROM users ${clause}`, params);
  const { rows } = await pool.query(
    `SELECT * FROM users ${clause} ORDER BY username LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { items: rows.map(toUser), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

/** GET /api/v1/users/{id} — Admin, or a sibling service checking a user's role and status (§6.2). */
export async function getUser({ pool }, id) {
  if (!isUuid(id)) throw notFound();
  const { rows: [row] } = await pool.query('SELECT * FROM users WHERE user_id = $1', [id]);
  if (!row) throw notFound();
  return toUser(row);
}

/**
 * POST /api/v1/users — FR-IDN-06, SRS-SEC-09. Every new account must change its password at first
 * login. If the Admin gives no password, a one-time temporary password is generated and returned
 * once (it is never stored in clear or logged). ADMIN accounts are flagged for MFA (FR-IDN-04).
 */
export async function createUser({ pool, config }, body, audit) {
  const e = new FieldErrors();
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!username) e.add('username', 'REQUIRED');
  else if (!USERNAME.test(username)) e.add('username', 'USERNAME_FORMAT');
  checkFullName(body?.fullName, e);
  if (!ROLES.includes(body?.role)) e.add('role', body?.role === undefined ? 'REQUIRED' : 'INVALID_ROLE');
  const emailIssue = emailProblem(body?.email);
  if (emailIssue) e.add('email', emailIssue);
  const given = body?.password;
  if (given !== undefined && given !== null) {
    const problem = typeof given === 'string' ? passwordProblem(given) : 'PASSWORD_RULES';
    if (problem) e.add('password', problem);
  }
  e.throwIfAny();

  const temporaryPassword = given ? null : generateTemporaryPassword();
  const hash = await hashPassword(given || temporaryPassword, config.bcryptCost);
  try {
    const user = await withTransaction(pool, async (client) => {
      const { rows: [row] } = await client.query(
        `INSERT INTO users (username, password_hash, role, full_name, email, mfa_enabled, must_change_password, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7) RETURNING *`,
        [username, hash, body.role, body.fullName.trim(), body.email || null, body.role === 'ADMIN', audit.actorId],
      );
      await recordAudit(client, {
        ...audit, action: 'USER_CREATED', resourceType: 'USER', resourceId: row.user_id,
        details: { username: row.username, role: row.role, passwordGenerated: Boolean(temporaryPassword) },
      });
      return row;
    });
    return { user: toUser(user), temporaryPassword };
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw duplicate('DUPLICATE_USERNAME');
    throw err;
  }
}

/**
 * PUT /api/v1/users/{id} — FR-IDN-06. Any of role, fullName, email, isActive. A role change or a
 * deactivation revokes every session (the next request with an old access token is refused too,
 * because authenticate() reads the stored state). Admins cannot deactivate or demote themselves,
 * and the last active Admin cannot be removed.
 */
export async function updateUser({ pool }, id, body, actor, audit) {
  const e = new FieldErrors();
  const has = (k) => body && Object.prototype.hasOwnProperty.call(body, k);
  if (!['role', 'fullName', 'email', 'isActive'].some(has)) e.add('body', 'NOTHING_TO_UPDATE');
  if (has('role') && !ROLES.includes(body.role)) e.add('role', 'INVALID_ROLE');
  if (has('fullName')) checkFullName(body.fullName, e);
  if (has('email')) { const p = emailProblem(body.email); if (p) e.add('email', p); }
  if (has('isActive') && typeof body.isActive !== 'boolean') e.add('isActive', 'INVALID_BOOLEAN');
  e.throwIfAny();

  return withTransaction(pool, async (client) => {
    await lockAdminSet(client);
    const before = await lockUser(client, id);
    const role = has('role') ? body.role : before.role;
    const isActive = has('isActive') ? body.isActive : before.is_active;
    const roleChanged = role !== before.role;
    const deactivated = before.is_active && !isActive;
    const leavesAdmins = before.role === 'ADMIN' && before.is_active && (role !== 'ADMIN' || !isActive);

    if (id === actor.userId && (roleChanged || deactivated)) throw forbidden('SELF_CHANGE_FORBIDDEN');
    if (leavesAdmins && (await otherActiveAdmins(client, id)) === 0) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: has('role') ? 'role' : 'isActive', messageKey: 'LAST_ADMIN' }]);
    }

    const { rows: [after] } = await client.query(
      `UPDATE users SET role = $2::user_role, full_name = $3, email = $4, is_active = $5,
              mfa_enabled = CASE WHEN $2::user_role = 'ADMIN' THEN TRUE ELSE mfa_enabled END
        WHERE user_id = $1 RETURNING *`,
      [id, role, has('fullName') ? body.fullName.trim() : before.full_name, has('email') ? body.email || null : before.email, isActive],
    );
    const revoked = roleChanged || deactivated ? await revokeAllSessions(client, id, deactivated ? 'DEACTIVATED' : 'ROLE_CHANGED') : 0;
    const base = { ...audit, resourceType: 'USER', resourceId: id };
    if (roleChanged) await recordAudit(client, { ...base, action: 'ROLE_CHANGED', details: { from: before.role, to: role, revokedSessions: revoked } });
    if (deactivated) await recordAudit(client, { ...base, action: 'USER_DEACTIVATED', details: { revokedSessions: revoked } });
    const other = ['fullName', 'email'].filter(has).concat(!before.is_active && isActive ? ['isActive'] : []);
    if (other.length) await recordAudit(client, { ...base, action: 'USER_UPDATED', details: { fields: other } });
    return toUser(after);
  });
}

/** POST /api/v1/users/{id}/unlock — FR-IDN-05. A reason is mandatory and goes into the audit entry. */
export async function unlockUser({ pool }, id, body, audit) {
  const e = new FieldErrors();
  if (!isNonEmptyString(body?.reason)) e.add('reason', 'REQUIRED');
  else if (body.reason.trim().length > 500) e.add('reason', 'TOO_LONG');
  e.throwIfAny();

  return withTransaction(pool, async (client) => {
    const before = await lockUser(client, id);
    const { rows: [after] } = await client.query(
      'UPDATE users SET failed_login_count = 0, locked_at = NULL WHERE user_id = $1 RETURNING *', [id],
    );
    await recordAudit(client, {
      ...audit, action: 'ACCOUNT_UNLOCKED', resourceType: 'USER', resourceId: id,
      details: { reason: body.reason.trim(), wasLocked: before.locked_at !== null, failedLoginCount: before.failed_login_count },
    });
    return toUser(after);
  });
}

/**
 * POST /api/v1/users/{id}/reset-mfa — FR-IDN-04. Clears a lost or compromised authenticator so the
 * user enrols again at next login; revokes every session. Not for the caller's own account.
 */
export async function resetMfa({ pool }, id, actor, audit) {
  if (id === actor.userId) throw forbidden('SELF_CHANGE_FORBIDDEN');
  return withTransaction(pool, async (client) => {
    const before = await lockUser(client, id);
    const { rows: [after] } = await client.query(
      'UPDATE users SET mfa_secret_encrypted = NULL, mfa_enrolled_at = NULL, mfa_last_step = NULL WHERE user_id = $1 RETURNING *', [id],
    );
    const revoked = await revokeAllSessions(client, id, 'MFA_RESET');
    await recordAudit(client, {
      ...audit, action: 'MFA_RESET_BY_ADMIN', resourceType: 'USER', resourceId: id,
      details: { wasEnrolled: before.mfa_enrolled_at !== null, revokedSessions: revoked },
    });
    return toUser(after);
  });
}

/**
 * POST /api/v1/users/{id}/reset-password — SRS-SEC-09. Sets a one-time temporary password,
 * forces a change at next login and revokes every session. The password is returned once.
 * Does not unlock the account (unlocking needs a reason, FR-IDN-05). Not for the caller's own account.
 */
export async function resetPassword({ pool, config }, id, actor, audit) {
  if (id === actor.userId) throw forbidden('SELF_CHANGE_FORBIDDEN');
  const temporaryPassword = generateTemporaryPassword();
  const hash = await hashPassword(temporaryPassword, config.bcryptCost);
  return withTransaction(pool, async (client) => {
    await lockUser(client, id);
    const { rows: [after] } = await client.query(
      'UPDATE users SET password_hash = $2, must_change_password = TRUE WHERE user_id = $1 RETURNING *', [id, hash],
    );
    const revoked = await revokeAllSessions(client, id, 'PASSWORD_RESET');
    await recordAudit(client, {
      ...audit, action: 'PASSWORD_RESET_BY_ADMIN', resourceType: 'USER', resourceId: id, details: { revokedSessions: revoked },
    });
    return { user: toUser(after), temporaryPassword };
  });
}
