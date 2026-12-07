const LIMIT = 20;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Stops forwarding to a protected prefix once a client IP has collected `limit` 401 responses from it within the
 * window. Services such as maternity-service durably audit every rejected credential (fail-closed), so unthrottled
 * anonymous requests would each cost a database write. Requests with valid tokens are never counted, so staff who
 * share a clinic IP are only refused after repeated failed authentication from that IP.
 */
function createAuthFailureThrottle({ prefixes, limit = LIMIT, windowMs = WINDOW_MS, now = Date.now } = {}) {
  const failuresByIp = new Map();
  let checksSinceCleanup = 0;
  const protectedPath = (path) => prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

  return (req, res, next) => {
    if (!prefixes?.length || !protectedPath(req.path)) return next();
    const currentTime = now();
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const bucket = failuresByIp.get(clientIp);
    if (bucket && bucket.resetAt > currentTime && bucket.count >= limit) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - currentTime) / 1000))));
      return res.status(429).json({
        status: 'error',
        error: {
          code: 'ERR_RATE_LIMITED',
          message: 'Too many requests without valid credentials. Try again after the indicated delay.',
          requestId: req.headers?.['x-correlation-id'],
          timestamp: new Date(currentTime).toISOString(),
        },
      });
    }
    res.on('finish', () => {
      if (res.statusCode !== 401) return;
      const time = now();
      let current = failuresByIp.get(clientIp);
      if (!current || current.resetAt <= time) {
        current = { count: 0, resetAt: time + windowMs };
        failuresByIp.set(clientIp, current);
      }
      current.count += 1;
    });
    checksSinceCleanup += 1;
    if (checksSinceCleanup >= 100) {
      for (const [ip, entry] of failuresByIp) if (entry.resetAt <= currentTime) failuresByIp.delete(ip);
      checksSinceCleanup = 0;
    }
    return next();
  };
}

module.exports = createAuthFailureThrottle;
