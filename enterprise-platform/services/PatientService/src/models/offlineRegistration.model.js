// WHAT: Persists idempotency keys and provisional-to-real patient mappings.
// COVERS: offline synchronization replay safety
// USES: database query port
export function createOfflineRegistrationModel(db) {
  return {
    async get(key) {
      return (await db.query(`SELECT provisional_patient_id AS "provisionalPatientId",idempotency_key AS "idempotencyKey",
        patient_id AS "patientId",status,created_offline_at AS "createdOfflineAt",processed_at AS "processedAt",result
        FROM patient_svc.offline_registrations WHERE idempotency_key=$1`, [key])).rows[0]
        ?? (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)
          ? (await db.query(`SELECT provisional_patient_id AS "provisionalPatientId",idempotency_key AS "idempotencyKey",
            patient_id AS "patientId",status,created_offline_at AS "createdOfflineAt",processed_at AS "processedAt",result
            FROM patient_svc.offline_registrations WHERE provisional_patient_id=$1`, [key])).rows[0] ?? null : null);
    },
    async insert(row) {
      return db.query(`INSERT INTO patient_svc.offline_registrations
        (provisional_patient_id,idempotency_key,patient_id,status,created_offline_at,processed_at,result)
        VALUES($1,$2,$3,$4,$5,$6,$7)`, [row.provisionalPatientId,row.idempotencyKey,row.patientId,row.status,row.createdOfflineAt,row.processedAt,row.result]);
    }
  };
}
