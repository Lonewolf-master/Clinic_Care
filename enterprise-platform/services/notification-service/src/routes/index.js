import express from 'express';
import swaggerSpec from '../config/swagger.js';
import notificationRoutes from './notification.routes.js';

const router = express.Router();

router.get('/api-docs.json', (_req, res) => {
  res.json(swaggerSpec);
});

router.get('/docs/openapi.json', (_req, res) => {
  res.json(swaggerSpec);
});

router.get('/health', (_req, res) => {
  res.json({ status: 'OK', service: 'notification-service' });
});

router.use('/api/v1/notifications', notificationRoutes);

export default router;
