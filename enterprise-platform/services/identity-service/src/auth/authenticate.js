import { PASSWORD_CHANGE_SCOPE, verifyAccessToken } from './tokens.js';
import { authRequired, forbidden, tokenInvalid } from '../http/errors.js';

/**
 * Requires `Authorization: Bearer <access token>` (FR-IDN-02, SRS-SEC-03). The token must verify
 * AND the user must still be active and unlocked; `req.user.role` is the role stored now, not the
 * one in the token, so a role change takes effect here at once.
 *
 * While a password change is pending (restricted token, or mustChangePassword set by an Admin
 * reset after the token was issued) only routes mounted with `{ allowPasswordChange: true }` work.
 */
export function authenticate({ keys, config, pool }, { allowPasswordChange = false } = {}) {
  return async (req, _res, next) => {
    try {
      const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
      if (!match) throw authRequired();
      let claims;
      try {
        claims = await verifyAccessToken(keys, config.jwt, match[1].trim());
      } catch {
        throw tokenInvalid();
      }
      const { rows: [user] } = await pool.query(
        'SELECT user_id, username, role, is_active, locked_at, must_change_password FROM users WHERE user_id = $1',
        [claims.sub],
      );
      if (!user || !user.is_active || user.locked_at) throw tokenInvalid();

      // Only full tokens (no scope) and password-change tokens are accepted here; an MFA challenge token is not.
      if (claims.scope !== undefined && claims.scope !== PASSWORD_CHANGE_SCOPE) throw tokenInvalid();
      const restricted = claims.scope === PASSWORD_CHANGE_SCOPE;
      if ((restricted || user.must_change_password) && !allowPasswordChange) throw forbidden('PASSWORD_CHANGE_REQUIRED');

      req.user = { userId: user.user_id, username: user.username, role: user.role, restricted };
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** 403 unless the authenticated user has one of the given roles (NFR-SEC-02). */
export const authorize = (...roles) => (req, _res, next) =>
  next(roles.includes(req.user?.role) ? undefined : forbidden());
