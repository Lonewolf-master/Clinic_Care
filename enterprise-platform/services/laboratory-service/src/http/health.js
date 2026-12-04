import { pendingMigrations } from '../db/migrate.js';
import { sendError, sendSuccess } from './envelope.js';

const SERVICE = 'laboratory-svc';

/**
 * AGENTS.md §10.2: liveness (process up, never touches the database) vs readiness
 * (PostgreSQL answers and every migration is applied). Unauthenticated, mounted before auth.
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
      // checks already record what failed
    }
    const ok = checks.database === 'up' && checks.migrations === 'applied';
    const body = { service: SERVICE, status: ok ? 'ready' : 'not_ready', checks };
    return ok ? sendSuccess(req, res, body) : sendError(req, res, 503, 'ERR_SERVICE_UNAVAILABLE', 'NOT_READY', null, { details: body });
  };
  app.get('/health/ready', ready);
  app.get('/health', ready); // health path named in audit-and-observability.md; same as ready
}
