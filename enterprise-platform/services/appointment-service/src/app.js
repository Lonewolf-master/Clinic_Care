import express from 'express';
import { authenticate } from './auth/authenticate.js';
import { requestId, sendError, sendSuccess } from './http/envelope.js';
import { AppError } from './http/errors.js';
import { internalEventsRouter } from './routes/internal-events.js';

/**
 * Builds the Express app. Everything it talks to is injected, so tests can
 * pass a test pool, mocked service clients and an in-memory event bus.
 *
 * @param {object} deps
 * @param {object} deps.config          loadConfig() result
 * @param {object} deps.pool            pg Pool pinned to the service schema
 * @param {Function} deps.verifyToken   createTokenVerifier() result
 * @param {object} [deps.patientClient]
 * @param {object} [deps.identityClient]
 * @param {object} [deps.outbox]          OutboxDispatcher (wake() after commits that queue events)
 * @param {object} [deps.queueHub]      QueueHub for live queue pushes
 * @param {Function[]} [deps.routes]    (router, deps) => void — mounts M2 routes
 */
export function createApp(deps) {
  const { config, pool, verifyToken, routes = [] } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.use(requestId);
  app.use(express.json({ limit: '100kb' }));

  // Unauthenticated liveness/readiness probe used by Docker and the gateway.
  app.get('/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      return sendSuccess(req, res, { service: 'appointment-svc', db: 'up' });
    } catch {
      return sendError(req, res, 503, 'SERVICE_UNAVAILABLE', 'Database is not reachable');
    }
  });

  // Service-to-service events (encounter.finalised); shared-secret protected, not JWT.
  app.use('/internal/events', internalEventsRouter(deps));

  // Every M2 endpoint requires a valid JWT (CC-M2-SPEC-v1.0 §4).
  if (verifyToken) {
    const api = express.Router();
    api.use(authenticate(verifyToken));
    for (const mount of routes) mount(api, deps);
    app.use(config.apiPrefix || '/', api);
  }

  app.use((req, res) => sendError(req, res, 404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) {
      return sendError(req, res, err.httpStatus, err.code, err.message, err.details);
    }
    if (err.type === 'entity.parse.failed') {
      return sendError(req, res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
    }
    console.error(`[${req.id}]`, err);
    return sendError(req, res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  });

  return app;
}
