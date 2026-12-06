// WHAT: Wires each PostgreSQL model to the injected database connection.
// COVERS: MVC model registry and transactional model interfaces
// USES: patient and audit model constructors
import { createPatientModel } from './patient.model.js';
import { createOutboxEventModel } from './outboxEvent.model.js';

const accountColumns = `account_id AS "accountId", patient_id AS "patientId", clinic_id AS "clinicId",
 phone_number AS "phoneNumber", password_hash AS "passwordHash", is_verified AS "isVerified",
 is_locked AS "isLocked", failed_attempts AS "failedAttempts", last_login_at AS "lastLoginAt"`;

const simpleModel = (db, table, columns) => ({
  async insert(row) {
    const names = Object.keys(columns).filter((key) => key in row);
    const values = names.map((key) => row[key]);
    const sqlNames = names.map((key) => columns[key]);
    return db.query(`INSERT INTO ${table} (${sqlNames.join(', ')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(', ')})`, values);
  }
});
export function createModels(db) {
  const build = (connection) => ({
    patient: createPatientModel(connection),
    clinicIdCounter: {
      async next(year) {
        const result = await connection.query(`INSERT INTO patient_svc.clinic_id_counters(year,last_value) VALUES($1,1)
          ON CONFLICT(year) DO UPDATE SET last_value = patient_svc.clinic_id_counters.last_value + 1 RETURNING last_value`, [year]);
        if (result.rows[0].last_value > 999999) throw new Error('ID_SEQUENCE_EXHAUSTED');
        return result.rows[0].last_value;
      }
    },
    patientAuditHistory: simpleModel(connection, 'patient_svc.patient_audit_history', {
      patientId: 'patient_id', changedBy: 'changed_by', changeType: 'change_type',
      previousValues: 'previous_values', newValues: 'new_values', changedAt: 'changed_at'
    }),
    accessAudit: simpleModel(connection, 'patient_svc.access_audit_log', {
      userId: 'user_id', role: 'role', action: 'action', resourceType: 'resource_type',
      resourceId: 'resource_id', sourceIp: 'source_ip', outcome: 'outcome', details: 'details', correlationId: 'correlation_id'
    }),
    outboxEvent: createOutboxEventModel(connection, db),
    offlineRegistration: {
      async get(key) {
        let row = (await connection.query(`SELECT provisional_patient_id AS "provisionalPatientId",idempotency_key AS "idempotencyKey",
          patient_id AS "patientId",status,created_offline_at AS "createdOfflineAt",processed_at AS "processedAt",result
          FROM patient_svc.offline_registrations WHERE idempotency_key=$1`, [key])).rows[0];
        if (!row && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
          row = (await connection.query(`SELECT provisional_patient_id AS "provisionalPatientId",idempotency_key AS "idempotencyKey",
            patient_id AS "patientId",status,created_offline_at AS "createdOfflineAt",processed_at AS "processedAt",result
            FROM patient_svc.offline_registrations WHERE provisional_patient_id=$1`, [key])).rows[0];
        }
        return row ? { ...row, result: row.result } : null;
      },
      async insert(key, row) {
        return connection.query(`INSERT INTO patient_svc.offline_registrations
          (provisional_patient_id,idempotency_key,patient_id,status,created_offline_at,processed_at,result)
          VALUES($1,$2,$3,$4,$5,$6,$7)`, [row.provisionalPatientId,key,row.patientId,row.status,row.createdOfflineAt,row.processedAt,row.result]);
      }
    },
    patientPortalAccount: {
      async insert(row) {
        const result = await connection.query(`INSERT INTO patient_auth_svc.patient_portal_accounts
          (patient_id,clinic_id,phone_number,password_hash,is_verified) VALUES($1,$2,$3,$4,$5) RETURNING ${accountColumns}`,
        [row.patientId,row.clinicId,row.phoneNumber,row.passwordHash,row.isVerified ?? false]);
        return result.rows[0];
      },
      async findById(id) { return (await connection.query(`SELECT ${accountColumns} FROM patient_auth_svc.patient_portal_accounts WHERE account_id=$1`, [id])).rows[0] ?? null; },
      async findByPatientId(id) { return (await connection.query(`SELECT ${accountColumns} FROM patient_auth_svc.patient_portal_accounts WHERE patient_id=$1`, [id])).rows[0] ?? null; },
      async findByIdentifier(value) { return (await connection.query(`SELECT ${accountColumns} FROM patient_auth_svc.patient_portal_accounts WHERE clinic_id=$1 OR phone_number=$1 LIMIT 1`, [value])).rows[0] ?? null; },
      async update(id, values) {
        const mapping = { phoneNumber: 'phone_number', passwordHash: 'password_hash', isVerified: 'is_verified', isLocked: 'is_locked', failedAttempts: 'failed_attempts', lastLoginAt: 'last_login_at' };
        const entries = Object.entries(values).filter(([key]) => mapping[key]);
        if (!entries.length) return this.findById(id);
        const params = entries.map(([, value]) => value); params.push(id);
        const setters = entries.map(([key], index) => `${mapping[key]}=$${index + 1}`);
        return (await connection.query(`UPDATE patient_auth_svc.patient_portal_accounts SET ${setters.join(',')} WHERE account_id=$${params.length} RETURNING ${accountColumns}`, params)).rows[0] ?? null;
      },
      async updateByPatientId(id, values) {
        const account = await this.findByPatientId(id);
        return account ? this.update(account.accountId, values) : null;
      }
    },
    refreshToken: {
      async insert(row) { return connection.query(`INSERT INTO patient_auth_svc.patient_refresh_tokens(account_id,token_hash,expires_at) VALUES($1,$2,$3)`, [row.accountId,row.tokenHash,row.expiresAt]); },
      async find(hash) { return (await connection.query(`SELECT token_id AS "tokenId",account_id AS "accountId",token_hash AS "tokenHash",expires_at AS "expiresAt",revoked_at AS "revokedAt" FROM patient_auth_svc.patient_refresh_tokens WHERE token_hash=$1`, [hash])).rows[0] ?? null; },
      async revoke(id, at) { return connection.query(`UPDATE patient_auth_svc.patient_refresh_tokens SET revoked_at=$2 WHERE token_id=$1`, [id,at]); },
      async revokeAll(id, at) { return connection.query(`UPDATE patient_auth_svc.patient_refresh_tokens SET revoked_at=$2 WHERE account_id=$1 AND revoked_at IS NULL`, [id,at]); }
    },
    otpCode: {
      async latest(accountId, purpose) { return (await connection.query(`SELECT otp_id AS "otpId",account_id AS "accountId",purpose,code_hmac AS "codeHmac",expires_at AS "expiresAt",attempts,consumed_at AS "consumedAt",created_at AS "createdAt" FROM patient_auth_svc.patient_otp_codes WHERE account_id=$1 AND purpose=$2 ORDER BY created_at DESC LIMIT 1`, [accountId,purpose])).rows[0] ?? null; },
      async insert(row) { return connection.query(`INSERT INTO patient_auth_svc.patient_otp_codes(account_id,purpose,code_hmac,expires_at,created_at) VALUES($1,$2,$3,$4,$5)`, [row.accountId,row.purpose,row.codeHmac,row.expiresAt,row.createdAt]); },
      async update(id, values) {
        const mapping = { attempts: 'attempts', consumedAt: 'consumed_at' };
        const entries = Object.entries(values).filter(([key]) => mapping[key]);
        const params = entries.map(([, value]) => value); params.push(id);
        const setters = entries.map(([key], index) => `${mapping[key]}=$${index + 1}`);
        return connection.query(`UPDATE patient_auth_svc.patient_otp_codes SET ${setters.join(',')} WHERE otp_id=$${params.length}`, params);
      }
    },
    async withTransaction(work) { return db.withTransaction((tx) => work(build(tx))); }
  });
  return build(db);
}
