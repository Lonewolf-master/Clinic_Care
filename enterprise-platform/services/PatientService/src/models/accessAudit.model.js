// WHAT: Appends privacy-safe access audit events.
// COVERS: Identity audit-log-compatible model boundary
// USES: database query port
export function createAccessAuditModel(db) {
  return { async insert(row) {
    return db.query(`INSERT INTO patient_svc.access_audit_log
      (user_id,role,action,resource_type,resource_id,source_ip,outcome,details,correlation_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [row.userId,row.role,row.action,row.resourceType,row.resourceId,row.sourceIp,row.outcome,row.details,row.correlationId]);
  } };
}
