/**
 * What migrations/001_reporting_read_model.sql installs that the service relies on: the tables, and the triggers that
 * keep projection facts and report audit logs append-only. Used by the migration runner (before recording a database
 * migrated by hand) and by the readiness check, so neither accepts tables whose integrity triggers are missing.
 */
export const READ_MODEL_TRIGGERS = Object.freeze({
  reporting_event_inbox: 'reporting_event_inbox_immutable',
  daily_patient_registration_facts: 'patient_registration_facts_immutable',
  daily_clinical_facts: 'clinical_facts_immutable',
  daily_lab_facts: 'lab_facts_immutable',
  daily_pharmacy_facts: 'pharmacy_facts_immutable',
  daily_revenue_facts: 'revenue_facts_immutable',
  report_export_logs: 'report_export_logs_immutable',
  report_generation_logs: 'report_generation_logs_immutable',
});

/** Returns the missing tables and missing or disabled triggers, as readable names; empty when complete. */
export async function missingReadModelObjects(queryable) {
  const tables = Object.keys(READ_MODEL_TRIGGERS);
  const { rows } = await queryable.query(
    `SELECT t.name AS table_name,
            to_regclass('public.' || t.name) IS NOT NULL AS table_present,
            EXISTS (
              SELECT 1 FROM pg_trigger g
               WHERE g.tgrelid = to_regclass('public.' || t.name) AND g.tgname = t.trigger_name
                 AND NOT g.tgisinternal AND g.tgenabled <> 'D'
            ) AS trigger_present
       FROM unnest($1::text[], $2::text[]) AS t(name, trigger_name)`,
    [tables, tables.map((table) => READ_MODEL_TRIGGERS[table])],
  );
  const missing = [];
  for (const row of rows) {
    if (!row.table_present) missing.push(`table ${row.table_name}`);
    else if (!row.trigger_present) missing.push(`trigger ${READ_MODEL_TRIGGERS[row.table_name]}`);
  }
  return missing;
}
