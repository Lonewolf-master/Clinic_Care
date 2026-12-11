import express from 'express';
import { docsRoutes } from './http/docs.js';
import { requestId, sendError } from './http/envelope.js';
import { AppError } from './http/errors.js';
import { healthRoutes } from './http/health.js';
import { requestLogger, silentLogger } from './logger.js';
import { auditRoutes } from './routes/audit.js';
import { authRoutes } from './routes/auth.js';
import { backupRoutes } from './routes/backup.js';
import { internalRoutes } from './routes/internal.js';
import { securityRoutes } from './routes/security.js';
import { userRoutes } from './routes/users.js';

/**
 * Builds the Express app. Everything it uses is injected so tests can pass a test pool and keys.
 *
 * @param {object} deps
 * @param {object} deps.config   loadConfig() result
 * @param {object} deps.pool     pg Pool pinned to the identity_svc schema
 * @param {object} deps.keys     createKeyStore() result (signing / verification keys, JWKS)
 * @param {object} [deps.logger] createLogger() result
 */
export function createApp(deps) {
  const { config, logger = silentLogger } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(express.json({ limit: '50kb' }));

  healthRoutes(app, deps);
  if (config.apiDocsEnabled) docsRoutes(app);

  app.use('/api/v1/auth', authRoutes(deps));
  app.use('/api/v1/users', userRoutes(deps));
  app.use('/api/v1/security', securityRoutes(deps));
  app.use('/api/v1/backup', backupRoutes(deps));
  app.use('/api/v1/audit-logs', auditRoutes(deps));
  app.use('/api/v1/internal', internalRoutes(deps));

  app.use((req, res) => sendError(req, res, 404, 'ERR_NOT_FOUND', 'ROUTE_NOT_FOUND'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) return sendError(req, res, err.httpStatus, err.code, err.messageKey, err.fields);
    if (err.type === 'entity.parse.failed') return sendError(req, res, 400, 'ERR_VALIDATION', 'INVALID_JSON');
    logger.error('unhandled error', { correlationId: req.id, err });
    return sendError(req, res, 500, 'ERR_INTERNAL', 'INTERNAL');
  });

  return app;
}
