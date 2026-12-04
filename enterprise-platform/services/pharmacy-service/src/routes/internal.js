import express from 'express';
import { requireInternal } from '../auth/internal.js';
import { prescriptionController } from '../controllers/prescription-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/internal — service-to-service only (X-Internal-Token); the gateway does not route it. */
export function internalRoutes(deps) {
  const c = prescriptionController(deps);
  const router = express.Router();
  router.use(requireInternal(deps));
  router.post('/events', asyncHandler(c.receiveEvent));
  return router;
}
