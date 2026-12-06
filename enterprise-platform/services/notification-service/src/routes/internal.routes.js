import express from 'express';
import { receiveEvent } from '../controllers/notification.controller.js';
import { requireInternal } from '../middleware/internal.js';

/** /internal: service-to-service only (X-Internal-Token). The gateway does not route it. */
export function createInternalRoutes({ internalToken }) {
  const router = express.Router();
  router.use(requireInternal(internalToken));
  router.post('/events', receiveEvent);
  return router;
}
