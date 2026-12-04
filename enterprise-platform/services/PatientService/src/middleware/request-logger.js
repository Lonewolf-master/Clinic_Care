// WHAT: Logs only method, route pattern, status, duration, request ID, and actor.
// COVERS: privacy-safe structured request logging
// USES: pino logger and Express response lifecycle
export function requestLogger(logger) {
  return (req, res, next) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
      logger.info({
        method: req.method,
        route: req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched',
        status: res.statusCode,
        durationMs: Math.round(durationMs),
        requestId: req.requestId,
        userId: req.user?.sub
      }, 'HTTP request completed');
    });
    next();
  };
}
