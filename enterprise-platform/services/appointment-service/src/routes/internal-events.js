import { timingSafeEqual } from 'node:crypto';
import express from 'express';
import { finaliseEncounter } from '../appointments/lifecycle.js';
import { sendSuccess } from '../http/envelope.js';
import { AppError, asyncHandler, badRequest, unauthorized } from '../http/errors.js';

function sameSecret(given, expected) {
  const a = Buffer.from(given ?? '');
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Service-to-service event intake for the OD-08 prototype (HTTP mode).
 * Not exposed through the gateway and not JWT-protected: callers send the
 * shared X-Internal-Token instead. Mounted at the root, outside API_PREFIX.
 *
 *   POST /internal/events                       { topic, payload } (HttpEventBus envelope)
 *   POST /internal/events/encounter-finalised   payload only
 */
export function internalEventsRouter(deps) {
  const router = express.Router();

  router.use((req, _res, next) => {
    const expected = deps.config.internalToken;
    if (!expected) return next(new AppError(503, 'SERVICE_UNAVAILABLE', 'INTERNAL_EVENT_TOKEN is not configured'));
    if (!sameSecret(req.get('x-internal-token'), expected)) return next(unauthorized('Invalid internal token'));
    return next();
  });

  router.post('/encounter-finalised', asyncHandler(async (req, res) =>
    sendSuccess(req, res, await finaliseEncounter(deps, req.body, req.id))));

  router.post('/', asyncHandler(async (req, res) => {
    const { topic, payload } = req.body ?? {};
    if (topic !== 'encounter.finalised') throw badRequest('UNSUPPORTED_TOPIC', `appointment-svc does not consume ${topic}`);
    return sendSuccess(req, res, await finaliseEncounter(deps, payload, req.id));
  }));

  return router;
}
