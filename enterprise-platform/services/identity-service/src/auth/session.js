import { SYSTEM_USER_ID, UNKNOWN_ROLE, recordAudit } from '../audit/records.js';
import { withTransaction } from '../db/pool.js';
import { FieldErrors, forbidden, invalidCredentials, tokenInvalid } from '../http/errors.js';
import { burnTime, hashPassword, passwordProblem, verifyPassword } from './passwords.js';
import { hashRefreshToken, newRefreshToken, signAccessToken } from './tokens.js';

const nonEmptyString = (v) => typeof v === 'string' && v.length > 0;

/**
 * Issues an access token and a refresh token for `user` inside `client`'s transaction.
 * `expiresAt` keeps a rotated session's original absolute expiry (SRS-SEC-01: 8 h from login).
 */
async function issueSession(client, { keys, config }, user, { expiresAt = null } = {}) {
  const refreshToken = newRefreshToken();
  const { rows: [row] } = await client.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, COALESCE($3::timestamptz, NOW() + make_interval(secs => $4))) RETURNING token_id`,
    [user.user_id, hashRefreshToken(refreshToken), expiresAt, config.refreshTokenTtlSec],
  );
  const accessToken = await signAccessToken(keys, { issuer: config.jwt.issuer, ttlSec: config.accessTokenTtlSec }, user);
  return { tokenId: row.token_id, accessToken, refreshToken, expiresIn: config.accessTokenTtlSec, tokenType: 'Bearer' };
}

const publicUser = (u) => ({
  userId: u.user_id, username: u.username, fullName: u.full_name, role: u.role, mustChangePassword: u.must_change_password,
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
    // data-integrity.md §2: row-locked read-then-update, so concurrent failures are counted exactly and
    // `lockedNow` is true for exactly one request (one ACCOUNT_LOCKED audit row) even when many race.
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
      return { failed_login_count: after.failed_login_count, lockedNow: !before.locked_at && Boolean(after.locked_at) };
    });
    if (counted.lockedNow) {
      await recordAudit(pool, {
        ...audit, actorId: user.user_id, actorRole: user.role, action: 'ACCOUNT_LOCKED', resourceType: 'USER',
        resourceId: user.user_id, outcome: 'DENIED', details: { failedLoginCount: counted.failed_login_count },
      });
    }
    throw await fail(user.locked_at ? 'BAD_PASSWORD_WHILE_LOCKED' : 'BAD_PASSWORD');
  }

  if (user.locked_at) {
    await recordAudit(pool, {
      ...audit, actorId: user.user_id, actorRole: user.role, action: 'LOGIN_BLOCKED_LOCKED', resourceType: 'SESSION',
      resourceId: user.user_id, outcome: 'DENIED',
    });
    throw forbidden('ACCOUNT_LOCKED');
  }

  return withTransaction(pool, async (client) => {
    const { rows: [fresh] } = await client.query(
      `UPDATE users SET failed_login_count = 0, last_login_at = NOW() WHERE user_id = $1 RETURNING *`, [user.user_id],
    );
    await recordAudit(client, {
      ...audit, actorId: fresh.user_id, actorRole: fresh.role, action: 'LOGIN_SUCCESS', resourceType: 'SESSION',
      resourceId: fresh.user_id, details: fresh.must_change_password ? { passwordChangeRequired: true } : null,
    });

    // SRS-SEC-09: after an Admin reset, only a restricted token that can change the password.
    if (fresh.must_change_password) {
      const accessToken = await signAccessToken(
        deps.keys, { issuer: config.jwt.issuer, ttlSec: config.accessTokenTtlSec }, fresh, { restricted: true },
      );
      return {
        accessToken, refreshToken: null, expiresIn: config.accessTokenTtlSec, tokenType: 'Bearer', user: publicUser(fresh),
      };
    }
    const { tokenId, ...session } = await issueSession(client, deps, fresh);
    return { ...session, user: publicUser(fresh) };
  });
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
      `SELECT t.*, u.username, u.role, u.full_name, u.is_active, u.locked_at, u.must_change_password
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

    const { tokenId, ...session } = await issueSession(client, deps, row, { expiresAt: row.expires_at });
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
    const { tokenId, ...session } = await issueSession(client, deps, updated);
    return { ...session, user: publicUser(updated) };
  });
}
