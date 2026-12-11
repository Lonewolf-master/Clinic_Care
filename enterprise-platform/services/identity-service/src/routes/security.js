// WHAT: /api/v1/security/* — security policy (GET for all staff, PUT Admin) and session
// management (own sessions for all staff; any account's sessions for an Admin).
// COVERS: FR-ADM-03/06, FR-IDN-04 policy surface, FR-ADM-02/06 session management
// USES: security/policy, security/sessions, auth middleware, audit context
import express from 'express';
import { auditContext } from '../audit/records.js';
import { authenticate, authorize } from '../auth/authenticate.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';
import { getPolicy, updatePolicy } from '../security/policy.js';
import { listSessions, revokeSession, revokeUserSessions } from '../security/sessions.js';

export function securityRoutes(deps) {
  const router = express.Router();
  const auth = [authenticate(deps)];
  const admin = [...auth, authorize('ADMIN')];
  const run = (fn, status = 200) => asyncHandler(async (req, res) => sendSuccess(req, res, await fn(req), status));

  router.get('/policy', auth, run((req) => getPolicy(deps.pool)));
  router.put('/policy', admin, run((req) => updatePolicy(deps.pool, req.body, req.user, auditContext(req))));
  router.get('/sessions', auth, run((req) => listSessions(deps.pool, req.query, req.user)));
  router.delete('/sessions/:id', auth, run((req) => revokeSession(deps.pool, req.params.id, req.user, auditContext(req))));
  router.delete('/sessions', auth, run((req) =>
    revokeUserSessions(deps.pool, req.query.userId, req.user, auditContext(req))));
  return router;
}
