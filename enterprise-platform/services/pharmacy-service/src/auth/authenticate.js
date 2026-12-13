import { createRemoteJWKSet, jwtVerify } from 'jose';
import { authRequired, forbidden, tokenInvalid } from '../http/errors.js';
import { ALL_ROLES, PERMISSIONS, EXPLICIT_GRANT_ONLY } from './roles.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifies identity-svc access tokens locally (NFR-SEC-02, security-privacy.md): RS256 against
 * JWKS_URL in every real deployment; HS256 with JWT_SECRET only for local tests. Tokens with a
 * `scope` (password-change, MFA challenge) or an unknown role are refused.
 */
export function createTokenVerifier({ jwksUrl, jwtSecret, issuer }) {
  const key = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : new TextEncoder().encode(jwtSecret);
  const algorithms = jwksUrl ? ['RS256'] : ['HS256'];
  return async (token) => {
    const { payload } = await jwtVerify(token, key, { algorithms, ...(issuer ? { issuer } : {}) });
    if (typeof payload.sub !== 'string' || !UUID.test(payload.sub)) throw new Error('sub is not a UUID');
    if (payload.scope !== undefined) throw new Error('restricted token');
    if (!ALL_ROLES.includes(payload.role)) throw new Error('unknown role');
    const deniedPermissions = payload.deniedPermissions ?? [];
    if (!Array.isArray(deniedPermissions) || deniedPermissions.some((action) => typeof action !== 'string')) {
      throw new Error('invalid deniedPermissions claim');
    }
    if (payload.permissions !== undefined
      && (!Array.isArray(payload.permissions) || payload.permissions.some((action) => typeof action !== 'string'))) {
      throw new Error('invalid permissions claim');
    }
    return {
      userId: payload.sub.toLowerCase(),
      role: payload.role,
      ...(payload.permissions === undefined ? {} : { permissions: payload.permissions }),
      deniedPermissions,
      username: typeof payload.username === 'string' ? payload.username : null,
    };
  };
}

/** Requires `Authorization: Bearer <token>`; sets req.user = { userId, role, username }. */
export function authenticate(verify) {
  return async (req, _res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
    if (!match) return next(authRequired());
    try {
      req.user = await verify(match[1].trim());
      return next();
    } catch {
      return next(tokenInvalid());
    }
  };
}

/**
 * 403 unless the caller's role holds `action` (roles.js) and, when the token carries a `permissions` claim, the claim
 * includes it. Roles in EXPLICIT_GRANT_ONLY must carry the signed code: no claim means no access for them.
 */
export const authorize = (action) => {
  const allowed = PERMISSIONS[action];
  if (!allowed) throw new Error(`Unknown permission ${action}`);
  const explicitOnly = EXPLICIT_GRANT_ONLY[action] ?? [];
  return (req, _res, next) => {
    const signed = Array.isArray(req.user?.permissions) ? req.user.permissions : null;
    const refused = (signed && !signed.includes(action))
      || (!signed && explicitOnly.includes(req.user?.role))
      || req.user?.deniedPermissions?.includes(action)
      || !allowed.includes(req.user?.role);
    return next(refused ? forbidden() : undefined);
  };
};
