import { randomUUID } from 'node:crypto';

const CORRELATION_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function correlationMiddleware(req, res, next) {
  const supplied = req.get('x-correlation-id');
  req.correlationId = supplied && CORRELATION_PATTERN.test(supplied) ? supplied : randomUUID();
  res.set('x-correlation-id', req.correlationId);
  next();
}
