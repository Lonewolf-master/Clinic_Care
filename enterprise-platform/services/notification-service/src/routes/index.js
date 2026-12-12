import express from 'express';
import swaggerSpec from '../config/swagger.js';
import { createNotificationRoutes } from './notification.routes.js';
import { createInternalRoutes } from './internal.routes.js';

/** Health and the spec stay public; /api/v1/notifications needs a user token, /internal a service token. */
export function createRoutes({ authenticate, internalToken }) {
  const router = express.Router();

  router.get('/api-docs.json', (_req, res) => {
    res.json(swaggerSpec);
  });

  router.get('/docs/openapi.json', (_req, res) => {
    res.json(swaggerSpec);
  });

  const health = (_req, res) => {
    res.json({ status: 'OK', service: 'notification-service' });
  };
  router.get('/health', health);
  router.get('/health/live', health);
  router.get('/health/ready', health);

  router.use('/api/v1/notifications', createNotificationRoutes({ authenticate }));
  router.use('/internal', createInternalRoutes({ internalToken }));

  return router;
}
