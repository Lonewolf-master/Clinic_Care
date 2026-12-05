import { randomUUID } from 'node:crypto';
import { t } from './i18n.js';

/** X-Correlation-ID in (or X-Request-Id), same value out; generated when absent (SRS-INT-24). */
export function requestId(req, res, next) {
  const incoming = req.get('x-correlation-id') || req.get('x-request-id');
  req.id = incoming && incoming.length <= 100 ? incoming : randomUUID();
  res.set('X-Correlation-ID', req.id);
  res.set('X-Request-Id', req.id);
  next();
}

/** Success envelope (SRS-INT-11): { status, data, meta: { requestId, timestamp } }. */
export function sendSuccess(req, res, data, httpStatus = 200) {
  return res.status(httpStatus).json({ status: 'success', data, meta: { requestId: req.id, timestamp: new Date().toISOString() } });
}

/**
 * Error envelope (SRS-ERR-01): { status, error: { code, message, fields?, requestId, timestamp } }.
 * `fields` only on 422. Messages are translated; nothing sensitive is ever included.
 */
export function sendError(req, res, httpStatus, code, messageKey, fields, extra, params) {
  const error = { code, message: t(req, messageKey, params) };
  if (httpStatus === 422 && fields?.length) {
    error.fields = fields.map((f) => ({ field: f.field, message: t(req, f.messageKey) }));
  }
  if (extra) Object.assign(error, extra);
  error.requestId = req.id;
  error.timestamp = new Date().toISOString();
  return res.status(httpStatus).json({ status: 'error', error });
}
