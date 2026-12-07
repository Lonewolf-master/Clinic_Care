import { randomUUID } from 'node:crypto';
import { withTransaction } from '../db/pool.js';

const pregnancyColumns = `
  pregnancy_id AS "pregnancyId", patient_id AS "patientId", enrollment_date AS "enrollmentDate",
  lmp_date AS "lmpDate", edd_date AS "eddDate", edd_provenance AS "eddProvenance",
  gravidity, parity, blood_group AS "bloodGroup", rhesus_factor AS "rhesusFactor",
  previous_obstetric_history AS "previousObstetricHistory", status, created_by AS "createdBy",
  created_at AS "createdAt", updated_by AS "updatedBy", updated_at AS "updatedAt"`;
const visitColumns = `
  antenatal_visit_id AS "visitId", pregnancy_id AS "pregnancyId", patient_id AS "patientId",
  visit_number AS "visitNumber", visit_date AS "visitDate",
  gestational_age_weeks AS "gestationalAgeWeeks", observations, risk_flag AS "riskFlag",
  risk_description AS "riskDescription", clinical_notes AS "clinicalNotes",
  next_visit_date AS "nextVisitDate", schedule_override_reason AS "scheduleOverrideReason",
  recorded_by AS "recordedBy", recorded_at AS "recordedAt"`;

export function createMaternityModel(pool) {
  const query = (text, values) => pool.query(text, values);
  return {
    transaction: (work) => withTransaction(pool, (client) => work(createMaternityModel(client))),
    async health() {
      const { rows } = await query("SELECT to_regclass('maternity_db.pregnancies') AS table_name");
      if (!rows[0]?.table_name) throw new Error('Maternity schema is not migrated');
      return true;
    },
    async lockIdempotency(scope, key) {
      await query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${scope}:${key}`]);
      const { rows } = await query(
        'SELECT response_body AS "responseBody" FROM request_idempotency WHERE operation_scope = $1 AND idempotency_key = $2',
        [scope, key],
      );
      return rows[0]?.responseBody ?? null;
    },
    async saveIdempotency(scope, key, responseBody) {
      await query(
        'INSERT INTO request_idempotency (operation_scope, idempotency_key, response_body) VALUES ($1, $2, $3)',
        [scope, key, JSON.stringify(responseBody)],
      );
    },
    async createPregnancy(record) {
      const { rows } = await query(
        `INSERT INTO pregnancies
          (pregnancy_id, patient_id, enrollment_date, lmp_date, edd_date, edd_provenance,
           gravidity, parity, blood_group, rhesus_factor, previous_obstetric_history,
           created_by, updated_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
         RETURNING ${pregnancyColumns}`,
        [record.pregnancyId, record.patientId, record.enrollmentDate, record.lmpDate, record.eddDate,
          record.eddProvenance, record.gravidity, record.parity, record.bloodGroup,
          record.rhesusFactor, record.previousObstetricHistory, record.actorId],
      );
      return rows[0];
    },
    async getPregnancy(pregnancyId) {
      const { rows } = await query(`SELECT ${pregnancyColumns} FROM pregnancies WHERE pregnancy_id = $1`, [pregnancyId]);
      return rows[0] ?? null;
    },
    async listPregnancies(patientId, limit, offset) {
      const { rows } = await query(
        `SELECT ${pregnancyColumns}, count(*) OVER()::integer AS total
           FROM pregnancies WHERE patient_id = $1
          ORDER BY created_at DESC, pregnancy_id LIMIT $2 OFFSET $3`,
        [patientId, limit, offset],
      );
      return { rows: rows.map(({ total: _total, ...row }) => row), total: rows[0]?.total ?? 0 };
    },
    async createSchedule(record) {
      const { rows } = await query(
        `INSERT INTO anc_schedules (pregnancy_id, protocol_id, protocol_version, dating_method, scheduled_dates, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING schedule_id AS "scheduleId", pregnancy_id AS "pregnancyId", protocol_id AS "protocolId",
           protocol_version AS "protocolVersion", dating_method AS "datingMethod", scheduled_dates AS "scheduledDates",
           created_by AS "createdBy", created_at AS "createdAt"`,
        [record.pregnancyId, record.protocolId, record.protocolVersion, record.datingMethod,
          JSON.stringify(record.scheduledDates), record.actorId],
      );
      return rows[0];
    },
    async latestSchedule(pregnancyId) {
      const { rows } = await query(
        `SELECT schedule_id AS "scheduleId", pregnancy_id AS "pregnancyId", protocol_id AS "protocolId",
          protocol_version AS "protocolVersion", dating_method AS "datingMethod", scheduled_dates AS "scheduledDates",
          created_by AS "createdBy", created_at AS "createdAt"
         FROM anc_schedules WHERE pregnancy_id = $1 ORDER BY created_at DESC, schedule_id DESC LIMIT 1`,
        [pregnancyId],
      );
      return rows[0] ?? null;
    },
    async createVisit(record) {
      const { rows } = await query(
        `INSERT INTO antenatal_visits
          (antenatal_visit_id, pregnancy_id, patient_id, visit_number, visit_date, gestational_age_weeks,
           observations, risk_flag, risk_description, clinical_notes, next_visit_date,
           schedule_override_reason, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING ${visitColumns}`,
        [record.visitId, record.pregnancyId, record.patientId, record.visitNumber, record.visitDate,
          record.gestationalAgeWeeks, JSON.stringify(record.observations), record.riskFlag,
          record.riskDescription, record.clinicalNotes, record.nextVisitDate,
          record.scheduleOverrideReason, record.actorId],
      );
      return rows[0];
    },
    async listVisits(pregnancyId, limit, offset) {
      const [countResult, listResult] = await Promise.all([
        query('SELECT count(*)::integer AS total FROM antenatal_visits WHERE pregnancy_id = $1', [pregnancyId]),
        query(
          `SELECT ${visitColumns} FROM antenatal_visits
            WHERE pregnancy_id = $1 ORDER BY visit_date ASC, antenatal_visit_id ASC LIMIT $2 OFFSET $3`,
          [pregnancyId, limit, offset],
        ),
      ]);
      return { rows: listResult.rows, total: countResult.rows[0].total };
    },
    async latestRisk(pregnancyId) {
      const { rows } = await query(
        `SELECT risk_flag AS "riskFlag", risk_description AS "riskDescription",
          visit_date AS "visitDate", antenatal_visit_id AS "visitId"
         FROM antenatal_visits WHERE pregnancy_id = $1 AND risk_flag = true
         ORDER BY visit_date DESC, antenatal_visit_id DESC LIMIT 1`,
        [pregnancyId],
      );
      return rows[0] ?? null;
    },
    async createLabourEpisode(record) {
      const { rows } = await query(
        `INSERT INTO labour_episodes (pregnancy_id, started_at, location, created_by)
         VALUES ($1, $2, $3, $4)
         RETURNING labour_episode_id AS "labourEpisodeId", pregnancy_id AS "pregnancyId",
           started_at AS "startedAt", ended_at AS "endedAt", location, created_by AS "createdBy",
           created_at AS "createdAt"`,
        [record.pregnancyId, record.startedAt, record.location, record.actorId],
      );
      return rows[0];
    },
    async lockLabourFor(pregnancyId) {
      // Serializes episode opening per pregnancy, so two concurrent requests cannot both find no open episode.
      await query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`labour.open:${pregnancyId}`]);
    },
    async openLabourEpisodeFor(pregnancyId) {
      const { rows } = await query(
        `SELECT labour_episode_id AS "labourEpisodeId", pregnancy_id AS "pregnancyId",
          started_at AS "startedAt", ended_at AS "endedAt", location, created_by AS "createdBy",
          created_at AS "createdAt" FROM labour_episodes
          WHERE pregnancy_id = $1 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
        [pregnancyId],
      );
      return rows[0] ?? null;
    },
    async getLabourEpisode(episodeId) {
      const { rows } = await query(
        `SELECT labour_episode_id AS "labourEpisodeId", pregnancy_id AS "pregnancyId",
          started_at AS "startedAt", ended_at AS "endedAt", location, created_by AS "createdBy",
          created_at AS "createdAt" FROM labour_episodes WHERE labour_episode_id = $1`,
        [episodeId],
      );
      return rows[0] ?? null;
    },
    async createPartographObservation(record) {
      const { rows } = await query(
        `INSERT INTO partograph_observations
          (labour_episode_id, observed_at, time_scale, observations, recorded_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING observation_id AS "observationId", labour_episode_id AS "labourEpisodeId",
           observed_at AS "observedAt", time_scale AS "timeScale", observations,
           recorded_by AS "recordedBy", recorded_at AS "recordedAt"`,
        [record.labourEpisodeId, record.observedAt, record.timeScale,
          JSON.stringify(record.observations), record.actorId],
      );
      return rows[0];
    },
    async listPartographObservations(episodeId) {
      const { rows } = await query(
        `SELECT observation_id AS "observationId", labour_episode_id AS "labourEpisodeId",
          observed_at AS "observedAt", time_scale AS "timeScale", observations,
          recorded_by AS "recordedBy", recorded_at AS "recordedAt"
         FROM partograph_observations WHERE labour_episode_id = $1 ORDER BY observed_at, observation_id`,
        [episodeId],
      );
      return rows;
    },
    async createDelivery(record) {
      const { rows } = await query(
        `INSERT INTO delivery_records
          (pregnancy_id, labour_episode_id, mode_of_delivery, delivered_at, birth_weight, baby_sex,
           apgar_1_minute, apgar_5_minute, complications, attending_staff)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING delivery_record_id AS "deliveryRecordId", pregnancy_id AS "pregnancyId",
           labour_episode_id AS "labourEpisodeId", mode_of_delivery AS "modeOfDelivery",
           delivered_at AS "deliveredAt", birth_weight AS "birthWeight", baby_sex AS "babySex",
           apgar_1_minute AS "apgar1Minute", apgar_5_minute AS "apgar5Minute",
           complications, attending_staff AS "attendingStaff", created_at AS "createdAt"`,
        [record.pregnancyId, record.labourEpisodeId, record.modeOfDelivery, record.deliveredAt,
          record.birthWeight, record.babySex, record.apgar1Minute, record.apgar5Minute,
          record.complications, record.actorId],
      );
      return rows[0];
    },
    async enqueueEvent(event) {
      await query(
        `INSERT INTO outbox_events (event_id, event_type, event_version, correlation_id, payload)
         VALUES ($1, $2, $3, $4, $5)`,
        [event.eventId ?? randomUUID(), event.eventType, event.eventVersion,
          event.correlationId ?? null, JSON.stringify(event)],
      );
    },
    async recordDenied(entry) {
      await this.transaction(async (tx) => tx.enqueueEvent({
        eventType: 'audit.record.requested',
        eventVersion: '1.0',
        correlationId: entry.correlationId,
        eventId: randomUUID(),
        payload: {
          eventType: 'audit.record.requested',
          eventVersion: '1.0',
          actorId: entry.actorId,
          role: entry.role,
          action: entry.action,
          resourceType: 'MATERNITY',
          resourceId: null,
          sourceIp: entry.sourceIp,
          outcome: 'DENIED',
          details: {},
          correlationId: entry.correlationId,
          occurredAt: new Date().toISOString(),
        },
      }));
    },
  };
}
