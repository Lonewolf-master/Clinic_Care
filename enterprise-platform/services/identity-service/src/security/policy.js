// WHAT: Configurable security policy (FR-ADM-03 password rules, FR-ADM-06 idle timeout, FR-IDN-04
// 2FA enforcement) stored as a singleton row (migration 016).
// COVERS: security policy read/update with validation and auditing
// USES: passwords (baseline defaults), audit records, http errors
import { recordAudit } from '../audit/records.js';
import { DEFAULT_PASSWORD_POLICY } from '../auth/passwords.js';
import { FieldErrors } from '../http/errors.js';

const FALLBACK_POLICY = Object.freeze({
  ...DEFAULT_PASSWORD_POLICY,
  mfaRequired: false,
  sessionIdleTimeoutMinutes: 15,
});

const rowToPolicy = (row) => ({
  minPasswordLength: row.min_password_length,
  requireUppercase: row.require_uppercase,
  requireLowercase: row.require_lowercase,
  requireDigit: row.require_digit,
  requireSpecial: row.require_special,
  mfaRequired: row.mfa_required,
  sessionIdleTimeoutMinutes: row.session_idle_timeout_minutes,
});

const FIELDS = {
  minPasswordLength: { column: 'min_password_length', type: 'int', min: 8, max: 64 },
  requireUppercase: { column: 'require_uppercase', type: 'bool' },
  requireLowercase: { column: 'require_lowercase', type: 'bool' },
  requireDigit: { column: 'require_digit', type: 'bool' },
  requireSpecial: { column: 'require_special', type: 'bool' },
  mfaRequired: { column: 'mfa_required', type: 'bool' },
  sessionIdleTimeoutMinutes: { column: 'session_idle_timeout_minutes', type: 'int', min: 5, max: 30 },
};

/** The policy in force. `db` accepts a pool or a transaction client. */
export async function getPolicy(db) {
  const { rows: [row] } = await db.query('SELECT * FROM security_policy WHERE id = 1');
  return row ? rowToPolicy(row) : { ...FALLBACK_POLICY };
}

/**
 * PUT /api/v1/security/policy — Admin only. Accepts any subset of the policy fields, validates
 * types and ranges, refuses a policy with every character-class rule disabled (FR-ADM-03), records
 * SECURITY_POLICY_CHANGED and returns the policy in force.
 */
export async function updatePolicy(db, body, actor, audit) {
  const current = await getPolicy(db);
  const e = new FieldErrors();
  const changes = [];
  for (const [key, field] of Object.entries(FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(body ?? {}, key)) continue;
    const value = body[key];
    if (field.type === 'bool') {
      if (typeof value !== 'boolean') { e.add(key, 'INVALID_BOOLEAN'); continue; }
    } else if (!Number.isInteger(value) || value < field.min || value > field.max) {
      e.add(key, 'OUT_OF_RANGE'); continue;
    }
    changes.push([field.column, key, value]);
  }
  if (!changes.length && !e.list.length) e.add('body', 'NOTHING_TO_UPDATE');
  const next = { ...current, ...Object.fromEntries(changes.map(([, key, value]) => [key, value])) };
  if (!next.requireUppercase && !next.requireLowercase && !next.requireDigit && !next.requireSpecial) {
    e.add('requireSpecial', 'PASSWORD_POLICY_TOO_WEAK');
  }
  e.throwIfAny();

  await db.query(
    `UPDATE security_policy
        SET ${changes.map(([column], i) => `${column} = $${i + 2}`).join(', ')}, updated_at = NOW(), updated_by = $1
      WHERE id = 1`,
    [actor.userId, ...changes.map(([, , value]) => value)],
  );
  await recordAudit(db, {
    ...audit,
    action: 'SECURITY_POLICY_CHANGED',
    resourceType: 'SECURITY_POLICY',
    resourceId: null,
    details: { fields: Object.fromEntries(changes.map(([, key, value]) => [key, value])) },
  });
  return getPolicy(db);
}
