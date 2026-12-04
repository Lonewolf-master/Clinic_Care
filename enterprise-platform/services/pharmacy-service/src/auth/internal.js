import { timingSafeEqual } from 'node:crypto';
import { AppError } from '../http/errors.js';

const internalAuthRequired = () => new AppError(401, 'ERR_AUTH_REQUIRED', 'INTERNAL_AUTH_REQUIRED');

/** True when the request carries `X-Internal-Token` equal to INTERNAL_SERVICE_TOKEN (constant-time). */
export function hasInternalToken(req, config) {
  const expected = config.internalToken;
  const given = req.get('x-internal-token');
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Guards /api/v1/internal/* (service-to-service; the gateway does not route it). With no
 * INTERNAL_SERVICE_TOKEN configured every call is refused. Sets req.service from X-Service-Name.
 */
export const requireInternal = ({ config }) => (req, _res, next) => {
  if (!hasInternalToken(req, config)) return next(internalAuthRequired());
  req.service = String(req.get('x-service-name') || 'unknown').slice(0, 50);
  return next();
};
