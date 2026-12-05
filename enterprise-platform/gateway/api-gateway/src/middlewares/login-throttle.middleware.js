const LIMIT = 10;
const WINDOW_MS = 15 * 60 * 1000;
const LOGIN_PATHS = new Set(['/api/v1/auth/login', '/api/v1/auth/mfa/verify']);

function createLoginThrottle({ limit = LIMIT, windowMs = WINDOW_MS, now = Date.now } = {}) {
  const attemptsByIp = new Map();
  let requestsSinceCleanup = 0;

  return (req, res, next) => {
    if (!LOGIN_PATHS.has(req.path)) return next();

    const currentTime = now();
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    let attempts = attemptsByIp.get(clientIp);
    if (!attempts || attempts.resetAt <= currentTime) {
      attempts = { count: 0, resetAt: currentTime + windowMs };
      attemptsByIp.set(clientIp, attempts);
    }

    if (attempts.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((attempts.resetAt - currentTime) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.setHeader('RateLimit-Limit', String(limit));
      res.setHeader('RateLimit-Remaining', '0');
      res.setHeader('RateLimit-Reset', String(Math.ceil(attempts.resetAt / 1000)));
      return res.status(429).json({
        status: 'error',
        error: {
          code: 'ERR_RATE_LIMITED',
          message: 'Too many sign-in attempts. Try again after the indicated delay.',
          requestId: req.headers?.['x-correlation-id'],
          timestamp: new Date(currentTime).toISOString(),
        },
      });
    }

    attempts.count += 1;
    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(limit - attempts.count));
    res.setHeader('RateLimit-Reset', String(Math.ceil(attempts.resetAt / 1000)));

    requestsSinceCleanup += 1;
    if (requestsSinceCleanup >= 100) {
      for (const [ip, bucket] of attemptsByIp) {
        if (bucket.resetAt <= currentTime) attemptsByIp.delete(ip);
      }
      requestsSinceCleanup = 0;
    }

    return next();
  };
}

module.exports = createLoginThrottle;