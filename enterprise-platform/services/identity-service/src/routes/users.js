import express from 'express';
import { auditContext } from '../audit/records.js';
import { authenticate, authorize, authorizePermission } from '../auth/authenticate.js';
import { hasInternalToken } from '../auth/internal.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';
import {
  createUser,
  getUser,
  listPermissions,
  listUsers,
  resendInvitation,
  resetMfa,
  resetPassword,
  unlockUser,
  updateAvatar,
  updateUser,
} from '../users/service.js';

/** /api/v1/users/* — FR-IDN-05/06, SRS-SEC-09. Admin only, except GET /{id} for sibling services. */
export function userRoutes(deps) {
  const router = express.Router();
  const admin = [authenticate(deps), authorize('ADMIN')];
  const auth = [authenticate(deps)];
  const run = (fn, status = 200) => asyncHandler(async (req, res) => sendSuccess(req, res, await fn(req), status));

  router.get('/permissions', admin, run((req) => listPermissions(deps, req.query.profiles)));
  router.get('/', [...admin, authorizePermission('IDENTITY_LIST_USERS')], run((req) => listUsers(deps, req.query)));
  router.post('/', [...admin, authorizePermission('IDENTITY_CREATE_USER')], run((req) => createUser(deps, req.body, auditContext(req), req.user), 201));

  // A service holding X-Internal-Token may read a user (role / status check, SRS §6.2); everyone else must be an Admin.
  router.get('/:id', (req, res, next) => (hasInternalToken(req, deps.config) ? next() : admin[0](req, res, (err) =>
    (err ? next(err) : admin[1](req, res, (roleErr) =>
      (roleErr ? next(roleErr) : authorizePermission('IDENTITY_LIST_USERS')(req, res, next)))))), run((req) => getUser(deps, req.params.id)));

  router.put('/:id', [...admin, authorizePermission('IDENTITY_EDIT_USER')], run((req) => updateUser(deps, req.params.id, req.body, req.user, auditContext(req))));
  router.post('/:id/unlock', [...admin, authorizePermission('IDENTITY_UNLOCK_USER')], run((req) => unlockUser(deps, req.params.id, req.body, auditContext(req))));
  router.post('/:id/reset-password', [...admin, authorizePermission('IDENTITY_RESET_PASSWORD')], run((req) => resetPassword(deps, req.params.id, req.user, auditContext(req))));
  router.post('/:id/reset-mfa', [...admin, authorizePermission('IDENTITY_RESET_MFA')], run((req) => resetMfa(deps, req.params.id, req.user, auditContext(req))));
  router.post('/:id/invitation', [...admin, authorizePermission('IDENTITY_RESEND_INVITATION')], run((req) =>
    resendInvitation(deps, req.params.id, req.body, auditContext(req))));

  // Authenticated user endpoints
  router.patch('/me/avatar', auth, run((req) => updateAvatar(deps, req.user.userId, req.body, auditContext(req))));

  return router;
}
