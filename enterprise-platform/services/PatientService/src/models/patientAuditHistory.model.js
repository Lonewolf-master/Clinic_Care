// WHAT: Appends immutable before-and-after patient change history.
// COVERS: demographic history and append-only auditing
// USES: database query port
export function createPatientAuditHistoryModel(db) {
  return { async insert(row) {
    return db.query(`INSERT INTO patient_svc.patient_audit_history
      (patient_id,changed_by,change_type,previous_values,new_values,changed_at) VALUES($1,$2,$3,$4,$5,$6)`,
    [row.patientId,row.changedBy,row.changeType,row.previousValues,row.newValues,row.changedAt]);
  } };
}
