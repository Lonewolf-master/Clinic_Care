import { AppError } from '../utils/errors.js';

const EMPTY_PROJECTION = { status: 'NO_EVENTS', lastEventProcessedAt: null, eventCount: '0' };

export class ReportingRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async checkReady() {
    const result = await this.pool.query(`
      SELECT
        to_regclass('public.reporting_event_inbox') IS NOT NULL AS inbox,
        to_regclass('public.daily_patient_registration_facts') IS NOT NULL AS registrations,
        to_regclass('public.daily_clinical_facts') IS NOT NULL AS clinical,
        to_regclass('public.daily_lab_facts') IS NOT NULL AS lab,
        to_regclass('public.daily_pharmacy_facts') IS NOT NULL AS pharmacy,
        to_regclass('public.daily_revenue_facts') IS NOT NULL AS revenue,
        to_regclass('public.report_export_logs') IS NOT NULL AS exports,
        to_regclass('public.report_generation_logs') IS NOT NULL AS generations
    `);
    if (Object.values(result.rows[0]).some((exists) => !exists)) {
      throw new Error('Reporting schema migration is missing');
    }
    return true;
  }

  async projectionStatus() {
    const result = await this.pool.query(`
      SELECT COUNT(*)::text AS "eventCount", MAX(processed_at) AS "lastEventProcessedAt"
      FROM reporting_event_inbox
    `);
    const row = result.rows[0];
    if (row.eventCount === '0') return EMPTY_PROJECTION;
    return { status: 'HAS_EVENTS', ...row };
  }

  async getDashboard({ today, days, includeFinancial, includeClinical, includeLab, includePharmacy, includeExecutive }) {
    const result = await this.pool.query(`
      WITH dates AS (
        SELECT generate_series($1::date - ($2::int - 1), $1::date, '1 day'::interval)::date AS report_date
      )
      SELECT
        dates.report_date::text AS date,
        CASE WHEN $6::boolean THEN
          (SELECT COUNT(*)::text FROM daily_patient_registration_facts r WHERE r.report_date = dates.report_date)
        ELSE NULL END AS registrations,
        CASE WHEN $6::boolean THEN
          (SELECT COUNT(*)::text FROM daily_clinical_facts c WHERE c.report_date = dates.report_date)
        ELSE NULL END AS consultations,
        CASE WHEN $6::boolean THEN
          (SELECT AVG(c.wait_time_minutes)::numeric(12,2)::text FROM daily_clinical_facts c
            WHERE c.report_date = dates.report_date AND c.wait_time_minutes IS NOT NULL)
        ELSE NULL END AS "averageWaitMinutes",
        CASE WHEN $3::boolean THEN
          (SELECT COALESCE(SUM(p.amount_xaf), 0)::text FROM daily_revenue_facts p WHERE p.report_date = dates.report_date)
        ELSE NULL END AS "collectedXaf",
        CASE WHEN $4::boolean THEN
          (SELECT COUNT(*)::text FROM daily_lab_facts l WHERE l.report_date = dates.report_date)
        ELSE NULL END AS "labTests",
        CASE WHEN $5::boolean THEN
          (SELECT COALESCE(SUM(p.quantity), 0)::text FROM daily_pharmacy_facts p WHERE p.report_date = dates.report_date)
        ELSE NULL END AS "dispensedUnits"
      FROM dates
      ORDER BY dates.report_date
    `, [today, days, includeFinancial, includeLab, includePharmacy, includeClinical]);

    const todayRow = result.rows[result.rows.length - 1] || null;
    let topDiagnoses;
    if (includeClinical) {
      const diagnoses = await this.pool.query(`
        SELECT code AS "icd10Code", COUNT(*)::text AS diagnoses
        FROM daily_clinical_facts c
        CROSS JOIN LATERAL unnest(c.icd10_codes) AS code
        WHERE c.report_date = $1::date
        GROUP BY code
        ORDER BY COUNT(*) DESC, code
        LIMIT 10
      `, [today]);
      topDiagnoses = diagnoses.rows;
    }
    return {
      clinicDate: today,
      metrics: {
        ...(includeClinical && { registrations: todayRow?.registrations ?? '0' }),
        ...(includeClinical && { consultationsCompleted: todayRow?.consultations ?? '0' }),
        ...(includeClinical && { averageWaitMinutes: todayRow?.averageWaitMinutes ?? null }),
        ...(includeClinical && { topDiagnoses }),
        ...(includeFinancial && { collectedXaf: todayRow?.collectedXaf ?? '0' }),
        ...(includeLab && { labTests: todayRow?.labTests ?? '0' }),
        ...(includePharmacy && { dispensedUnits: todayRow?.dispensedUnits ?? '0' }),
        ...(includeExecutive && { activeQueueLength: null }),
      },
      trends: result.rows.map((row) => ({
        date: row.date,
        ...(includeClinical && { registrations: row.registrations }),
        ...(includeClinical && { consultationsCompleted: row.consultations }),
        ...(includeFinancial && { collectedXaf: row.collectedXaf }),
        ...(includeLab && { labTests: row.labTests }),
        ...(includePharmacy && { dispensedUnits: row.dispensedUnits }),
      })),
      coverage: {
        ...(includeExecutive && {
          activeQueueLength: 'UNAVAILABLE',
          billedGrossXaf: 'UNAVAILABLE',
          discountsXaf: 'UNAVAILABLE',
          outstandingBalanceXaf: 'UNAVAILABLE',
          departmentalRevenue: 'UNAVAILABLE',
        }),
        ...(includePharmacy && { inventoryValuation: 'UNAVAILABLE', lowStock: 'UNAVAILABLE', nearExpiry: 'UNAVAILABLE' }),
      },
    };
  }

  async getAttendance(filters) {
    const result = await this.pool.query(`
      SELECT encounter_type AS "encounterType", sex, age_cohort AS "ageCohort", COUNT(*)::text AS encounters
      FROM daily_clinical_facts
      WHERE report_date BETWEEN $1::date AND $2::date
        AND ($3::text IS NULL OR encounter_type = $3)
        AND ($4::text IS NULL OR sex = $4)
        AND ($5::text IS NULL OR age_cohort = $5)
      GROUP BY encounter_type, sex, age_cohort
      ORDER BY encounter_type, sex, age_cohort
    `, [filters.startDate, filters.endDate, filters.encounterType ?? null, filters.sex ?? null, filters.ageCohort ?? null]);
    const registrations = await this.pool.query(`
      SELECT sex, age_cohort AS "ageCohort", COUNT(*)::text AS registrations
      FROM daily_patient_registration_facts
      WHERE report_date BETWEEN $1::date AND $2::date
        AND ($3::text IS NULL OR sex = $3)
        AND ($4::text IS NULL OR age_cohort = $4)
      GROUP BY sex, age_cohort
      ORDER BY sex, age_cohort
    `, [filters.startDate, filters.endDate, filters.sex ?? null, filters.ageCohort ?? null]);
    return {
      totalCompletedEncounters: result.rows.reduce((total, row) => total + BigInt(row.encounters), 0n).toString(),
      breakdown: result.rows,
      registrations: registrations.rows,
      newVsReturningPatients: 'UNAVAILABLE',
    };
  }

  async getMorbidity(filters) {
    const result = await this.pool.query(`
      SELECT code AS "icd10Code", sex, age_cohort AS "ageCohort", COUNT(*)::text AS diagnoses
      FROM daily_clinical_facts c
      CROSS JOIN LATERAL unnest(c.icd10_codes) AS code
      WHERE c.report_date BETWEEN $1::date AND $2::date
        AND ($3::text IS NULL OR c.sex = $3)
        AND ($4::text IS NULL OR c.age_cohort = $4)
      GROUP BY code, sex, age_cohort
      ORDER BY COUNT(*) DESC, code, age_cohort, sex
      LIMIT 100
    `, [filters.startDate, filters.endDate, filters.sex ?? null, filters.ageCohort ?? null]);
    return { diagnoses: result.rows };
  }

  async getRevenue(filters) {
    const result = await this.pool.query(`
      SELECT payment_method AS "paymentMethod", COUNT(*)::text AS transactions,
        COALESCE(SUM(amount_xaf), 0)::text AS "collectedXaf"
      FROM daily_revenue_facts
      WHERE report_date BETWEEN $1::date AND $2::date
        AND ($3::text IS NULL OR payment_method = $3)
      GROUP BY payment_method
      ORDER BY payment_method
    `, [filters.startDate, filters.endDate, filters.paymentMethod ?? null]);
    const total = result.rows.reduce((sum, row) => sum + BigInt(row.collectedXaf), 0n).toString();
    return {
      currency: 'XAF',
      collectedXaf: total,
      byPaymentMethod: result.rows,
      coverage: {
        billedGrossXaf: 'UNAVAILABLE',
        discountsXaf: 'UNAVAILABLE',
        outstandingBalanceXaf: 'UNAVAILABLE',
        creditNotesXaf: 'UNAVAILABLE',
        departmentalRevenue: 'UNAVAILABLE',
      },
    };
  }

  async getLabTat(filters) {
    const result = await this.pool.query(`
      SELECT test_type AS "testType", COUNT(*)::text AS tests,
        COUNT(*) FILTER (WHERE is_abnormal)::text AS "abnormalTests",
        ROUND(COUNT(*) FILTER (WHERE is_abnormal) * 100.0 / NULLIF(COUNT(*), 0), 2)::text AS "abnormalRatePercent",
        ROUND(AVG(tat_minutes), 2)::text AS "meanTatMinutes",
        percentile_cont(0.5) WITHIN GROUP (ORDER BY tat_minutes)::numeric(12,2)::text AS "medianTatMinutes"
      FROM daily_lab_facts
      WHERE report_date BETWEEN $1::date AND $2::date
        AND ($3::text IS NULL OR test_type = $3)
      GROUP BY test_type
      ORDER BY COUNT(*) DESC, test_type
      LIMIT 100
    `, [filters.startDate, filters.endDate, filters.testType ?? null]);
    return { testsByType: result.rows };
  }

  async getPharmacy(filters) {
    const result = await this.pool.query(`
      SELECT medication_code AS "medicationCode", medication_name AS "medicationName",
        SUM(quantity)::text AS "dispensedQuantity"
      FROM daily_pharmacy_facts
      WHERE report_date BETWEEN $1::date AND $2::date
      GROUP BY medication_code, medication_name
      ORDER BY SUM(quantity) DESC, medication_code
      LIMIT 100
    `, [filters.startDate, filters.endDate]);
    return {
      topDispensedMedications: result.rows,
      coverage: { currentStockValueXaf: 'UNAVAILABLE', lowStockItems: 'UNAVAILABLE', nearExpiryBatches: 'UNAVAILABLE' },
    };
  }

  async getWaitTimes(filters) {
    const result = await this.pool.query(`
      SELECT report_date::text AS date,
        COUNT(wait_time_minutes)::text AS "waitObservations",
        ROUND(AVG(wait_time_minutes), 2)::text AS "averageWaitMinutes",
        percentile_cont(0.9) WITHIN GROUP (ORDER BY wait_time_minutes)
          FILTER (WHERE wait_time_minutes IS NOT NULL)::numeric(12,2)::text AS "p90WaitMinutes",
        COUNT(consultation_duration_minutes)::text AS "durationObservations",
        ROUND(AVG(consultation_duration_minutes), 2)::text AS "averageConsultationDurationMinutes"
      FROM daily_clinical_facts
      WHERE report_date BETWEEN $1::date AND $2::date
      GROUP BY report_date
      ORDER BY report_date
    `, [filters.startDate, filters.endDate]);
    return {
      byDay: result.rows,
      departmentBreakdown: 'UNAVAILABLE',
    };
  }

  async recordExport(entry) {
    await this.pool.query(`
      INSERT INTO report_export_logs
        (export_id, user_id, report_type, filters, format, language, generated_at, correlation_id)
      VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
    `, [
      entry.exportId,
      entry.userId,
      entry.reportType,
      JSON.stringify(entry.filters),
      entry.format,
      entry.language,
      entry.generatedAt,
      entry.correlationId,
    ]);
  }

  async recordGeneration(entry) {
    await this.pool.query(`
      INSERT INTO report_generation_logs
        (generation_id, user_id, report_type, filters, generated_at, correlation_id)
      VALUES ($1, $2, $3, $4::jsonb, $5, $6)
    `, [
      entry.generationId,
      entry.userId,
      entry.reportType,
      JSON.stringify(entry.filters),
      entry.generatedAt,
      entry.correlationId,
    ]);
  }

  async projectEvent(event, payloadHash, projection) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(`
        INSERT INTO reporting_event_inbox
          (event_id, event_type, producer_service, occurred_at, correlation_id, payload_hash)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id
      `, [event.eventId, event.eventType, projection.producerService, event.occurredAt, event.correlationId, payloadHash]);
      if (inserted.rowCount === 0) {
        const existing = await client.query('SELECT payload_hash FROM reporting_event_inbox WHERE event_id = $1 FOR SHARE', [event.eventId]);
        if (existing.rows[0]?.payload_hash !== payloadHash) {
          throw new AppError(409, 'ERR_CONFLICT', 'Event ID was already used with a different payload');
        }
        await client.query('COMMIT');
        return { duplicate: true };
      }

      await client.query(projection.sql, [event.eventId, ...projection.values]);
      await client.query('COMMIT');
      return { duplicate: false };
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') {
        throw new AppError(409, 'ERR_CONFLICT', 'Source record was already projected under another event ID');
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
