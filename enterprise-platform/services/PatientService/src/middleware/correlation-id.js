// WHAT: Accepts a valid correlation UUID or assigns one to the request.
// COVERS: request tracing and response metadata
// USES: Node crypto
import { randomUUID } from 'node:crypto';

export function correlationId(req, res, next) {
  const candidate = req.get('X-Correlation-ID');
  req.requestId = candidate && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate)
    ? candidate : randomUUID();
  res.set('X-Correlation-ID', req.requestId);
  next();
}
