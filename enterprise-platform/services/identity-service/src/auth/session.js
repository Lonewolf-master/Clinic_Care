import { SYSTEM_USER_ID, UNKNOWN_ROLE, recordAudit } from '../audit/records.js';
import { withTransaction } from '../db/pool.js';
import { AppError, FieldErrors, forbidden, invalidCredentials, tokenInvalid } from '../http/errors.js';
import { burnTime, hashPassword, passwordProblem, verifyPassword } from './passwords.js';
import { open, seal } from './secret-box.js';
import { MFA_CHALLENGE_SCOPE, ROLES, hashRefreshToken, newRefreshToken, signAccessToken, verifyAccessToken } from './tokens.js';
import { generateTotpSecret, matchTotp, otpauthUri } from './totp.js';

const nonEmptyString = (v) => typeof v === 'string' && v.length > 0;

/**
 * Issues an access token and a refresh token for `user` inside `client`'s transaction.
 * `expiresAt` keeps a rotated session's original absolute expiry (SRS-SEC-01: 8 h from login).
 */
async function issueSession(client, { keys, config }, user, { expiresAt = null, activeRole = user.role } = {}) {
  const refreshToken = newRefreshToken();
  const { rows: [row] } = await client.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, active_role, expires_at)
     VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW() + make_interval(secs => $5))) RETURNING token_id`,
    [user.user_id, hashRefreshToken(refreshToken), activeRole, expiresAt, config.refreshTokenTtlSec],
  );
  const accessToken = await signAccessToken(
    keys, { issuer: config.jwt.issuer, ttlSec: config.accessTokenTtlSec }, user, { activeRole },
  );
  return { tokenId: row.token_id, accessToken, refreshToken, activeRole, expiresIn: config.accessTokenTtlSec, tokenType: 'Bearer' };
}

/**
 * One failed attempt (wrong password or wrong MFA code) towards lockout (FR-IDN-05, SRS-BRL-09).
 * data-integrity.md §2: row-locked read-then-update, so concurrent failures are counted exactly and
 * `lockedNow` is true for exactly one request (one ACCOUNT_LOCKED audit row) even when many race.
 */
async function countFailedAttempt({ pool, config }, user, audit) {
  const counted = await withTransaction(pool, async (client) => {
    const { rows: [before] } = await client.query('SELECT locked_at FROM users WHERE user_id = $1 FOR UPDATE', [user.user_id]);
    const { rows: [after] } = await client.query(
      `UPDATE users
          SET failed_login_count = LEAST(failed_login_count + 1, $2),
              locked_at = CASE WHEN failed_login_count + 1 >= $2 THEN COALESCE(locked_at, NOW()) ELSE locked_at END
        WHERE user_id = $1
        RETURNING failed_login_count, locked_at`,
      [user.user_id, config.maxFailedLogins],
    );
    return { failedLoginCount: after.failed_login_count, lockedNow: !before.locked_at && Boolean(after.locked_at) };
  });
  if (counted.lockedNow) {
    await recordAudit(pool, {
      ...audit, actorId: user.user_id, actorRole: user.role, action: 'ACCOUNT_LOCKED', resourceType: 'USER',
      resourceId: user.user_id, outcome: 'DENIED', details: { failedLoginCount: counted.failedLoginCount },
    });
  }
}

/** Admin MFA applies when TOTP is switched on and the account is flagged (FR-IDN-04, OD-02). */
export const mfaRequired = (config, user) => config.mfaMethod === 'TOTP' && user.mfa_enabled;

/** Completes a login: resets the counter, records LOGIN_SUCCESS and issues the session (or a password-change token). */
async function completeLogin(deps, client, userId, audit, extraDetails = {}) {
  const { config } = deps;
  const { rows: [fresh] } = await client.query(
    `UPDATE users SET failed_login_count = 0, last_login_at = NOW() WHERE user_id = $1 RETURNING *`, [userId],
  );
  const details = { ...extraDetails, ...(fresh.must_change_password ? { passwordChangeRequired: true } : {}) };
  await recordAudit(client, {
    ...audit, actorId: fresh.user_id, actorRole: fresh.role, action: 'LOGIN_SUCCESS', resourceType: 'SESSION',
    resourceId: fresh.user_id, details: Object.keys(details).length ? details : null,
  });

  // SRS-SEC-09: after an Admin reset, only a restricted token that can change the password.
  if (fresh.must_change_password) {
    const accessToken = await signAccessToken(
      deps.keys, { issuer: config.jwt.issuer, ttlSec: config.accessTokenTtlSec }, fresh, { restricted: true },
    );
    return { accessToken, refreshToken: null, expiresIn: config.accessTokenTtlSec, tokenType: 'Bearer', user: publicUser(fresh) };
  }
  const { accessToken, refreshToken, expiresIn, tokenType } = await issueSession(client, deps, fresh);
  return { accessToken, refreshToken, expiresIn, tokenType, user: publicUser(fresh) };
}

const publicUser = (u) => ({
  userId: u.user_id,
  username: u.username,
  fullName: u.full_name,
  role: u.role,
  roles: u.roles ?? [u.role],
  profiles: u.profiles ?? [],
  permissions: u.permissions ?? [],
  deniedPermissions: u.denied_permissions ?? [],
  activeRole: u.role,
  mustChangePassword: u.must_change_password,
});

/** Revokes every live refresh token of a user (logout everywhere / deactivation / password change). */
export async function revokeAllSessions(client, userId, reason) {
  const { rowCount } = await client.query(
    `UPDATE refresh_tokens SET revoked_at = NOW(), revoke_reason = $2 WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId, reason],
  );
  return rowCount;
}

/**
 * POST /api/v1/auth/login — INT-IDN-01, FR-IDN-01, FR-IDN-05, SRS-BRL-09, SRS-ERR-07.
 *
 * Order of checks (workflows.md §1): an unknown user, an inactive user and a wrong password all
 * give the same 401 "Invalid username or password" after the same bcrypt work. A wrong password
 * counts towards lockout atomically; the 5th consecutive failure locks the account. Only when the
 * password is right does a locked account get told it is locked (403), so lock state is not
 * revealed to someone guessing. Every outcome is audited, failures included.
 */
export async function login(deps, body, audit) {
  const { pool, config } = deps;
  const e = new FieldErrors();
  if (!nonEmptyString(body?.username)) e.add('username', 'REQUIRED');
  if (!nonEmptyString(body?.password)) e.add('password', 'REQUIRED');
  e.throwIfAny();
  const username = body.username.trim().toLowerCase();

  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
  const fail = async (reason, actor = user) => {
    await recordAudit(pool, {
      ...audit, actorId: actor?.user_id ?? SYSTEM_USER_ID, actorRole: actor?.role ?? UNKNOWN_ROLE,
      action: 'LOGIN_FAILURE', resourceType: 'SESSION', resourceId: actor?.user_id ?? null, outcome: 'FAILURE',
      details: { reason },
    });
    return invalidCredentials();
  };

  if (!user) {
    await burnTime(body.password, config.bcryptCost);
    throw await fail('UNKNOWN_USER', null);
  }
  const passwordOk = await verifyPassword(body.password, user.password_hash);
  if (!user.is_active) throw await fail('INACTIVE');

  if (!passwordOk) {
    await countFailedAttempt(deps, user, audit);
    throw await fail(user.locked_at ? 'BAD_PASSWORD_WHILE_LOCKED' : 'BAD_PASSWORD');
  }

  if (user.locked_at) {
    await recordAudit(pool, {
      ...audit, actorId: user.user_id, actorRole: user.role, action: 'LOGIN_BLOCKED_LOCKED', resourceType: 'SESSION',
      resourceId: user.user_id, outcome: 'DENIED',
    });
    throw forbidden('ACCOUNT_LOCKED');
  }

  // FR-IDN-04: an Admin with MFA gets a short challenge token instead of a session. The failed-login
  // counter is NOT reset here, so wrong codes and repeated password logins cannot dodge the lockout.
  // A pending password change comes first; MFA is asked at the next login.
  if (mfaRequired(config, user) && !user.must_change_password) {
    await recordAudit(pool, {
      ...audit, actorId: user.user_id, actorRole: user.role, action: 'LOGIN_MFA_CHALLENGE', resourceType: 'SESSION',
      resourceId: user.user_id, details: { enrolled: user.mfa_enrolled_at !== null },
    });
    const challengeToken = await signAccessToken(
      deps.keys, { issuer: config.jwt.issuer, ttlSec: config.mfaChallengeTtlSec }, user, { scope: MFA_CHALLENGE_SCOPE },
    );
    return { mfaRequired: true, mfaEnrolled: user.mfa_enrolled_at !== null, challengeToken, expiresIn: config.mfaChallengeTtlSec };
  }

  return withTransaction(pool, (client) => completeLogin(deps, client, user.user_id, audit));
}

/** Verifies an MFA challenge token; the user must still be active and unlocked. */
async function challengeUser({ pool, keys, config }, challengeToken) {
  let claims;
  try {
    claims = await verifyAccessToken(keys, config.jwt, challengeToken);
  } catch {
    throw tokenInvalid();
  }
  if (claims.scope !== MFA_CHALLENGE_SCOPE) throw tokenInvalid();
  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE user_id = $1', [claims.sub]);
  if (!user || !user.is_active || !mfaRequired(config, user)) throw tokenInvalid();
  if (user.locked_at) throw forbidden('ACCOUNT_LOCKED');
  return user;
}

function requireChallenge(body) {
  if (!nonEmptyString(body?.challengeToken)) {
    const e = new FieldErrors();
    e.add('challengeToken', 'REQUIRED');
    e.throwIfAny();
  }
}

/**
 * POST /api/v1/auth/mfa/setup — first-time enrolment only. Returns a new TOTP secret and its
 * otpauth:// URI (for a QR code) once; it becomes active when the first code is verified.
 * An enrolled account cannot be re-enrolled with just a password: an Admin must reset its MFA.
 */
export async function setupMfa(deps, body, audit) {
  requireChallenge(body);
  const user = await challengeUser(deps, body.challengeToken);
  if (user.mfa_enrolled_at) throw forbidden('MFA_ALREADY_ENROLLED');
  const secret = generateTotpSecret();
  await deps.pool.query(
    'UPDATE users SET mfa_secret_encrypted = $2, mfa_last_step = NULL WHERE user_id = $1 AND mfa_enrolled_at IS NULL',
    [user.user_id, seal(deps.config.mfaEncryptionKey, secret)],
  );
  await recordAudit(deps.pool, {
    ...audit, actorId: user.user_id, actorRole: user.role, action: 'MFA_SETUP_STARTED', resourceType: 'USER', resourceId: user.user_id,
  });
  return { secret, otpauthUri: otpauthUri({ issuer: deps.config.mfaIssuerLabel, account: user.username, secret }) };
}

/**
 * POST /api/v1/auth/mfa/verify — FR-IDN-04. Checks the 6-digit code (±30 s, never the same code
 * twice) and issues the session. A wrong code counts towards lockout like a wrong password.
 * The first correct code after setup completes enrolment (MFA_ENROLLED).
 */
export async function verifyMfa(deps, body, audit) {
  requireChallenge(body);
  const e = new FieldErrors();
  if (!nonEmptyString(body?.code)) e.add('code', 'REQUIRED');
  e.throwIfAny();
  const user = await challengeUser(deps, body.challengeToken);
  const actor = { ...audit, actorId: user.user_id, actorRole: user.role };
  if (!user.mfa_secret_encrypted) throw forbidden('MFA_NOT_SET_UP');

  const secret = open(deps.config.mfaEncryptionKey, user.mfa_secret_encrypted);
  const step = matchTotp(secret, String(body.code).trim(), { lastStep: user.mfa_last_step === null ? null : Number(user.mfa_last_step) });
  const fail = async (reason) => {
    await recordAudit(deps.pool, { ...actor, action: 'MFA_FAILURE', resourceType: 'SESSION', resourceId: user.user_id, outcome: 'FAILURE', details: { reason } });
    await countFailedAttempt(deps, user, audit);
    return new AppError(401, 'ERR_TOKEN_INVALID', 'MFA_CODE_INVALID');
  };
  if (step === null) throw await fail('BAD_CODE');

  const result = await withTransaction(deps.pool, async (client) => {
    // Accept each time step once, even under concurrent requests with the same code.
    const { rowCount } = await client.query(
      `UPDATE users SET mfa_last_step = $2, mfa_enrolled_at = COALESCE(mfa_enrolled_at, NOW())
        WHERE user_id = $1 AND locked_at IS NULL AND (mfa_last_step IS NULL OR mfa_last_step < $2)`,
      [user.user_id, step],
    );
    if (!rowCount) return null;
    if (!user.mfa_enrolled_at) {
      await recordAudit(client, { ...actor, action: 'MFA_ENROLLED', resourceType: 'USER', resourceId: user.user_id });
    }
    return completeLogin(deps, client, user.user_id, audit, { mfa: 'TOTP' });
  });
  if (!result) throw await fail('CODE_REUSED');
  return result;
}

/**
 * POST /api/v1/auth/refresh — INT-IDN-02. Rotates the refresh token: the old one is revoked and
 * linked to its replacement; the session keeps its original 8 h expiry. Presenting a token that
 * was already rotated means it was copied, so every session of that user is revoked.
 */
export async function refresh(deps, body, audit) {
  const { pool } = deps;
  if (!nonEmptyString(body?.refreshToken)) {
    const e = new FieldErrors();
    e.add('refreshToken', 'REQUIRED');
    e.throwIfAny();
  }
  const outcome = await withTransaction(pool, async (client) => {
    const { rows: [row] } = await client.query(
      `SELECT t.*, u.username, u.role, u.roles, u.profiles, u.permissions, u.denied_permissions, u.full_name, u.is_active, u.locked_at, u.must_change_password
         FROM refresh_tokens t JOIN users u USING (user_id)
        WHERE t.token_hash = $1 FOR UPDATE OF t`,
      [hashRefreshToken(body.refreshToken)],
    );
    if (!row) return { error: true };
    const actor = { ...audit, actorId: row.user_id, actorRole: row.role };

    if (row.revoked_at) {
      if (row.revoke_reason === 'ROTATED') {
        const revoked = await revokeAllSessions(client, row.user_id, 'REUSE_DETECTED');
        await recordAudit(client, {
          ...actor, action: 'REFRESH_TOKEN_REUSE', resourceType: 'SESSION', resourceId: row.user_id, outcome: 'DENIED',
          details: { revokedSessions: revoked },
        });
      }
      return { error: true };
    }
    if (row.expires_at <= new Date() || !row.is_active || row.locked_at || row.must_change_password) {
      await client.query(`UPDATE refresh_tokens SET revoked_at = NOW(), revoke_reason = 'INVALIDATED' WHERE token_id = $1`, [row.token_id]);
      return { error: true };
    }

    const { tokenId, ...session } = await issueSession(client, deps, row, {
      expiresAt: row.expires_at,
      activeRole: row.active_role,
    });
    await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW(), revoke_reason = 'ROTATED', replaced_by = $2 WHERE token_id = $1`,
      [row.token_id, tokenId],
    );
    await recordAudit(client, { ...actor, action: 'TOKEN_REFRESH', resourceType: 'SESSION', resourceId: row.user_id });
    return { session };
  });
  if (outcome.error) throw tokenInvalid();
  return outcome.session;
}

/** Changes the active portal role without granting roles or extending the refresh-session lifetime. */
export async function switchRole({ pool, keys, config }, body, user) {
  const e = new FieldErrors();
  if (!ROLES.includes(body?.role)) e.add('role', 'INVALID_ROLE');
  if (!nonEmptyString(body?.refreshToken)) e.add('refreshToken', 'REQUIRED');
  e.throwIfAny();
  if (!user.roles.includes(body.role)) throw forbidden();

  const { rowCount } = await pool.query(
    `UPDATE refresh_tokens SET active_role = $3
      WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > NOW()`,
    [hashRefreshToken(body.refreshToken), user.userId, body.role],
  );
  if (rowCount !== 1) throw tokenInvalid();

  const accessToken = await signAccessToken(
    keys,
    { issuer: config.jwt.issuer, ttlSec: config.accessTokenTtlSec },
    {
      user_id: user.userId,
      username: user.username,
      role: body.role,
      roles: user.roles,
      profiles: user.profiles,
      permissions: user.permissions,
      denied_permissions: user.deniedPermissions,
    },
    { activeRole: body.role },
  );
  return {
    accessToken,
    activeRole: body.role,
    expiresIn: config.accessTokenTtlSec,
    user: {
      username: user.username,
      roles: user.roles,
      profiles: user.profiles,
      permissions: user.permissions,
      deniedPermissions: user.deniedPermissions,
    },
  };
}

/**
 * POST /api/v1/auth/logout — INT-IDN-03. Revokes the given refresh token if it belongs to the
 * caller. Always answers loggedOut: true (repeat calls are harmless and reveal nothing).
 */
export async function logout({ pool }, body, user, audit) {
  if (!nonEmptyString(body?.refreshToken)) {
    const e = new FieldErrors();
    e.add('refreshToken', 'REQUIRED');
    e.throwIfAny();
  }
  await withTransaction(pool, async (client) => {
    const { rowCount } = await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW(), revoke_reason = 'LOGOUT'
        WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [hashRefreshToken(body.refreshToken), user.userId],
    );
    await recordAudit(client, {
      ...audit, action: 'LOGOUT', resourceType: 'SESSION', resourceId: user.userId,
      details: rowCount ? null : { tokenAlreadyInactive: true },
    });
  });
  return { loggedOut: true };
}

/**
 * POST /api/v1/auth/change-password — SRS-BRL-08, SRS-SEC-09. Works with a full or a restricted
 * (password-change) token. Clears mustChangePassword, revokes every existing session and returns
 * a fresh login response, so a user leaving the temporary-password flow is fully signed in.
 */
export async function changePassword(deps, body, user, audit) {
  const { pool, config } = deps;
  const e = new FieldErrors();
  if (!nonEmptyString(body?.currentPassword)) e.add('currentPassword', 'REQUIRED');
  const problem = passwordProblem(body?.newPassword);
  if (problem) e.add('newPassword', problem);
  e.throwIfAny();

  const { rows: [row] } = await pool.query('SELECT * FROM users WHERE user_id = $1', [user.userId]);
  if (!(await verifyPassword(body.currentPassword, row.password_hash))) {
    await recordAudit(pool, {
      ...audit, action: 'PASSWORD_CHANGE_FAILED', resourceType: 'USER', resourceId: user.userId, outcome: 'FAILURE',
      details: { reason: 'CURRENT_PASSWORD_WRONG' },
    });
    const wrong = new FieldErrors();
    wrong.add('currentPassword', 'CURRENT_PASSWORD_WRONG');
    wrong.throwIfAny();
  }
  if (await verifyPassword(body.newPassword, row.password_hash)) {
    const same = new FieldErrors();
    same.add('newPassword', 'PASSWORD_REUSED');
    same.throwIfAny();
  }
  const hash = await hashPassword(body.newPassword, config.bcryptCost);

  return withTransaction(pool, async (client) => {
    const { rows: [updated] } = await client.query(
      `UPDATE users SET password_hash = $2, must_change_password = FALSE WHERE user_id = $1 RETURNING *`,
      [user.userId, hash],
    );
    const revoked = await revokeAllSessions(client, user.userId, 'PASSWORD_CHANGED');
    await recordAudit(client, {
      ...audit, action: 'PASSWORD_CHANGED', resourceType: 'USER', resourceId: user.userId,
      details: { wasTemporary: row.must_change_password, revokedSessions: revoked },
    });
    // FR-IDN-04: an Admin with MFA still has to pass the code step before getting a session.
    if (mfaRequired(config, updated)) {
      const challengeToken = await signAccessToken(
        deps.keys, { issuer: config.jwt.issuer, ttlSec: config.mfaChallengeTtlSec }, updated, { scope: MFA_CHALLENGE_SCOPE },
      );
      return { mfaRequired: true, mfaEnrolled: updated.mfa_enrolled_at !== null, challengeToken, expiresIn: config.mfaChallengeTtlSec };
    }
    const { accessToken, refreshToken, expiresIn, tokenType } = await issueSession(client, deps, updated);
    return { accessToken, refreshToken, expiresIn, tokenType, user: publicUser(updated) };
  });
}
