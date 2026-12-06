// WHAT: Allocates the next clinic identifier counter inside a transaction.
// COVERS: unique annual clinic identifier sequence
// USES: database query port
export function createClinicIdCounterModel(db) {
  return { async next(year) {
    const result = await db.query(`INSERT INTO patient_svc.clinic_id_counters(year,last_value) VALUES($1,1)
      ON CONFLICT(year) DO UPDATE SET last_value=patient_svc.clinic_id_counters.last_value+1 RETURNING last_value`, [year]);
    return result.rows[0].last_value;
  } };
}
