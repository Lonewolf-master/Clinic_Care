import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { createAuthMiddleware } from './middleware/auth.js';
import { correlationMiddleware } from './middleware/correlation.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createReportingRoutes } from './routes/reporting.routes.js';
import { AppError } from './utils/errors.js';

export function createApp({ pool, config }) {
  const app = express();
  const authenticate = createAuthMiddleware(config);
  const { router, controller } = createReportingRoutes(pool, config);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(correlationMiddleware);
  app.use(express.json({ limit: '64kb', strict: true }));

  app.get('/health/live', (req, res) => {
    res.json({ status: 'alive', service: 'reporting-service', meta: { correlationId: req.correlationId } });
  });
  // Health stays public so the compose healthcheck probe can reach it (same as every sibling
  // service); /api/v1/reports below keeps the token requirement.
  app.get('/health/ready', controller.ready);
  app.use('/api/v1/reports', authenticate, router);

  if (config.apiDocsEnabled) {
    const specPath = fileURLToPath(new URL('../openapi/openapi.yaml', import.meta.url));
    const openapi = YAML.parse(readFileSync(specPath, 'utf8'));
    app.get('/docs/openapi.json', (req, res) => res.json(openapi));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  }

  app.use(notFoundHandler);
  app.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return next(new AppError(413, 'ERR_PAYLOAD_TOO_LARGE', 'Request payload exceeds 64 KiB'));
    }
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
      return next(new AppError(400, 'ERR_VALIDATION', 'Request body must contain valid JSON'));
    }
    return next(error);
  });
  app.use(errorHandler);
  return app;
}
