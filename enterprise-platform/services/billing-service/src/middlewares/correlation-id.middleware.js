import { randomUUID } from 'node:crypto';
import { badRequest } from '../domain/errors.js';

const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function correlationIdMiddleware(req, res, next) {
  const suppliedId = req.get('x-correlation-id');
  if (suppliedId && !CORRELATION_ID_PATTERN.test(suppliedId)) {
    return next(badRequest('X-Correlation-ID contains unsupported characters or is too long.'));
  }

  req.correlationId = suppliedId || randomUUID();
  res.setHeader('X-Correlation-ID', req.correlationId);
  return next();
}
