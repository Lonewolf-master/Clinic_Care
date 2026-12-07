import express from 'express';
import { getAll } from '../controllers/notification.controller.js';
import { requireRoles } from '../middleware/auth.js';
import { NOTIFICATION_ADMIN_ROLES } from '../config/auth.js';

/**
 * /api/v1/notifications: user-facing, identity access token required. Only the ADMIN monitoring
 * list exists; notifications are never created here, only from events (POST /internal/events).
 */
export function createNotificationRoutes({ authenticate }) {
  const router = express.Router();
  router.use(authenticate);
  router.get('/', requireRoles(...NOTIFICATION_ADMIN_ROLES), getAll);
  return router;
}
