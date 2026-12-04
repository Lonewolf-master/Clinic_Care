import express from 'express';
import { appendAudit } from '../audit/service.js';
import { requireInternal } from '../auth/internal.js';
import { PASSWORD_CHANGE_SCOPE, verifyAccessToken } from '../auth/tokens.js';
import { sendSuccess } from '../http/envelope.js';
import { FieldErrors, asyncHandler } from '../http/errors.js';

/** /api/v1/internal/* — service-to-service only (X-Internal-Token); not routed by the gateway. */
export function internalRoutes(deps) {
  const router = express.Router();
  router.use(requireInternal(deps));

  router.post('/audit-logs', asyncHandler(async (req, res) => {
    const result = await appendAudit(deps, req.body, { sourceService: req.service, correlationId: req.id });
    sendSuccess(req, res, result, result.duplicate ? 200 : 201);
  }));

  /**
   * Token introspection (SRS §6.2): signature, expiry, AND the user's current state. A valid
   * signature on a deactivated, locked or password-change user still answers active: false.
   */
  router.post('/auth/validate', asyncHandler(async (req, res) => {
    if (typeof req.body?.token !== 'string' || !req.body.token) {
      const e = new FieldErrors();
      e.add('token', 'REQUIRED');
      e.throwIfAny();
    }
    let claims;
    try {
      claims = await verifyAccessToken(deps.keys, deps.config.jwt, req.body.token);
    } catch {
      return sendSuccess(req, res, { active: false });
    }
    const { rows: [u] } = await deps.pool.query(
      'SELECT user_id, username, role, is_active, locked_at, must_change_password FROM users WHERE user_id = $1', [claims.sub],
    );
    const active = Boolean(u && u.is_active && !u.locked_at && !u.must_change_password && claims.scope !== PASSWORD_CHANGE_SCOPE);
    return sendSuccess(req, res, active
      ? { active, userId: u.user_id, username: u.username, role: u.role, expiresAt: new Date(claims.exp * 1000).toISOString() }
      : { active: false });
  }));
  return router;
}
