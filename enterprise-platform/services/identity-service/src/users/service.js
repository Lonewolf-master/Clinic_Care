import { recordAudit } from '../audit/records.js';
import { generateTemporaryPassword, hashPassword } from '../auth/passwords.js';
import { revokeAllSessions } from '../auth/session.js';
import { ROLES } from '../auth/tokens.js';
import { withTransaction } from '../db/pool.js';
import { AppError, FieldErrors, duplicate, forbidden, notFound } from '../http/errors.js';
import { emailProblem, isNonEmptyString, isUuid, pagination, phoneProblem, queryBoolean } from '../http/validate.js';
import {
  describePermissions,
  effectivePermissions,
  highRiskGrants,
  listRoleProfiles,
  mayGrantHighRisk,
  resolveProfiles,
  validateProfileSelection,
} from '../permissions/catalog.js';
import {
  auditInvitationDelivery,
  deliverInvitation,
  invitationResponse,
  invitationUrl,
  newInvitation,
  persistInvitation,
} from './invitations.js';
import { toUser } from './model.js';

const USERNAME = /^[a-z0-9_]{4,50}$/;
const UNIQUE_VIOLATION = '23505';
const USER_WITH_INVITATION = `SELECT u.*,
       i.expires_at AS invitation_expires_at,
       i.consumed_at AS invitation_consumed_at,
       i.revoked_at AS invitation_revoked_at,
       i.delivery_channel AS invitation_delivery_channel
  FROM users u
  LEFT JOIN LATERAL (
    SELECT expires_at, consumed_at, revoked_at, delivery_channel
      FROM user_invitations
     WHERE user_id = u.user_id
     ORDER BY created_at DESC
     LIMIT 1
  ) i ON TRUE`;

/** Serialises changes that could remove the last active Admin (two Admins demoting each other at once). */
const lockAdminSet = (client) => client.query(`SELECT pg_advisory_xact_lock(hashtextextended('identity-admin-set', 0))`);

async function otherActiveAdmins(client, userId) {
  const { rows: [r] } = await client.query(
    `SELECT count(*)::int AS n FROM users WHERE roles @> ARRAY['ADMIN']::text[] AND is_active AND user_id <> $1`, [userId],
  );
  return r.n;
}

async function lockUser(client, id) {
  if (!isUuid(id)) throw notFound();
  const { rows: [row] } = await client.query(`${USER_WITH_INVITATION} WHERE u.user_id = $1 FOR UPDATE OF u`, [id]);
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
    if (ROLES.includes(query.role)) add('? = ANY(roles)', query.role);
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
    `${USER_WITH_INVITATION} ${clause} ORDER BY u.username LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { items: rows.map(toUser), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

/** GET /api/v1/users/{id} — Admin, or a sibling service checking a user's role and status (§6.2). */
export async function getUser({ pool }, id) {
  if (!isUuid(id)) throw notFound();
  const { rows: [row] } = await pool.query(`${USER_WITH_INVITATION} WHERE u.user_id = $1`, [id]);
  if (!row) throw notFound();
  return toUser(row);
}

/**
 * Grant lists are sets: stored order depends on how they were written (profile order, migration backfill), so an
 * order-only difference is not an access change and must not block a self-edit or revoke sessions.
 */
const sameCodes = (a, b) => a.length === b.length && [...a].sort().join(',') === [...b].sort().join(',');

/** GET /api/v1/permissions — exposes only the existing actions available to selected profiles. */
export function listPermissions(_deps, profiles = []) {
  const selected = Array.isArray(profiles) ? profiles : String(profiles || '').split(',').filter(Boolean);
  const profileProblem = selected.length ? validateProfileSelection(selected, []) : null;
  if (profileProblem) {
    throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: profileProblem.field, messageKey: profileProblem.reason }]);
  }
  const roleProfiles = resolveProfiles(selected);
  return {
    availableProfiles: listRoleProfiles(),
    profiles: selected,
    roles: roleProfiles.roles,
    items: describePermissions(selected).map((permission) => ({ ...permission, denied: false })),
  };
}

/**
 * POST /api/v1/users — FR-IDN-06. Creates an inactive account and issues a single-use,
 * fixed-24-hour activation invitation. Plaintext invitation tokens are never persisted or audited.
 * High-risk grants (Scenario F): creating an account with privilege-management powers requires the
 * acting administrator to hold IDENTITY_GRANT_HIGH_RISK.
 */
export async function createUser({ pool, config }, body, audit, actor) {
  const e = new FieldErrors();
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!username) e.add('username', 'REQUIRED');
  else if (!USERNAME.test(username)) e.add('username', 'USERNAME_FORMAT');
  checkFullName(body?.fullName, e);
  let profiles = Array.isArray(body?.profiles)
    ? body.profiles
    : (Array.isArray(body?.roles) ? body.roles : (body?.role ? [body.role] : []));
  if (body?.profiles !== undefined && !Array.isArray(body.profiles)) e.add('profiles', 'INVALID_PROFILE');
  if (body?.roles !== undefined && !Array.isArray(body.roles)) e.add('roles', 'INVALID_ROLE');
  const legacySelectionIsInvalid = body?.profiles === undefined
    && ((!Array.isArray(profiles)) || profiles.some((profile) => !ROLES.includes(profile)));
  if (legacySelectionIsInvalid && body?.role !== undefined && !ROLES.includes(body.role)) e.add('role', 'INVALID_ROLE');
  else if (legacySelectionIsInvalid && body?.roles !== undefined) e.add('roles', 'INVALID_ROLE');
  if (legacySelectionIsInvalid) profiles = [];
  const { roles } = resolveProfiles(Array.isArray(profiles) ? profiles : []);
  const role = body?.activeRole ?? body?.role ?? roles[0];
  if (body?.role !== undefined && !ROLES.includes(body.role)
    && (body?.profiles !== undefined || body?.roles !== undefined)) e.add('role', 'INVALID_ROLE');
  if (body?.activeRole !== undefined && !ROLES.includes(body.activeRole)) e.add('activeRole', 'INVALID_ROLE');
  if (role && !roles.includes(role) && !(body?.role !== undefined && !ROLES.includes(body.role))) {
    e.add(body?.activeRole !== undefined ? 'activeRole' : 'role', 'ROLE_NOT_SELECTED');
  }
  if (Array.isArray(body?.roles) && !legacySelectionIsInvalid && body.roles.some((item) => !ROLES.includes(item))) {
    e.add('roles', 'INVALID_ROLE');
  }
  const emailIssue = emailProblem(body?.email);
  if (emailIssue) e.add('email', emailIssue);
  const phoneIssue = phoneProblem(body?.phone);
  if (phoneIssue) e.add('phone', phoneIssue);
  if (!body?.phone) e.add('phone', 'REQUIRED');
  const deliveryChannel = body?.deliveryChannel;
  if (!['EMAIL', 'SMS'].includes(deliveryChannel)) e.add('deliveryChannel', 'INVALID_VALUE');
  if (deliveryChannel === 'EMAIL' && !body?.email) e.add('email', 'REQUIRED');
  if (deliveryChannel === 'SMS' && !body?.phone) e.add('phone', 'REQUIRED');
  if (body?.deniedPermissions !== undefined && !Array.isArray(body.deniedPermissions)) {
    e.add('deniedPermissions', 'INVALID_VALUE');
  }
  const deniedPermissions = Array.isArray(body?.deniedPermissions) ? body.deniedPermissions : [];
  const profileProblem = legacySelectionIsInvalid ? null : validateProfileSelection(profiles, deniedPermissions);
  if (profileProblem) e.add(profileProblem.field, profileProblem.reason);
  e.throwIfAny();
  if (!config.invitationBaseUrl) throw new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'NOT_READY');

  const placeholderHash = await hashPassword(generateTemporaryPassword(), config.bcryptCost);
  const permissions = effectivePermissions(profiles, deniedPermissions);
  const grantedHighRisk = highRiskGrants([], permissions);
  if (grantedHighRisk.length && !mayGrantHighRisk(actor)) throw forbidden('HIGH_RISK_GRANT_FORBIDDEN');
  const invitation = newInvitation();
  const activationUrl = invitationUrl(config.invitationBaseUrl, invitation.token);
  try {
    const { user, invitationRow } = await withTransaction(pool, async (client) => {
      const { rows: [row] } = await client.query(
        `INSERT INTO users
           (username, password_hash, role, roles, profiles, permissions, denied_permissions, full_name, email, phone,
            is_active, activated_at, mfa_enabled, must_change_password, created_by)
         VALUES ($1, $2, $3, $4::text[], $5, $6, $7, $8, $9, $10, FALSE, NULL, $11, FALSE, $12)
         RETURNING *`,
        [
          username, placeholderHash, role, roles, profiles, permissions, deniedPermissions, body.fullName.trim(),
          body.email || null, body.phone || null, roles.includes('ADMIN'), audit.actorId,
        ],
      );
      const invitationRow = await persistInvitation(client, {
        userId: row.user_id, tokenHash: invitation.tokenHash, channel: deliveryChannel, actorId: audit.actorId,
      });
      await recordAudit(client, {
        ...audit, action: 'USER_CREATED', resourceType: 'USER', resourceId: row.user_id,
        details: { username: row.username, role: row.role, roles, profiles, accountStatus: 'INVITED' },
      });
      await recordAudit(client, {
        ...audit, action: 'USER_INVITED', resourceType: 'USER', resourceId: row.user_id,
        details: { deliveryChannel, expiresAt: invitationRow.expires_at.toISOString() },
      });
      return {
        user: { ...row, invitation_expires_at: invitationRow.expires_at, invitation_delivery_channel: deliveryChannel },
        invitationRow,
      };
    });
    const recipient = deliveryChannel === 'EMAIL' ? body.email : body.phone;
    const delivery = await deliverInvitation(config, {
      channel: deliveryChannel,
      recipient,
      activationUrl,
      fullName: body.fullName.trim(),
    });
    await auditInvitationDelivery(pool, audit, user.user_id, deliveryChannel, delivery);
    return invitationResponse({
      user: toUser(user),
      expiresAt: invitationRow.expires_at,
      delivery,
    });
  } catch (err) {
    if (err.code === UNIQUE_VIOLATION) throw duplicate('DUPLICATE_USERNAME');
    throw err;
  }
}

/** POST /api/v1/users/{id}/invitation — invalidates prior links and issues a new fixed 24-hour link. */
export async function resendInvitation({ pool, config }, id, body, audit) {
  const errors = new FieldErrors();
  if (!['EMAIL', 'SMS'].includes(body?.deliveryChannel)) errors.add('deliveryChannel', 'INVALID_VALUE');
  if (!config.invitationBaseUrl) throw new AppError(503, 'ERR_SERVICE_UNAVAILABLE', 'NOT_READY');
  errors.throwIfAny();

  const invitation = newInvitation();
  const result = await withTransaction(pool, async (client) => {
    const user = await lockUser(client, id);
    if (user.activated_at || user.is_active) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: 'userId', messageKey: 'ALREADY_ACTIVATED' }]);
    }
    const recipient = body.deliveryChannel === 'EMAIL' ? user.email : user.phone;
    if (!recipient) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [
        { field: body.deliveryChannel === 'EMAIL' ? 'email' : 'phone', messageKey: 'REQUIRED' },
      ]);
    }
    const invitationRow = await persistInvitation(client, {
      userId: user.user_id,
      tokenHash: invitation.tokenHash,
      channel: body.deliveryChannel,
      actorId: audit.actorId,
    });
    await recordAudit(client, {
      ...audit,
      action: 'USER_INVITATION_RESENT',
      resourceType: 'USER',
      resourceId: user.user_id,
      details: { deliveryChannel: body.deliveryChannel, expiresAt: invitationRow.expires_at.toISOString() },
    });
    return { user, invitationRow };
  });

  const activationUrl = invitationUrl(config.invitationBaseUrl, invitation.token);
  const recipient = result.user[body.deliveryChannel === 'EMAIL' ? 'email' : 'phone'];
  const delivery = await deliverInvitation(config, {
    channel: body.deliveryChannel,
    recipient,
    activationUrl,
    fullName: result.user.full_name,
  });
  await auditInvitationDelivery(pool, audit, result.user.user_id, body.deliveryChannel, delivery);
  return invitationResponse({
    user: toUser({
      ...result.user,
      invitation_expires_at: result.invitationRow.expires_at,
      invitation_delivery_channel: body.deliveryChannel,
    }),
    expiresAt: result.invitationRow.expires_at,
    delivery,
  });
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
  if (!['role', 'activeRole', 'roles', 'profiles', 'deniedPermissions', 'fullName', 'email', 'phone', 'isActive'].some(has)) e.add('body', 'NOTHING_TO_UPDATE');
  if (has('role') && !ROLES.includes(body.role)) e.add('role', 'INVALID_ROLE');
  if (has('activeRole') && !ROLES.includes(body.activeRole)) e.add('activeRole', 'INVALID_ROLE');
  if (has('fullName')) checkFullName(body.fullName, e);
  if (has('email')) { const p = emailProblem(body.email); if (p) e.add('email', p); }
  if (has('phone')) { const p = phoneProblem(body.phone); if (p) e.add('phone', p); }
  if (has('isActive') && typeof body.isActive !== 'boolean') e.add('isActive', 'INVALID_BOOLEAN');
  if (has('roles') && !Array.isArray(body.roles)) e.add('roles', 'INVALID_ROLE');
  if (has('profiles') && !Array.isArray(body.profiles)) e.add('profiles', 'INVALID_PROFILE');
  if (has('deniedPermissions') && !Array.isArray(body.deniedPermissions)) e.add('deniedPermissions', 'INVALID_VALUE');
  e.throwIfAny();

  return withTransaction(pool, async (client) => {
    await lockAdminSet(client);
    const before = await lockUser(client, id);
    const profiles = has('profiles')
      ? body.profiles
      : (has('roles') ? body.roles : (has('role') ? [body.role] : before.profiles));
    const { roles } = resolveProfiles(profiles);
    const role = has('activeRole') ? body.activeRole
      : (has('role') ? body.role : (roles.includes(before.role) ? before.role : roles[0]));
    if (role && !roles.includes(role)) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: 'activeRole', messageKey: 'ROLE_NOT_SELECTED' }]);
    }
    let deniedPermissions = has('deniedPermissions')
      ? body.deniedPermissions
      : before.denied_permissions.filter((code) => resolveProfiles(profiles).permissions.includes(code));
    const profileProblem = validateProfileSelection(profiles, deniedPermissions);
    if (profileProblem) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: profileProblem.field, messageKey: profileProblem.reason }]);
    }
    const permissions = effectivePermissions(profiles, deniedPermissions);
    const isActive = has('isActive') ? body.isActive : before.is_active;
    if (isActive && !before.activated_at) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: 'isActive', messageKey: 'INVITATION_REQUIRED' }]);
    }
    const roleChanged = role !== before.role || roles.join(',') !== before.roles.join(',');
    const profilesChanged = profiles.join(',') !== before.profiles.join(',');
    const permissionsChanged = !sameCodes(permissions, before.permissions) || !sameCodes(deniedPermissions, before.denied_permissions);
    const deactivated = before.is_active && !isActive;
    const hadAdmin = before.roles.includes('ADMIN');
    const keepsAdmin = roles.includes('ADMIN');
    const leavesAdmins = hadAdmin && before.is_active && (!keepsAdmin || !isActive);

    if (id === actor.userId && (roleChanged || profilesChanged || permissionsChanged || deactivated)) throw forbidden('SELF_CHANGE_FORBIDDEN');
    if (leavesAdmins && (await otherActiveAdmins(client, id)) === 0) {
      throw new AppError(422, 'ERR_VALIDATION', 'VALIDATION', [{ field: has('role') ? 'role' : 'isActive', messageKey: 'LAST_ADMIN' }]);
    }
    // High-risk grant policy (unified-portal README Scenario F): adding privilege-management powers
    // needs the acting administrator to hold IDENTITY_GRANT_HIGH_RISK. Demotions and denials always pass.
    const grantedHighRisk = highRiskGrants(before.permissions ?? [], permissions);
    if (grantedHighRisk.length && !mayGrantHighRisk(actor)) throw forbidden('HIGH_RISK_GRANT_FORBIDDEN');

    await client.query(
      `UPDATE users SET role = $2::user_role, roles = $3::text[], profiles = $4,
              permissions = $5, denied_permissions = $6, full_name = $7, email = $8, phone = $9, is_active = $10,
              mfa_enabled = CASE WHEN $11 THEN TRUE ELSE mfa_enabled END
        WHERE user_id = $1 RETURNING *`,
      [
        id, role, roles, profiles, permissions, deniedPermissions, has('fullName') ? body.fullName.trim() : before.full_name,
        has('email') ? body.email || null : before.email, has('phone') ? body.phone || null : before.phone,
        isActive, roles.includes('ADMIN'),
      ],
    );
    if (deactivated) {
      await client.query(
        'UPDATE user_invitations SET revoked_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL',
        [id],
      );
    }
    const accessChanged = roleChanged || profilesChanged || permissionsChanged || deactivated;
    const revoked = accessChanged ? await revokeAllSessions(client, id, deactivated ? 'DEACTIVATED' : 'ROLE_CHANGED') : 0;
    const base = { ...audit, resourceType: 'USER', resourceId: id };
    if (roleChanged) await recordAudit(client, {
      ...base, action: 'ROLE_CHANGED', details: { from: before.roles, to: roles, primaryRole: role, revokedSessions: revoked },
    });
    if (profilesChanged) await recordAudit(client, {
      ...base, action: 'USER_PROFILES_CHANGED', details: { from: before.profiles, to: profiles, revokedSessions: revoked },
    });
    if (permissionsChanged) await recordAudit(client, {
      ...base, action: 'USER_PERMISSIONS_CHANGED',
      details: { deniedPermissionCount: deniedPermissions.length, revokedSessions: revoked },
    });
    if (deactivated) await recordAudit(client, { ...base, action: 'USER_DEACTIVATED', details: { revokedSessions: revoked } });
    const other = ['fullName', 'email', 'phone'].filter(has).concat(!before.is_active && isActive ? ['isActive'] : []);
    if (other.length) await recordAudit(client, { ...base, action: 'USER_UPDATED', details: { fields: other } });
    const { rows: [after] } = await client.query(`${USER_WITH_INVITATION} WHERE u.user_id = $1`, [id]);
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

/**
 * PATCH /api/v1/users/me/avatar — FR-IDN-XX. Updates the authenticated user's avatar URL.
 * The avatar URL must be a valid HTTPS URL (Cloudinary or similar).
 */
export async function updateAvatar({ pool }, id, body, audit) {
  const e = new FieldErrors();
  const rawAvatarUrl = body?.avatarUrl;
  const avatarUrl = typeof rawAvatarUrl === 'string' ? rawAvatarUrl.trim() : '';
  if (typeof rawAvatarUrl !== 'string') e.add('avatarUrl', 'INVALID_URL');
  else if (!avatarUrl) e.add('avatarUrl', 'REQUIRED');
  else {
    try {
      const url = new URL(avatarUrl);
      if (url.protocol !== 'https:') e.add('avatarUrl', 'MUST_BE_HTTPS');
    } catch {
      e.add('avatarUrl', 'INVALID_URL');
    }
  }
  e.throwIfAny();

  return withTransaction(pool, async (client) => {
    const { rows: [after] } = await client.query(
      'UPDATE users SET avatar_url = $2 WHERE user_id = $1 RETURNING *',
      [id, avatarUrl],
    );
    await recordAudit(client, {
      ...audit, action: 'AVATAR_UPDATED', resourceType: 'USER', resourceId: id,
      details: { avatarUrl },
    });
    return toUser(after);
  });
}
