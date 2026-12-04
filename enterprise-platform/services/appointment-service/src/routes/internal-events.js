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
    sendSuccess(req, res, await finaliseEncounter(deps, req.body, { correlationId: req.id, eventId: req.body?.eventId ?? null }))));

  router.post('/', asyncHandler(async (req, res) => {
    // Envelope from a sibling's HttpEventBus (events.md §1); eventType preferred, topic kept for older senders.
    const { eventId = null, payload } = req.body ?? {};
    const type = req.body?.eventType ?? req.body?.topic;
    if (type !== 'encounter.finalised') throw badRequest('UNSUPPORTED_TOPIC', `appointment-svc does not consume ${type}`);
    return sendSuccess(req, res, await finaliseEncounter(deps, payload, { correlationId: req.id, eventId }));
  }));

  return router;
}
