import express from 'express';
import { authenticate } from './authenticate.js';
import { maternityController } from './controllers/maternity.controller.js';
import { requestId, sendSuccess, errorHandler } from './http/envelope.js';
import { docsRoutes } from './http/docs.js';
import { requestLogger } from './logger.js';
import { maternityRoutes } from './routes/maternity.routes.js';

export function createApp({ config, models, service, verifyToken, logger }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(express.json({ limit: '100kb', type: 'application/json' }));

  app.get('/health/live', (req, res) => sendSuccess(req, res, { status: 'live' }));
  app.get('/health/ready', async (req, res, next) => {
    try {
      await models.health();
      return sendSuccess(req, res, { status: 'ready', database: 'available' });
    } catch (error) {
      error.status = 503;
      error.code = 'ERR_SERVICE_UNAVAILABLE';
      return next(error);
    }
  });
  if (config.apiDocsEnabled) docsRoutes(app);

  app.use('/api/v1/maternity',
    authenticate(verifyToken, { auditDenied: (entry) => service.recordDenied(entry) }),
    maternityRoutes(maternityController(service), (entry) => service.recordDenied(entry)),
  );
  app.use((req, res, next) => {
    const error = new Error('Route not found');
    error.status = 404;
    error.code = 'ERR_NOT_FOUND';
    next(error);
  });
  app.use(errorHandler(logger));
  return app;
}
