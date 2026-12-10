import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { notFound } from './domain/errors.js';
import { correlationIdMiddleware } from './middlewares/correlation-id.middleware.js';
import { errorMiddleware } from './middlewares/error.middleware.js';
import { asyncHandler } from './utils/async-handler.js';
import { createBillingRouter } from './routes/billing.routes.js';

export function createApp({
  config,
  repository,
  billingService,
  openApiSpec,
  authenticate,
}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(correlationIdMiddleware);
  app.use(express.json({ limit: '64kb', strict: true }));

  // Health stays public so the compose healthcheck probe can reach it (same as every sibling
  // service); everything below app.use(authenticate) keeps the token requirement.
  app.get('/health/live', (_req, res) => {
    res.status(200).json({ data: { status: 'ok' }, meta: { correlationId: _req.correlationId } });
  });
  app.get('/health/ready', asyncHandler(async (req, res) => {
    await repository.healthCheck();
    res.status(200).json({ data: { status: 'ready' }, meta: { correlationId: req.correlationId } });
  }));

  app.use(authenticate);

  if (config.apiDocsEnabled) {
    app.use('/docs', (_req, res, next) => {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
      );
      next();
    });
    app.get('/docs/openapi.json', (_req, res) => {
      res.type('application/json').send(openApiSpec);
    });
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, {
      swaggerOptions: {
        displayRequestDuration: true,
        persistAuthorization: false,
        validatorUrl: null,
      },
    }));
  }

  app.use('/api/v1/billing', createBillingRouter({
    repository,
    billingService,
    clinicName: config.clinicName,
  }));
  app.use((_req, _res, next) => next(notFound()));
  app.use(errorMiddleware);
  return app;
}
