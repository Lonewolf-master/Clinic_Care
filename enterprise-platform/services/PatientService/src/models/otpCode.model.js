// WHAT: Stores HMAC-only OTP challenges with attempt and consumption state.
// COVERS: Phase 7 one-time verification codes
// USES: database query port
export function createOtpCodeModel(db) {
  return {
    async latest(accountId, purpose) { return (await db.query(`SELECT otp_id AS "otpId",account_id AS "accountId",purpose,
      code_hmac AS "codeHmac",expires_at AS "expiresAt",attempts,consumed_at AS "consumedAt",created_at AS "createdAt"
      FROM patient_auth_svc.patient_otp_codes WHERE account_id=$1 AND purpose=$2 ORDER BY created_at DESC LIMIT 1`, [accountId,purpose])).rows[0] ?? null; },
    async insert(row) { return db.query(`INSERT INTO patient_auth_svc.patient_otp_codes(account_id,purpose,code_hmac,expires_at) VALUES($1,$2,$3,$4)`,
      [row.accountId,row.purpose,row.codeHmac,row.expiresAt]); },
    async update(id, values) {
      const entries = Object.entries(values).filter(([key]) => ['attempts','consumedAt'].includes(key));
      const params = entries.map(([, value]) => value); params.push(id);
      const setters = entries.map(([key], index) => `${key === 'consumedAt' ? 'consumed_at' : key}=$${index + 1}`);
      return db.query(`UPDATE patient_auth_svc.patient_otp_codes SET ${setters.join(',')} WHERE otp_id=$${params.length}`, params);
    }
  };
}
