import { createRemoteJWKSet, jwtVerify } from 'jose';
import { unavailable, unauthorized } from '../domain/errors.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createAuthMiddleware(config) {
  const jwks = createRemoteJWKSet(config.jwtJwksUrl, { timeoutDuration: 5000 });

  return async function authenticate(req, _res, next) {
    const header = req.get('authorization');
    const match = header && /^Bearer ([^\s]+)$/i.exec(header);
    if (!match) return next(unauthorized());

    try {
      const { payload } = await jwtVerify(match[1], jwks, {
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      });
      const subject = payload.sub;
      if (typeof subject !== 'string' || !UUID_PATTERN.test(subject)) {
        return next(unauthorized());
      }

      const roleValue = payload[config.jwtRoleClaim];
      const roles = typeof roleValue === 'string'
        ? [roleValue]
        : Array.isArray(roleValue) && roleValue.every((role) => typeof role === 'string')
          ? roleValue
          : [];
      const deniedPermissions = payload.deniedPermissions ?? [];
      if (!Array.isArray(deniedPermissions) || deniedPermissions.some((action) => typeof action !== 'string')) {
        return next(unauthorized());
      }
      if (payload.permissions !== undefined
        && (!Array.isArray(payload.permissions) || payload.permissions.some((action) => typeof action !== 'string'))) {
        return next(unauthorized());
      }

      req.auth = Object.freeze({
        userId: subject,
        roles: Object.freeze(roles),
        ...(payload.permissions === undefined ? {} : { permissions: Object.freeze(payload.permissions) }),
        deniedPermissions: Object.freeze(deniedPermissions),
      });
      return next();
    } catch (error) {
      const code = error?.code;
      const invalidToken = typeof code === 'string'
        && (code.startsWith('ERR_JWT_')
          || code.startsWith('ERR_JWS_')
          || code === 'ERR_JWKS_NO_MATCHING_KEY');
      if (invalidToken) return next(unauthorized());
      const jwksUnavailable = typeof code === 'string'
        && (code.startsWith('ERR_JWKS_')
          || ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'].includes(code));
      return next(jwksUnavailable ? unavailable() : error);
    }
  };
}
