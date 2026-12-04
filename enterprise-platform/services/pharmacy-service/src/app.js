import express from 'express';
import { authenticate } from './auth/authenticate.js';
import { docsRoutes } from './http/docs.js';
import { requestId, sendError } from './http/envelope.js';
import { AppError } from './http/errors.js';
import { healthRoutes } from './http/health.js';
import { requestLogger, silentLogger } from './logger.js';
import { drugRoutes } from './routes/drugs.js';
import { internalRoutes } from './routes/internal.js';
import { inventoryRoutes } from './routes/inventory.js';
import { prescriptionRoutes } from './routes/prescriptions.js';

/**
 * Builds the Express app; everything is injected so tests can pass a test pool and verifier.
 * @param {object} deps { config, pool, verifyToken, logger?, outbox? } — outbox.wake() after commits that queue events
 */
export function createApp(deps) {
  const { config, logger = silentLogger } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(express.json({ limit: '100kb' }));

  healthRoutes(app, deps);
  if (config.apiDocsEnabled) docsRoutes(app);

  const auth = authenticate(deps.verifyToken);
  app.use('/api/v1/drugs', auth, drugRoutes(deps));
  app.use('/api/v1/inventory', auth, inventoryRoutes(deps));
  app.use('/api/v1/prescriptions', auth, prescriptionRoutes(deps));
  app.use('/api/v1/internal', internalRoutes(deps));

  app.use((req, res) => sendError(req, res, 404, 'ERR_NOT_FOUND', 'ROUTE_NOT_FOUND'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) {
      return sendError(req, res, err.httpStatus, err.code, err.messageKey, err.fields, err.details ? { details: err.details } : undefined, err.params);
    }
    if (err.type === 'entity.parse.failed') return sendError(req, res, 400, 'ERR_VALIDATION', 'INVALID_JSON');
    logger.error('unhandled error', { correlationId: req.id, err });
    return sendError(req, res, 500, 'ERR_INTERNAL', 'INTERNAL');
  });
  return app;
}
