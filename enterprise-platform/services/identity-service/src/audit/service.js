import { withTransaction } from '../db/pool.js';
import { FieldErrors } from '../http/errors.js';
import { isNonEmptyString, isUuid, pagination, parseDate } from '../http/validate.js';
import { recordAudit } from './records.js';

const OUTCOMES = ['SUCCESS', 'FAILURE', 'DENIED'];
/** Hard cap on one export, so a careless filter cannot pull the whole log into memory. */
export const EXPORT_MAX_ROWS = 50_000;

const toEntry = (r) => ({
  auditId: r.audit_id,
  timestamp: r.timestamp.toISOString(),
  userId: r.user_id,
  role: r.role,
  action: r.action,
  resourceType: r.resource_type,
  resourceId: r.resource_id,
  sourceIp: r.source_ip,
  outcome: r.outcome,
  details: r.details,
  correlationId: r.correlation_id,
});

/** Builds the WHERE clause for workflows.md §4 filters: from, to, userId, role, action, resourceType, resourceId, outcome. */
function filters(query, e) {
  const where = [];
  const params = [];
  const applied = {};
  const add = (sql, value, name) => { params.push(value); where.push(`${sql} $${params.length}`); applied[name] = query[name]; };

  for (const name of ['from', 'to']) {
    if (query[name] === undefined) continue;
    const d = parseDate(query[name]);
    if (!d) e.add(name, 'INVALID_DATE');
    else add(name === 'from' ? 'timestamp >=' : 'timestamp <=', d, name);
  }
  if (applied.from && applied.to && parseDate(query.to) < parseDate(query.from)) e.add('to', 'DATE_RANGE');
  for (const name of ['userId', 'resourceId']) {
    if (query[name] === undefined) continue;
    if (!isUuid(query[name])) e.add(name, 'INVALID_UUID');
    else add(name === 'userId' ? 'user_id =' : 'resource_id =', query[name], name);
  }
  for (const [name, column] of [['role', 'role'], ['action', 'action'], ['resourceType', 'resource_type']]) {
    if (query[name] === undefined) continue;
    if (typeof query[name] !== 'string' || !/^[A-Za-z_ ]{1,100}$/.test(query[name])) e.add(name, 'INVALID_VALUE');
    else add(`${column} =`, query[name], name);
  }
  if (query.outcome !== undefined) {
    if (!OUTCOMES.includes(query.outcome)) e.add('outcome', 'INVALID_VALUE');
    else add('outcome =', query.outcome, 'outcome');
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params, applied };
}

/** GET /api/v1/audit-logs — FR-IDN-03. Newest first, paginated. */
export async function queryAuditLogs({ pool }, query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination(query, e);
  const { clause, params } = filters(query, e);
  e.throwIfAny();
  const { rows: [{ total }] } = await pool.query(`SELECT count(*)::int AS total FROM audit_logs ${clause}`, params);
  const { rows } = await pool.query(
    `SELECT * FROM audit_logs ${clause} ORDER BY timestamp DESC, audit_id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { items: rows.map(toEntry), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}

const CSV_COLUMNS = ['auditId', 'timestamp', 'userId', 'role', 'action', 'resourceType', 'resourceId', 'sourceIp', 'outcome', 'correlationId', 'details'];

/** One CSV cell: quoted when needed; a leading = + - @ is neutralised so spreadsheets do not run it as a formula. */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * GET /api/v1/audit-logs/export?format=csv — SRS-SEC-14. Same filters as the query. The export
 * itself is recorded as AUDIT_EXPORT (with the filters and row count) in the same transaction
 * that reads the rows. PDF is not implemented yet.
 */
export async function exportAuditLogs({ pool }, query, audit) {
  const e = new FieldErrors();
  const format = query.format ?? 'csv';
  if (format !== 'csv') e.add('format', 'FORMAT_UNSUPPORTED');
  const { clause, params, applied } = filters(query, e);
  e.throwIfAny();

  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM audit_logs ${clause} ORDER BY timestamp, audit_id LIMIT $${params.length + 1}`,
      [...params, EXPORT_MAX_ROWS + 1],
    );
    const truncated = rows.length > EXPORT_MAX_ROWS;
    const entries = rows.slice(0, EXPORT_MAX_ROWS).map(toEntry);
    await recordAudit(client, {
      ...audit, action: 'AUDIT_EXPORT', resourceType: 'AUDIT_LOG',
      details: { format, filters: applied, rowCount: entries.length, truncated },
    });
    const lines = [CSV_COLUMNS.join(','), ...entries.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(','))];
    return { csv: `${lines.join('\r\n')}\r\n`, rowCount: entries.length, truncated };
  });
}

/**
 * POST /api/v1/internal/audit-logs — NFR-SEC-03, events.md §1 (synchronous form of audit.recorded.v1).
 * With `eventId`, a repeat delivery is recognised through processed_events and not stored twice.
 * The timestamp is the server's (a producer cannot back-date entries); the producer's own time is
 * kept as details.occurredAt. Returns { recorded, duplicate }.
 */
export async function appendAudit({ pool }, body, { sourceService, correlationId }) {
  const e = new FieldErrors();
  if (body?.eventId !== undefined && (!isNonEmptyString(body.eventId) || body.eventId.length > 100)) e.add('eventId', 'INVALID_VALUE');
  if (!isUuid(body?.userId)) e.add('userId', body?.userId === undefined ? 'REQUIRED' : 'INVALID_UUID');
  for (const [name, max] of [['role', 30], ['action', 100], ['resourceType', 50], ['sourceIp', 45]]) {
    if (!isNonEmptyString(body?.[name])) e.add(name, 'REQUIRED');
    else if (body[name].length > max) e.add(name, 'TOO_LONG');
  }
  if (body?.resourceId !== undefined && body.resourceId !== null && !isUuid(body.resourceId)) e.add('resourceId', 'INVALID_UUID');
  if (!OUTCOMES.includes(body?.outcome)) e.add('outcome', body?.outcome === undefined ? 'REQUIRED' : 'INVALID_VALUE');
  if (body?.details !== undefined && body.details !== null && (typeof body.details !== 'object' || Array.isArray(body.details))) {
    e.add('details', 'INVALID_VALUE');
  } else if (body?.details && JSON.stringify(body.details).length > 8_000) e.add('details', 'TOO_LONG');
  const occurredAt = body?.timestamp === undefined ? null : parseDate(body.timestamp);
  if (body?.timestamp !== undefined && !occurredAt) e.add('timestamp', 'INVALID_DATE');
  if (body?.correlationId !== undefined && (typeof body.correlationId !== 'string' || body.correlationId.length > 100)) {
    e.add('correlationId', 'INVALID_VALUE');
  }
  e.throwIfAny();

  return withTransaction(pool, async (client) => {
    if (body.eventId) {
      const { rowCount } = await client.query(
        `INSERT INTO processed_events (event_id, event_type) VALUES ($1, 'audit.recorded.v1') ON CONFLICT DO NOTHING`, [body.eventId],
      );
      if (!rowCount) return { recorded: false, duplicate: true };
    }
    const extra = { sourceService, ...(occurredAt ? { occurredAt: occurredAt.toISOString() } : {}) };
    await recordAudit(client, {
      actorId: body.userId, actorRole: body.role, action: body.action, resourceType: body.resourceType,
      resourceId: body.resourceId ?? null, sourceIp: body.sourceIp, outcome: body.outcome,
      details: { ...(body.details ?? {}), ...extra }, correlationId: body.correlationId ?? correlationId,
    });
    return { recorded: true, duplicate: false };
  });
}
