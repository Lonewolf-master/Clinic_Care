// WHAT: /api/v1/backup/* — the Admin backup & recovery monitor (FR-ADM-08/11, NFR-REL-04):
// status summary (last success/failure, RPO posture, verification), run and drill history, and
// restore-drill recording.
// COVERS: backup monitor and restore-drill APIs
// USES: backup/records, auth middleware, audit context
import express from 'express';
import { auditContext } from '../audit/records.js';
import { authenticate, authorize } from '../auth/authenticate.js';
import { sendSuccess } from '../http/envelope.js';
import { asyncHandler } from '../http/errors.js';
import {
  backupStatus, listBackupRuns, listRestoreDrills, recordRestoreDrill,
} from '../backup/records.js';

export function backupRoutes(deps) {
  const router = express.Router();
  const admin = [authenticate(deps), authorize('ADMIN')];
  const run = (fn, status = 200) => asyncHandler(async (req, res) => sendSuccess(req, res, await fn(req), status));

  router.get('/status', admin, run(() => backupStatus(deps.pool)));
  router.get('/runs', admin, run((req) => listBackupRuns(deps.pool, req.query)));
  router.get('/drills', admin, run((req) => listRestoreDrills(deps.pool, req.query)));
  router.post('/drills', admin, run((req) => recordRestoreDrill(deps.pool, req.body, req.user, auditContext(req)), 201));
  return router;
}
