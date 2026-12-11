// WHAT: Backup monitor and restore-drill records (FR-ADM-08/11, NFR-REL-04): backup runs are
// recorded by the backup agent through the internal API; administrators read the monitor
// (last success, RPO posture, verification) and record restore drills (RTO <= 2 h derived).
// COVERS: backup run recording, status summary, drill recording and history
// USES: audit records, http errors/validate
import { recordAudit } from '../audit/records.js';
import { FieldErrors, notFound } from '../http/errors.js';
import { isUuid, pagination } from '../http/validate.js';

/** NFR-REL-04: RPO <= 1 hour (WAL/incremental), RTO <= 2 hours. */
const RPO_TARGET_MINUTES = 60;
const RTO_TARGET_MINUTES = 120;

const BACKUP_TYPES = ['FULL', 'INCREMENTAL', 'WAL'];
const STATUSES = ['SUCCESS', 'FAILED'];
/** Destination is a label only — never a URI, path or credential (AGENTS.md 5.1). */
const DESTINATION_LABEL = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,199}$/;

const toRun = (row) => ({
  backupId: row.backup_id,
  status: row.status,
  backupType: row.backup_type,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
  destination: row.destination,
  encrypted: row.encrypted,
  sizeBytes: row.size_bytes === null ? null : Number(row.size_bytes),
  verified: row.verified,
  verifiedAt: row.verified_at ?? null,
  failureReason: row.failure_reason ?? null,
});

const toDrill = (row) => ({
  drillId: row.drill_id,
  executedAt: row.executed_at,
  durationMinutes: row.duration_minutes,
  backupId: row.backup_id ?? null,
  rtoMet: row.rto_met,
  rtoTargetMinutes: RTO_TARGET_MINUTES,
  notes: row.notes,
});

function checkDate(value, field, e) {
  if (typeof value !== 'string' || !value || Number.isNaN(new Date(value).getTime())) {
    e.add(field, 'INVALID_VALUE');
    return null;
  }
  return new Date(value);
}

/** POST /api/v1/internal/backups — the backup agent records one run (success or failure). */
export async function recordBackupRun(db, body) {
  const e = new FieldErrors();
  const status = typeof body?.status === 'string' ? body.status : '';
  if (!STATUSES.includes(status)) e.add('status', 'INVALID_VALUE');
  const backupType = typeof body?.backupType === 'string' ? body.backupType : '';
  if (!BACKUP_TYPES.includes(backupType)) e.add('backupType', 'INVALID_VALUE');
  const startedAt = checkDate(body?.startedAt, 'startedAt', e);
  const finishedAt = checkDate(body?.finishedAt, 'finishedAt', e);
  if (startedAt && finishedAt && finishedAt < startedAt) e.add('finishedAt', 'INVALID_VALUE');
  const destination = typeof body?.destination === 'string' ? body.destination.trim() : '';
  if (!DESTINATION_LABEL.test(destination)) e.add('destination', 'INVALID_VALUE');
  const encrypted = body?.encrypted ?? true;
  if (typeof encrypted !== 'boolean') e.add('encrypted', 'INVALID_BOOLEAN');
  const sizeBytes = body?.sizeBytes ?? null;
  if (sizeBytes !== null && (!Number.isInteger(sizeBytes) || sizeBytes < 0)) e.add('sizeBytes', 'INVALID_VALUE');
  const verified = body?.verified ?? false;
  if (typeof verified !== 'boolean') e.add('verified', 'INVALID_BOOLEAN');
  const verifiedAt = body?.verifiedAt === undefined || body?.verifiedAt === null
    ? null : checkDate(body?.verifiedAt, 'verifiedAt', e);
  const failureReason = body?.failureReason ?? null;
  if (failureReason !== null && (typeof failureReason !== 'string' || failureReason.length > 500)) {
    e.add('failureReason', 'INVALID_VALUE');
  }
  e.throwIfAny();

  const { rows: [row] } = await db.query(
    `INSERT INTO backup_runs
       (status, backup_type, started_at, finished_at, destination, encrypted, size_bytes, verified, verified_at, failure_reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [status, backupType, startedAt, finishedAt, destination, encrypted, sizeBytes,
      verified && status === 'SUCCESS', verified ? (verifiedAt ?? finishedAt) : null, failureReason],
  );
  await recordAudit(db, {
    action: 'BACKUP_RECORDED', resourceType: 'BACKUP', resourceId: row.backup_id,
    details: { status, backupType, destination, encrypted, verified: row.verified },
  });
  return toRun(row);
}

/** GET /api/v1/backup/status — the Admin monitor: last success/failure, RPO posture, verification, last drill. */
export async function backupStatus(db) {
  const [{ rows: [lastSuccess] }, { rows: [lastFailure] }, { rows: [lastVerified] }, { rows: [lastDrill] }] =
    await Promise.all([
      db.query(`SELECT * FROM backup_runs WHERE status = 'SUCCESS' ORDER BY finished_at DESC LIMIT 1`),
      db.query(`SELECT * FROM backup_runs WHERE status = 'FAILED' ORDER BY finished_at DESC LIMIT 1`),
      db.query(`SELECT * FROM backup_runs WHERE verified ORDER BY verified_at DESC LIMIT 1`),
      db.query('SELECT * FROM restore_drills ORDER BY executed_at DESC LIMIT 1'),
    ]);
  const minutesSinceLastSuccess = lastSuccess
    ? Math.max(0, Math.round((Date.now() - new Date(lastSuccess.finished_at).getTime()) / 60_000))
    : null;
  return {
    lastSuccessfulBackup: lastSuccess ? toRun(lastSuccess) : null,
    lastFailedBackup: lastFailure ? toRun(lastFailure) : null,
    rpo: {
      targetMinutes: RPO_TARGET_MINUTES,
      minutesSinceLastSuccess,
      breached: minutesSinceLastSuccess === null || minutesSinceLastSuccess > RPO_TARGET_MINUTES,
    },
    verification: { lastVerifiedAt: lastVerified?.verified_at ?? null, dailyExpected: true },
    lastRestoreDrill: lastDrill ? toDrill(lastDrill) : null,
  };
}

async function listPage(db, table, order, toShape, query, defaultSize) {
  const errors = new FieldErrors();
  const { page, pageSize } = pagination(query, errors, { defaultSize, maxSize: 100 });
  errors.throwIfAny();
  const offset = (page - 1) * pageSize;
  const { rows: [{ total }] } = await db.query(`SELECT count(*)::int AS total FROM ${table}`);
  const { rows } = await db.query(
    `SELECT * FROM ${table} ORDER BY ${order} LIMIT $1 OFFSET $2`, [pageSize, offset],
  );
  return {
    items: rows.map(toShape),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

/** GET /api/v1/backup/runs — backup history, newest first. */
export const listBackupRuns = (db, query) =>
  listPage(db, 'backup_runs', 'finished_at DESC, backup_id DESC', toRun, query, 20);

/** GET /api/v1/backup/drills — restore-drill history, newest first. */
export const listRestoreDrills = (db, query) =>
  listPage(db, 'restore_drills', 'executed_at DESC, drill_id DESC', toDrill, query, 20);

/** POST /api/v1/backup/drills — an Admin records a completed restore drill (audited). */
export async function recordRestoreDrill(db, body, actor, audit) {
  const e = new FieldErrors();
  const executedAt = checkDate(body?.executedAt, 'executedAt', e);
  const durationMinutes = body?.durationMinutes;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    e.add('durationMinutes', 'OUT_OF_RANGE');
  }
  const backupId = body?.backupId ?? null;
  if (backupId !== null && !isUuid(backupId)) e.add('backupId', 'INVALID_VALUE');
  const notes = typeof body?.notes === 'string' ? body.notes.trim() : '';
  if (!notes) e.add('notes', 'REQUIRED');
  else if (notes.length > 1000) e.add('notes', 'TOO_LONG');
  e.throwIfAny();

  const rtoMet = durationMinutes <= RTO_TARGET_MINUTES;
  try {
    const { rows: [row] } = await db.query(
      `INSERT INTO restore_drills (executed_at, duration_minutes, backup_id, rto_met, notes, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [executedAt, durationMinutes, backupId, rtoMet, notes, actor.userId],
    );
    await recordAudit(db, {
      ...audit,
      action: 'RESTORE_DRILL_RECORDED', resourceType: 'RESTORE_DRILL', resourceId: row.drill_id,
      details: { executedAt: row.executed_at, durationMinutes, rtoMet, backupId },
    });
    return toDrill(row);
  } catch (err) {
    if (err.code === '23503') throw notFound();
    throw err;
  }
}
