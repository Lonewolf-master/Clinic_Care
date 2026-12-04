import { pendingMigrations } from '../db/migrate.js';
import { sendError, sendSuccess } from './envelope.js';

const SERVICE = 'appointment-svc';

/**
 * AGENTS.md §10.2: liveness (process is up) is separate from readiness (can serve traffic:
 * PostgreSQL answers and every migration is applied). Unauthenticated; mounted before auth.
 */
export function healthRoutes(app, { pool }) {
  app.get('/health/live', (req, res) => sendSuccess(req, res, { service: SERVICE, status: 'alive' }));

  const ready = async (req, res) => {
    const checks = { database: 'down', migrations: 'unknown' };
    try {
      await pool.query('SELECT 1');
      checks.database = 'up';
      checks.migrations = (await pendingMigrations(pool)).length ? 'pending' : 'applied';
    } catch {
      // checks already say what failed
    }
    const ok = checks.database === 'up' && checks.migrations === 'applied';
    const body = { service: SERVICE, status: ok ? 'ready' : 'not_ready', checks };
    return ok ? sendSuccess(req, res, body) : sendError(req, res, 503, 'SERVICE_UNAVAILABLE', 'Not ready', body);
  };
  app.get('/health/ready', ready);
  app.get('/health', ready); // legacy probe path, same as /health/ready
}
