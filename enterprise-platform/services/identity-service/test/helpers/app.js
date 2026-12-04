import bcrypt from 'bcryptjs';
import { createApp } from '../../src/app.js';
import { createKeyStore } from '../../src/auth/tokens.js';
import { loadConfig } from '../../src/config.js';
import { silentLogger } from '../../src/logger.js';
import { TEST_SCHEMA } from './db.js';

export const PASSWORD = 'Correct-Horse-9!';
let passwordHash;
/** bcrypt cost 12 is slow, so the shared test password is hashed once. */
export const testPasswordHash = async () => (passwordHash ??= await bcrypt.hash(PASSWORD, 12));

/** The real app on the test schema with a temporary RS256 key. */
export async function createTestApp(pool, env = {}) {
  const config = loadConfig({ DB_SCHEMA: TEST_SCHEMA, API_DOCS_ENABLED: 'false', ...env });
  const keys = await createKeyStore(config.jwt, { nodeEnv: 'test', logger: silentLogger });
  return { app: createApp({ config, pool, keys, logger: silentLogger }), config, keys, pool };
}

/** Inserts a user directly (user-management endpoints arrive in batch 2). */
export async function createUser(pool, {
  username = 'nurse_amina', role = 'NURSE', fullName = 'Amina Example', isActive = true,
  mustChangePassword = false, lockedAt = null, failedLoginCount = 0,
} = {}) {
  const { rows: [row] } = await pool.query(
    `INSERT INTO users (username, password_hash, role, full_name, is_active, must_change_password, locked_at, failed_login_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [username, await testPasswordHash(), role, fullName, isActive, mustChangePassword, lockedAt, failedLoginCount],
  );
  return row;
}

export const auditRows = async (pool, action) => (await pool.query(
  `SELECT * FROM audit_logs ${action ? 'WHERE action = $1' : ''} ORDER BY timestamp, audit_id`, action ? [action] : [],
)).rows;
