import express from 'express';
import { appendAudit } from '../audit/service.js';
import { requireInternal } from '../auth/internal.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { recordBackupRun } from '../backup/records.js';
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
   * Backup run records (FR-ADM-08/11, NFR-REL-04): the backup agent or cron reports each run
   * (success or failure) here; the Admin monitor reads them through /api/v1/backup/*.
   */
  router.post('/backups', asyncHandler(async (req, res) => {
    sendSuccess(req, res, await recordBackupRun(deps.pool, req.body), 201);
  }));

  /**
  * Token introspection (SRS §6.2): signature, expiry, AND the user's current state. A valid
  * signature on a deactivated or password-change user still answers active: false.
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
      'SELECT user_id, username, role, roles, profiles, permissions, denied_permissions, is_active, must_change_password FROM users WHERE user_id = $1', [claims.sub],
    );
    const permissionsMatch = !Array.isArray(claims.permissions)
      || (claims.permissions.length === u?.permissions.length
        && claims.permissions.every((permission) => u.permissions.includes(permission)));
    const active = Boolean(
      u && u.is_active && !u.must_change_password
      && claims.scope === undefined && u.roles.includes(claims.role) && permissionsMatch,
    );
    return sendSuccess(req, res, active
      ? {
          active,
          userId: u.user_id,
          username: u.username,
          role: claims.role,
          roles: u.roles,
          profiles: u.profiles,
          permissions: u.permissions,
          deniedPermissions: u.denied_permissions,
          expiresAt: new Date(claims.exp * 1000).toISOString(),
        }
      : { active: false });
  }));
  return router;
}
