/**
 * Structured JSON logs to stdout (SRS-INT-24, AGENTS.md §10.5): one line per entry with
 * timestamp, severity, service, environment, message and context such as correlationId.
 * Never pass tokens, request bodies, or patient names/phones/reasons in `context`.
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger({ service = 'appointment-svc', env = 'development', level = 'info', write = (line) => process.stdout.write(`${line}\n`), base = {} } = {}) {
  const min = LEVELS[level] ?? LEVELS.info;
  const log = (severity, message, context = {}) => {
    if (LEVELS[severity] < min) return;
    const entry = { timestamp: new Date().toISOString(), level: severity, service, env, message, ...base, ...context };
    if (context.err instanceof Error) {
      entry.err = { name: context.err.name, message: context.err.message, code: context.err.code, stack: context.err.stack };
    }
    write(JSON.stringify(entry));
  };
  return {
    debug: (m, c) => log('debug', m, c),
    info: (m, c) => log('info', m, c),
    warn: (m, c) => log('warn', m, c),
    error: (m, c) => log('error', m, c),
    child: (extra) => createLogger({ service, env, level, write, base: { ...base, ...extra } }),
  };
}

/** Logger that drops everything (tests). */
export const silentLogger = { debug() {}, info() {}, warn() {}, error() {}, child() { return silentLogger; } };

/**
 * One access-log line per request after it finishes: method, route path (no query
 * string — it can hold patient ids), status, duration, role and correlation id.
 */
export function requestLogger(logger) {
  return (req, res, next) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const status = res.statusCode;
      logger[status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info']('request', {
        correlationId: req.id,
        method: req.method,
        path: req.baseUrl + (req.route?.path ?? req.path),
        status,
        durationMs: Number(process.hrtime.bigint() - started) / 1e6,
        userRole: req.user?.role ?? null,
      });
    });
    next();
  };
}

/** Process-wide default for modules constructed without an injected logger. */
export const defaultLogger = createLogger({
  env: process.env.NODE_ENV || 'development',
  level: ['debug', 'info', 'warn', 'error'].includes(process.env.LOG_LEVEL) ? process.env.LOG_LEVEL : 'info',
});
