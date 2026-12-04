import { randomUUID } from 'node:crypto';

/**
 * Gives every request an id for the response envelope, audit records and logs.
 * Reuses the gateway's X-Correlation-ID (SRS-INT-24), else X-Request-Id, else a new UUID,
 * and echoes it back in both headers.
 */
export function requestId(req, res, next) {
  const incoming = req.get('x-correlation-id') || req.get('x-request-id');
  req.id = incoming && incoming.length <= 100 ? incoming : randomUUID();
  res.set('X-Correlation-ID', req.id);
  res.set('X-Request-Id', req.id);
  next();
}

function meta(req) {
  return { requestId: req.id, timestamp: new Date().toISOString() };
}

/** Standard success envelope (CC-M2-SPEC-v1.0 §4). */
export function sendSuccess(req, res, data, httpStatus = 200) {
  return res.status(httpStatus).json({ status: 'success', data, meta: meta(req) });
}

/** Standard error envelope; `code` is the spec's error code, e.g. SLOT_UNAVAILABLE. */
export function sendError(req, res, httpStatus, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(httpStatus).json({ status: 'error', data: null, error, meta: meta(req) });
}
