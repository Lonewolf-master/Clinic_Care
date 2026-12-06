// WHAT: Reads and updates patient portal credentials and verification state.
// COVERS: Phase 7 portal account persistence
// USES: database query port
export function createPatientPortalAccountModel(db) {
  const columns = `account_id AS "accountId",patient_id AS "patientId",clinic_id AS "clinicId",
    phone_number AS "phoneNumber",password_hash AS "passwordHash",is_verified AS "isVerified",
    is_locked AS "isLocked",failed_attempts AS "failedAttempts",last_login_at AS "lastLoginAt"`;
  return {
    async insert(row) { return (await db.query(`INSERT INTO patient_auth_svc.patient_portal_accounts(patient_id,clinic_id,phone_number,password_hash,is_verified)
      VALUES($1,$2,$3,$4,$5) RETURNING ${columns}`, [row.patientId,row.clinicId,row.phoneNumber,row.passwordHash,row.isVerified ?? false])).rows[0]; },
    async findById(id) { return (await db.query(`SELECT ${columns} FROM patient_auth_svc.patient_portal_accounts WHERE account_id=$1`, [id])).rows[0] ?? null; },
    async findByPatientId(id) { return (await db.query(`SELECT ${columns} FROM patient_auth_svc.patient_portal_accounts WHERE patient_id=$1`, [id])).rows[0] ?? null; },
    async findByIdentifier(value) { return (await db.query(`SELECT ${columns} FROM patient_auth_svc.patient_portal_accounts WHERE clinic_id=$1 OR phone_number=$1 LIMIT 1`, [value])).rows[0] ?? null; },
    async update(id, values) {
      const map = { phoneNumber: 'phone_number', passwordHash: 'password_hash', isVerified: 'is_verified', isLocked: 'is_locked', failedAttempts: 'failed_attempts', lastLoginAt: 'last_login_at' };
      const entries = Object.entries(values).filter(([key]) => map[key]);
      if (!entries.length) return this.findById(id);
      const params = entries.map(([, value]) => value); params.push(id);
      const set = entries.map(([key], i) => `${map[key]}=$${i + 1}`).join(',');
      return (await db.query(`UPDATE patient_auth_svc.patient_portal_accounts SET ${set} WHERE account_id=$${params.length} RETURNING ${columns}`, params)).rows[0] ?? null;
    }
  };
}
