/**
 * What migrations/001_reporting_read_model.sql installs that the service relies on: the tables, and the triggers that
 * keep projection facts and report audit logs append-only. Used by the migration runner (before adopting a database
 * migrated by hand, and after every run) and by the readiness check, so none of them accepts tables whose integrity
 * triggers are missing or would not fire.
 */
const FACT_GUARD = 'prevent_reporting_fact_mutation';
const AUDIT_GUARD = 'prevent_report_audit_log_mutation';

export const READ_MODEL_TRIGGERS = Object.freeze({
  reporting_event_inbox: { trigger: 'reporting_event_inbox_immutable', guard: FACT_GUARD },
  daily_patient_registration_facts: { trigger: 'patient_registration_facts_immutable', guard: FACT_GUARD },
  daily_clinical_facts: { trigger: 'clinical_facts_immutable', guard: FACT_GUARD },
  daily_lab_facts: { trigger: 'lab_facts_immutable', guard: FACT_GUARD },
  daily_pharmacy_facts: { trigger: 'pharmacy_facts_immutable', guard: FACT_GUARD },
  daily_revenue_facts: { trigger: 'revenue_facts_immutable', guard: FACT_GUARD },
  report_export_logs: { trigger: 'report_export_logs_immutable', guard: AUDIT_GUARD },
  report_generation_logs: { trigger: 'report_generation_logs_immutable', guard: AUDIT_GUARD },
});

// pg_trigger.tgtype bits: ROW 1, BEFORE 2, DELETE 8, UPDATE 16 → a row-level BEFORE UPDATE OR DELETE trigger.
const BEFORE_ROW_UPDATE_DELETE = 1 | 2 | 8 | 16;

/**
 * Returns the missing or ineffective objects as readable names; empty when complete. A trigger counts only when it
 * fires in ordinary sessions (tgenabled 'O' origin or 'A' always; 'R' replica-only and 'D' disabled do not), runs
 * BEFORE UPDATE OR DELETE for each row, and calls the public guard function, which must raise an exception.
 */
export async function missingReadModelObjects(queryable) {
  const tables = Object.keys(READ_MODEL_TRIGGERS);
  const { rows } = await queryable.query(
    `SELECT t.name AS table_name,
            to_regclass('public.' || t.name) IS NOT NULL AS table_present,
            EXISTS (
              SELECT 1 FROM pg_trigger g
                JOIN pg_proc p ON p.oid = g.tgfoid
                JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE g.tgrelid = to_regclass('public.' || t.name) AND g.tgname = t.trigger_name
                 AND NOT g.tgisinternal AND g.tgenabled IN ('O', 'A')
                 AND (g.tgtype::int & $4::int) = $4::int
                 AND n.nspname = 'public' AND p.proname = t.guard
                 AND p.prosrc ~* 'raise[[:space:]]+exception'
            ) AS trigger_present
       FROM unnest($1::text[], $2::text[], $3::text[]) AS t(name, trigger_name, guard)`,
    [
      tables,
      tables.map((table) => READ_MODEL_TRIGGERS[table].trigger),
      tables.map((table) => READ_MODEL_TRIGGERS[table].guard),
      BEFORE_ROW_UPDATE_DELETE,
    ],
  );
  const missing = [];
  for (const row of rows) {
    if (!row.table_present) missing.push(`table ${row.table_name}`);
    else if (!row.trigger_present) missing.push(`trigger ${READ_MODEL_TRIGGERS[row.table_name].trigger}`);
  }
  return missing;
}
