import { SYSTEM_ROLE, SYSTEM_USER_ID, recordAudit } from '../audit/records.js';
import { hashPassword, passwordProblem } from '../auth/passwords.js';
import { withTransaction } from '../db/pool.js';
import { effectivePermissions } from '../permissions/catalog.js';

const USERNAME = /^[a-z0-9_]{4,50}$/;

/**
 * Creates the first ADMIN when none exists (migrations.md V005), from BOOTSTRAP_ADMIN_USERNAME /
 * BOOTSTRAP_ADMIN_PASSWORD. The account must change its password at first login. Does nothing
 * when an Admin already exists, so the variables can be removed after first start.
 * Returns 'created' | 'exists' | 'skipped'.
 */
export async function ensureBootstrapAdmin({ pool, config, logger }) {
  const { rows } = await pool.query(`SELECT 1 FROM users WHERE roles @> ARRAY['ADMIN']::text[] LIMIT 1`);
  if (rows.length) return 'exists';

  const { username, password, fullName } = config.bootstrapAdmin;
  if (!username || !password) {
    logger.warn('no ADMIN account exists and BOOTSTRAP_ADMIN_USERNAME / BOOTSTRAP_ADMIN_PASSWORD are not set');
    return 'skipped';
  }
  if (!USERNAME.test(username)) throw new Error('BOOTSTRAP_ADMIN_USERNAME must be 4–50 characters of a–z, 0–9 and _');
  if (passwordProblem(password)) throw new Error('BOOTSTRAP_ADMIN_PASSWORD does not meet SRS-BRL-08 (≥ 8 chars, upper case, digit, special)');

  const hash = await hashPassword(password, config.bcryptCost);
  return withTransaction(pool, async (client) => {
    // Serialises replicas starting together; the second one then sees the Admin and stops.
    await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('identity-bootstrap-admin', 0))`);
    const { rows: again } = await client.query(`SELECT 1 FROM users WHERE roles @> ARRAY['ADMIN']::text[] LIMIT 1`);
    if (again.length) return 'exists';
    const { rows: [admin] } = await client.query(
      `INSERT INTO users
         (username, password_hash, role, roles, profiles, permissions, denied_permissions, full_name,
          mfa_enabled, must_change_password, activated_at)
       VALUES ($1, $2, 'ADMIN', ARRAY['ADMIN']::text[], ARRAY['ADMIN'], $3, '{}', $4, TRUE, TRUE, NOW())
       RETURNING user_id`,
      [username, hash, effectivePermissions(['ADMIN']), fullName],
    );
    await recordAudit(client, {
      actorId: SYSTEM_USER_ID, actorRole: SYSTEM_ROLE, action: 'USER_CREATED', resourceType: 'USER',
      resourceId: admin.user_id, sourceIp: 'localhost', details: { role: 'ADMIN', bootstrap: true },
    });
    logger.info('bootstrap ADMIN account created; it must change its password at first login', { userId: admin.user_id });
    return 'created';
  });
}
