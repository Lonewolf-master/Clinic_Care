import express from 'express';
import { auditContext } from '../audit/records.js';
import { exportAuditLogs, queryAuditLogs } from '../audit/service.js';
import { authenticate, authorize, authorizePermission } from '../auth/authenticate.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';

/** /api/v1/audit-logs/* — FR-IDN-03, SRS-SEC-14. Admin only; there is no route that changes an entry. */
export function auditRoutes(deps) {
  const router = express.Router();
  router.use(authenticate(deps), authorize('ADMIN'), authorizePermission('IDENTITY_VIEW_AUDIT'));

  router.get('/', asyncHandler(async (req, res) => sendSuccess(req, res, await queryAuditLogs(deps, req.query))));

  router.get('/export', asyncHandler(async (req, res) => {
    const { csv, rowCount, truncated } = await exportAuditLogs(deps, req.query, auditContext(req));
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-logs-${stamp}.csv"`,
      'Cache-Control': 'no-store',
      'X-Export-Row-Count': String(rowCount),
      'X-Export-Truncated': String(truncated),
    }).send(csv);
  }));
  return router;
}
