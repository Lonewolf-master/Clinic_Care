import jwt from 'jsonwebtoken';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { PERMISSIONS } from './permissions.js';

const STAFF_ROLES = new Set(['DOCTOR', 'NURSE', 'LABORATORY', 'PHARMACY', 'CASHIER', 'ADMIN']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isStringArray = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * Staff token verifier.
 * - identity-service (JWKS_URL, every real deployment): RS256 against its JWKS, issuer checked, audience only when
 *   configured (identity tokens carry no `aud`). Any `scope` (password-change, MFA challenge) is refused: those are
 *   not staff sessions. `config.staffJwks` may supply the key resolver directly (tests).
 * - local HS256 (STAFF_JWT_SECRET, no JWKS_URL): the previous shared-secret mode, for development without identity.
 */
export function createTokenVerifier(config) {
  const keys = config.staffJwks ?? (config.jwksUrl ? createRemoteJWKSet(new URL(config.jwksUrl)) : null);
  const common = {
    ...(config.staffJwtIssuer ? { issuer: config.staffJwtIssuer } : {}),
    ...(config.staffJwtAudience ? { audience: config.staffJwtAudience } : {}),
  };
  return async (token) => {
    let payload;
    if (keys) {
      ({ payload } = await jwtVerify(token, keys, { algorithms: ['RS256'], ...common }));
      if (payload.scope !== undefined) throw new Error('Restricted identity token');
    } else {
      payload = jwt.verify(token, config.staffJwtSecret, { algorithms: ['HS256'], ...common });
      if (payload.scope !== undefined && payload.scope !== 'STAFF' && payload.scope !== 'staff') {
        throw new Error('Invalid staff token scope');
      }
    }
    if (typeof payload.sub !== 'string' || !UUID.test(payload.sub) ||
      typeof payload.role !== 'string' || !STAFF_ROLES.has(payload.role)) {
      throw new Error('Invalid staff token claims');
    }
    // Signed grants from identity-service. Absent → role only (local HS256 tokens); present but malformed → refused,
    // never read as "nothing denied".
    if (payload.permissions !== undefined && !isStringArray(payload.permissions)) throw new Error('Invalid permissions claim');
    const deniedPermissions = payload.deniedPermissions === undefined ? [] : payload.deniedPermissions;
    if (!isStringArray(deniedPermissions)) throw new Error('Invalid deniedPermissions claim');
    return {
      userId: payload.sub.toLowerCase(),
      role: payload.role,
      ...(payload.permissions === undefined ? {} : { permissions: payload.permissions }),
      deniedPermissions,
    };
  };
}

export function authenticate(verifyToken, { auditDenied } = {}) {
  return async (req, _res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
    if (!match) {
      try {
        await auditDenied?.({ actorId: null, role: null, action: `${req.method} ${req.path}`, correlationId: req.id, sourceIp: req.ip });
      } catch {
        return next(Object.assign(new Error('Audit service unavailable'), { status: 503, code: 'ERR_SERVICE_UNAVAILABLE' }));
      }
      return next(Object.assign(new Error('Authentication required'), { status: 401, code: 'ERR_UNAUTHENTICATED' }));
    }
    try {
      req.user = { ...(await verifyToken(match[1].trim())), correlationId: req.id };
      req.staffToken = match[1].trim();
      return next();
    } catch {
      try {
        await auditDenied?.({ actorId: null, role: null, action: `${req.method} ${req.path}`, correlationId: req.id, sourceIp: req.ip });
      } catch {
        return next(Object.assign(new Error('Audit service unavailable'), { status: 503, code: 'ERR_SERVICE_UNAVAILABLE' }));
      }
      return next(Object.assign(new Error('Authentication required'), { status: 401, code: 'ERR_UNAUTHENTICATED' }));
    }
  };
}

/**
 * 403 unless all three hold (same rule as clinical-svc): the caller's role may hold `action` (permissions.js), the
 * signed `permissions` allow-list (when present) includes it, and `deniedPermissions` does not.
 */
export function authorize(action, { auditDenied } = {}) {
  const roles = PERMISSIONS[action];
  if (!roles) throw new Error(`Unknown permission ${action}`);
  return async (req, _res, next) => {
    const user = req.user;
    const allowed = Boolean(user) && roles.includes(user.role)
      && !(Array.isArray(user.permissions) && !user.permissions.includes(action))
      && !(user.deniedPermissions ?? []).includes(action);
    if (allowed) return next();
    try {
      await auditDenied?.({
        actorId: req.user?.userId ?? null,
        role: req.user?.role ?? null,
        action: `${req.method} ${req.path}`,
        correlationId: req.id,
        sourceIp: req.ip,
      });
    } catch {
      return next(Object.assign(new Error('Audit service unavailable'), { status: 503, code: 'ERR_SERVICE_UNAVAILABLE' }));
    }
    return next(Object.assign(new Error('Forbidden'), { status: 403, code: 'ERR_FORBIDDEN' }));
  };
}
