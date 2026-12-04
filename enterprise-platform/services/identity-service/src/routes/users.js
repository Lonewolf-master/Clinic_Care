import express from 'express';
import { auditContext } from '../audit/records.js';
import { authenticate, authorize } from '../auth/authenticate.js';
import { hasInternalToken } from '../auth/internal.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';
import { createUser, getUser, listUsers, resetMfa, resetPassword, unlockUser, updateUser } from '../users/service.js';

/** /api/v1/users/* — FR-IDN-05/06, SRS-SEC-09. Admin only, except GET /{id} for sibling services. */
export function userRoutes(deps) {
  const router = express.Router();
  const admin = [authenticate(deps), authorize('ADMIN')];
  const run = (fn, status = 200) => asyncHandler(async (req, res) => sendSuccess(req, res, await fn(req), status));

  router.get('/', admin, run((req) => listUsers(deps, req.query)));
  router.post('/', admin, run((req) => createUser(deps, req.body, auditContext(req)), 201));

  // A service holding X-Internal-Token may read a user (role / status check, SRS §6.2); everyone else must be an Admin.
  router.get('/:id', (req, res, next) => (hasInternalToken(req, deps.config) ? next() : admin[0](req, res, (err) =>
    (err ? next(err) : admin[1](req, res, next)))), run((req) => getUser(deps, req.params.id)));

  router.put('/:id', admin, run((req) => updateUser(deps, req.params.id, req.body, req.user, auditContext(req))));
  router.post('/:id/unlock', admin, run((req) => unlockUser(deps, req.params.id, req.body, auditContext(req))));
  router.post('/:id/reset-password', admin, run((req) => resetPassword(deps, req.params.id, req.user, auditContext(req))));
  router.post('/:id/reset-mfa', admin, run((req) => resetMfa(deps, req.params.id, req.user, auditContext(req))));
  return router;
}
