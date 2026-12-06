// WHAT: Stores one-way refresh token hashes and supports revocation.
// COVERS: Phase 7 refresh-token rotation and replay detection
// USES: database query port
export function createRefreshTokenModel(db) {
  return {
    async insert(row) { return db.query(`INSERT INTO patient_auth_svc.patient_refresh_tokens(account_id,token_hash,expires_at) VALUES($1,$2,$3)`, [row.accountId,row.tokenHash,row.expiresAt]); },
    async find(hash) { return (await db.query(`SELECT token_id AS "tokenId",account_id AS "accountId",token_hash AS "tokenHash",expires_at AS "expiresAt",revoked_at AS "revokedAt" FROM patient_auth_svc.patient_refresh_tokens WHERE token_hash=$1`, [hash])).rows[0] ?? null; },
    async revoke(id, at) { return db.query(`UPDATE patient_auth_svc.patient_refresh_tokens SET revoked_at=$2 WHERE token_id=$1`, [id,at]); },
    async revokeAll(id, at) { return db.query(`UPDATE patient_auth_svc.patient_refresh_tokens SET revoked_at=$2 WHERE account_id=$1 AND revoked_at IS NULL`, [id,at]); }
  };
}
