import express from 'express';
import { authorize } from '../auth/authenticate.js';
import { drugController } from '../controllers/drug-controller.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/drugs — formulary (FR-PHA-06). Paths and middleware only. */
export function drugRoutes(deps) {
  const c = drugController(deps);
  const router = express.Router();
  router.get('/', authorize('VIEW_FORMULARY'), asyncHandler(c.list));
  router.post('/', authorize('MANAGE_FORMULARY'), asyncHandler(c.create));
  router.get('/categories', authorize('VIEW_FORMULARY'), asyncHandler(c.categories));
  router.get('/:id', authorize('VIEW_FORMULARY'), asyncHandler(c.get));
  router.patch('/:id', authorize('MANAGE_FORMULARY'), asyncHandler(c.update));
  return router;
}
