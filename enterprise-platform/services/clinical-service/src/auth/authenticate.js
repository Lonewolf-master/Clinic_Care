import { createRemoteJWKSet, jwtVerify } from 'jose';
import { authRequired, forbidden, tokenInvalid } from '../http/errors.js';
import { ALL_ROLES, PERMISSIONS } from './roles.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * Verifies identity-svc access tokens locally (NFR-SEC-02, security-privacy.md): RS256 against
 * JWKS_URL in every real deployment; HS256 with JWT_SECRET only for local tests. Tokens with a
 * `scope` (password-change, MFA challenge) or an unknown role are refused. The signed `permissions`
 * (allow-list) and `deniedPermissions` (veto) claims are kept for authorize(); a malformed claim
 * refuses the token. A token without `permissions` (issued before identity-svc migration 006) is
 * checked by role only.
 */
export function createTokenVerifier({ jwksUrl, jwtSecret, issuer }) {
  const key = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : new TextEncoder().encode(jwtSecret);
  const algorithms = jwksUrl ? ['RS256'] : ['HS256'];
  return async (token) => {
    const { payload } = await jwtVerify(token, key, { algorithms, ...(issuer ? { issuer } : {}) });
    if (typeof payload.sub !== 'string' || !UUID.test(payload.sub)) throw new Error('sub is not a UUID');
    if (payload.scope !== undefined) throw new Error('restricted token');
    if (!ALL_ROLES.includes(payload.role)) throw new Error('unknown role');
    // Absent → no denials. Present (including null) must be an array of strings: never read a bad claim as "nothing denied".
    const deniedPermissions = payload.deniedPermissions === undefined ? [] : payload.deniedPermissions;
    if (!isStringArray(deniedPermissions)) throw new Error('invalid deniedPermissions claim');
    if (payload.permissions !== undefined && !isStringArray(payload.permissions)) throw new Error('invalid permissions claim');
    return {
      userId: payload.sub.toLowerCase(),
      role: payload.role,
      ...(payload.permissions === undefined ? {} : { permissions: payload.permissions }),
      deniedPermissions,
      username: typeof payload.username === 'string' ? payload.username : null,
    };
  };
}

/**
 * Requires `Authorization: Bearer <token>`; sets req.user = { userId, role, username } and req.token
 * (forwarded to the Patient Service lookup, integrations.md §1).
 */
export function authenticate(verify) {
  return async (req, _res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
    if (!match) return next(authRequired());
    try {
      req.user = await verify(match[1].trim());
      req.token = match[1].trim();
      return next();
    } catch {
      return next(tokenInvalid());
    }
  };
}

/**
 * 403 unless all three hold (NFR-SEC-02, SRS-SEC-12; same rule as the other services):
 * the caller's role holds `action` (roles.js), the signed `permissions` allow-list (when present)
 * includes it, and `deniedPermissions` does not. Admin-selected denials and profile grants come
 * from identity-svc; this service never widens them.
 */
export const authorize = (action) => {
  const allowed = PERMISSIONS[action];
  if (!allowed) throw new Error(`Unknown permission ${action}`);
  return (req, _res, next) => {
    const user = req.user;
    const refused = !allowed.includes(user?.role)
      || (Array.isArray(user?.permissions) && !user.permissions.includes(action))
      || Boolean(user?.deniedPermissions?.includes(action));
    next(refused ? forbidden() : undefined);
  };
};
