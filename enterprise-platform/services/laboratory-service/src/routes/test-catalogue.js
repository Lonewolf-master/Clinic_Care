import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { catalogueController } from '../controllers/catalogue-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/test-catalogue — FR-LAB-06. */
export function testCatalogueRoutes(deps) {
  const c = catalogueController(deps);
  const router = express.Router();
  router.get('/', authorize('VIEW_CATALOGUE'), asyncHandler(c.list));
  router.post('/', authorize('MANAGE_CATALOGUE'), asyncHandler(c.create));
  router.get('/:id', authorize('VIEW_CATALOGUE'), asyncHandler(c.get));
  router.put('/:id', authorize('MANAGE_CATALOGUE'), asyncHandler(c.update));
  router.put('/:id/deactivate', authorize('MANAGE_CATALOGUE'), asyncHandler(c.deactivate));
  return router;
}
