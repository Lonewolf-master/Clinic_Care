import { timingSafeEqual } from 'node:crypto';
import { AppError } from '../utils/errors.js';

/** True when the request carries X-Internal-Token equal to the configured token (constant-time). */
export function hasInternalToken(req, expected) {
  const given = req.get('x-internal-token');
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Guards /internal/* (service-to-service; the gateway does not route it). With no
 * INTERNAL_SERVICE_TOKEN configured every call is refused. Sets req.service from X-Service-Name.
 */
export function requireInternal(internalToken) {
  return (req, _res, next) => {
    if (!hasInternalToken(req, internalToken)) {
      return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'A valid internal service token is required'));
    }
    req.service = String(req.get('x-service-name') || 'unknown').slice(0, 64);
    return next();
  };
}
