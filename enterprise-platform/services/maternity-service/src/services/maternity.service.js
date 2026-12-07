import { randomUUID } from 'node:crypto';
import {
  ANC_OBSERVATION_FIELDS, DomainError, PARTOGRAPH_FIELDS, parseTimestamp,
  validateEnrollment, validateIdempotencyKey, validateObservations, validateRisk,
} from '../domain/maternity.js';
import { PatientClientError } from '../clients/patient-client.js';

const READ_ROLES = ['DOCTOR', 'NURSE', 'ADMIN'];
const WRITE_ROLES = ['DOCTOR', 'NURSE'];

function assertRole(role, allowed) {
  if (!allowed.includes(role)) throw new DomainError(403, 'ERR_FORBIDDEN', 'You are not allowed to perform this action.');
}

function assertUuid(value, field) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new DomainError(400, 'ERR_VALIDATION', `${field} must be a UUID.`, [
      { field, code: 'INVALID_FORMAT', message: `${field} must be a UUID.` },
    ]);
  }
}

function pageArgs(query) {
  const page = Number(query.page ?? 1);
  const pageSize = Number(query.pageSize ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new DomainError(400, 'ERR_VALIDATION', 'Invalid pagination parameters.', [
      { field: 'page', code: 'INVALID_VALUE', message: 'page must be a positive integer; pageSize must be 1–100.' },
    ]);
  }
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function safeError(error) {
  if (error instanceof DomainError) return error;
  const status = error instanceof PatientClientError ? error.status : error?.status;
  if (status === 404) return new DomainError(404, 'ERR_PATIENT_NOT_FOUND', 'Patient does not exist.');
  if (status === 422) return new DomainError(422, 'ERR_PATIENT_INELIGIBLE', 'Patient does not meet the maternity eligibility requirement.');
  return new DomainError(503, 'ERR_SERVICE_UNAVAILABLE', 'Patient Service is unavailable.');
}

function makeEvent(type, payload, request) {
  const occurredAt = new Date().toISOString();
  return {
    eventId: randomUUID(),
    eventType: type,
    eventVersion: '1.0',
    schemaVersion: 1,
    occurredAt,
    correlationId: request.correlationId ?? null,
    payload: { ...payload, occurredAt, actorId: request.actorId },
  };
}

async function enqueueAudit(tx, request, action, resourceType, resourceId, outcome = 'SUCCESS') {
  await tx.enqueueEvent({
    ...makeEvent('identity.audit.record.requested.v1', {
      action, resourceType, resourceId: resourceId ?? null, outcome,
      role: request.role, sourceIp: request.sourceIp ?? null, details: {},
    }, request),
  });
}

async function patientFor(patientClient, patientId, request) {
  assertUuid(patientId, 'patientId');
  try {
    return await patientClient.getPatient(patientId, {
      token: request.token,
      correlationId: request.correlationId,
    });
  } catch (error) {
    throw safeError(error);
  }
}

async function pregnancyFor(models, patientClient, pregnancyId, request) {
  assertUuid(pregnancyId, 'pregnancyId');
  const pregnancy = await models.getPregnancy(pregnancyId);
  if (!pregnancy) throw new DomainError(404, 'ERR_NOT_FOUND', 'Pregnancy not found.');
  await patientFor(patientClient, pregnancy.patientId, request);
  return pregnancy;
}

async function idempotent(models, scope, key, work) {
  if (!key) return models.transaction(async (tx) => ({ data: await work(tx), replayed: false }));
  return models.transaction(async (tx) => {
    const previous = await tx.lockIdempotency(scope, key);
    if (previous !== null) return { data: previous, replayed: true };
    const data = await work(tx);
    await tx.saveIdempotency(scope, key, data);
    return { data, replayed: false };
  });
}

export function createMaternityService({ models, patientClient, config, wakeOutbox = () => {} }) {
  async function auditRead(request, action, pregnancyId, patientId) {
    await models.transaction(async (tx) => enqueueAudit(tx, request, action, 'PREGNANCY', pregnancyId ?? patientId));
    wakeOutbox();
  }

  return {
    async recordDenied(entry) {
      await models.recordDenied(entry);
      wakeOutbox();
    },

    async enroll(input, request, idempotencyHeader) {
      assertRole(request.role, WRITE_ROLES);
      const fields = validateEnrollment(input, { timeZone: config.clinicTimezone });
      const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
      await patientFor(patientClient, fields.patientId, request);
      const result = await idempotent(models, 'pregnancy.enroll', idempotencyKey, async (tx) => {
        const pregnancy = await tx.createPregnancy({ ...fields, actorId: request.actorId });
        await tx.enqueueEvent(makeEvent('maternity.pregnancy.enrolled.v1', {
          pregnancyId: pregnancy.pregnancyId,
          patientId: pregnancy.patientId,
        }, request));
        await enqueueAudit(tx, request, 'PREGNANCY_ENROLLED', 'PREGNANCY', pregnancy.pregnancyId);
        return pregnancy;
      });
      if (!result.replayed) wakeOutbox();
      return { ...result.data, idempotentReplay: result.replayed };
    },

    async listPregnancies(patientId, query, request) {
      assertRole(request.role, READ_ROLES);
      await patientFor(patientClient, patientId, request);
      const { page, pageSize, offset } = pageArgs(query);
      const result = await models.listPregnancies(patientId, pageSize, offset);
      await auditRead(request, 'PREGNANCY_LISTED', null, patientId);
      return { ...result, page, pageSize };
    },

    async getSummary(pregnancyId, request) {
      assertRole(request.role, READ_ROLES);
      const pregnancy = await pregnancyFor(models, patientClient, pregnancyId, request);
      const [latestRisk, schedule] = await Promise.all([
        models.latestRisk(pregnancyId),
        models.latestSchedule(pregnancyId),
      ]);
      await auditRead(request, 'PREGNANCY_VIEWED', pregnancyId, pregnancy.patientId);
      const visibleRisk = latestRisk && {
        riskFlag: latestRisk.riskFlag,
        visitDate: latestRisk.visitDate,
        ...(request.role === 'DOCTOR' || request.role === 'NURSE'
          ? { riskDescription: latestRisk.riskDescription } : {}),
      };
      return { ...pregnancy, latestRisk: visibleRisk, schedule };
    },

    async recordVisit(pregnancyId, input, request, idempotencyHeader) {
      assertRole(request.role, WRITE_ROLES);
      const pregnancy = await pregnancyFor(models, patientClient, pregnancyId, request);
      const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError(400, 'ERR_VALIDATION', 'A JSON object is required.', [
          { field: 'body', code: 'REQUIRED', message: 'A JSON object is required.' },
        ]);
      }
      const fields = [];
      if (!Number.isInteger(input?.visitNumber) || input.visitNumber < 1) {
        fields.push({ field: 'visitNumber', code: 'INVALID_VALUE', message: 'visitNumber must be a positive integer.' });
      }
      if (!Number.isInteger(input?.gestationalAgeWeeks) || input.gestationalAgeWeeks < 0 || input.gestationalAgeWeeks > 42) {
        fields.push({ field: 'gestationalAgeWeeks', code: 'INVALID_VALUE', message: 'Provide gestational age in weeks (0–42). This field is required pending an approved dating policy.' });
      }
      if (typeof input?.riskFlag !== 'boolean') {
        fields.push({ field: 'riskFlag', code: 'INVALID_TYPE', message: 'riskFlag is required and must be a boolean.' });
      }
      if (fields.length) throw new DomainError(400, 'ERR_VALIDATION', 'Visit fields are invalid.', fields);
      validateRisk(input.riskFlag, input.riskDescription);
      const visitDate = parseTimestamp(input.visitDate, 'visitDate');
      const observations = validateObservations(input.observations ?? {}, ANC_OBSERVATION_FIELDS, 'observations');
      if (input.nextVisitDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(input.nextVisitDate)) {
        fields.push({ field: 'nextVisitDate', code: 'INVALID_DATE', message: 'nextVisitDate must be an ISO date.' });
      }
      if (input.clinicalNotes !== undefined && input.clinicalNotes !== null && typeof input.clinicalNotes !== 'string') {
        fields.push({ field: 'clinicalNotes', code: 'INVALID_TYPE', message: 'clinicalNotes must be text or null.' });
      }
      if (fields.length) throw new DomainError(400, 'ERR_VALIDATION', 'Visit fields are invalid.', fields);
      const schedule = await models.latestSchedule(pregnancyId);
      const milestone = schedule?.scheduledDates?.find((item) => item.visitNumber === input.visitNumber);
      let earlyVisitWarning = null;
      if (milestone && input.gestationalAgeWeeks < milestone.gestationalAgeWeeks) {
        earlyVisitWarning = {
          code: 'ERR_EARLY_VISIT_CONFIRMATION_REQUIRED',
          visitNumber: input.visitNumber,
          milestoneGestationalAgeWeeks: milestone.gestationalAgeWeeks,
          submittedGestationalAgeWeeks: input.gestationalAgeWeeks,
        };
        if (input.confirmEarlyVisit !== true || typeof input.overrideReason !== 'string' || !input.overrideReason.trim()) {
          const error = new DomainError(409, 'ERR_EARLY_VISIT_CONFIRMATION_REQUIRED',
            'Visit is earlier than the configured ANC schedule milestone; explicit confirmation and reason are required.');
          error.details = { warning: earlyVisitWarning };
          throw error;
        }
      }
      const allowed = new Set([
        'visitNumber', 'visitDate', 'gestationalAgeWeeks', 'observations', 'riskFlag', 'riskDescription',
        'clinicalNotes', 'nextVisitDate', 'confirmEarlyVisit', 'overrideReason',
      ]);
      const unknown = Object.keys(input).filter((key) => !allowed.has(key));
      if (unknown.length) throw new DomainError(400, 'ERR_VALIDATION', 'Unknown visit fields.', unknown.map((field) => ({
        field, code: 'UNKNOWN_FIELD', message: 'Unknown field.',
      })));

      const result = await idempotent(models, `visit.record:${pregnancyId}`, idempotencyKey, async (tx) => {
        const visit = await tx.createVisit({
          visitId: randomUUID(),
          pregnancyId,
          patientId: pregnancy.patientId,
          visitNumber: input.visitNumber,
          visitDate,
          gestationalAgeWeeks: input.gestationalAgeWeeks,
          observations,
          riskFlag: input.riskFlag,
          riskDescription: input.riskFlag ? input.riskDescription.trim() : null,
          clinicalNotes: input.clinicalNotes ?? null,
          nextVisitDate: input.nextVisitDate ?? null,
          scheduleOverrideReason: earlyVisitWarning ? input.overrideReason.trim() : null,
          actorId: request.actorId,
        });
        await tx.enqueueEvent(makeEvent('maternity.anc_visit.recorded.v1', {
          pregnancyId, visitId: visit.visitId, patientId: pregnancy.patientId,
          visitDate, gestationalAgeWeeks: input.gestationalAgeWeeks,
        }, request));
        if (input.riskFlag) {
          await tx.enqueueEvent(makeEvent('maternity.anc_risk.flagged.v1', {
            pregnancyId, visitId: visit.visitId, patientId: pregnancy.patientId,
          }, request));
        }
        await enqueueAudit(tx, request, 'ANC_VISIT_RECORDED', 'ANC_VISIT', visit.visitId);
        if (earlyVisitWarning) {
          await enqueueAudit(tx, {
            ...request,
            overrideReason: input.overrideReason.trim(),
          }, 'ANC_SCHEDULE_OVERRIDE', 'ANC_VISIT', visit.visitId);
        }
        return visit;
      });
      if (!result.replayed) wakeOutbox();
      const visit = result.data;
      if (request.role === 'ADMIN') {
        delete visit.riskDescription;
        delete visit.clinicalNotes;
        delete visit.scheduleOverrideReason;
        delete visit.observations;
      }
      return { ...visit, idempotentReplay: result.replayed, earlyVisitWarning };
    },

    async listVisits(pregnancyId, query, request) {
      assertRole(request.role, READ_ROLES);
      const pregnancy = await pregnancyFor(models, patientClient, pregnancyId, request);
      const { page, pageSize, offset } = pageArgs(query);
      const result = await models.listVisits(pregnancyId, pageSize, offset);
      await auditRead(request, 'ANC_HISTORY_VIEWED', pregnancyId, pregnancy.patientId);
      const rows = result.rows.map((row) => {
        if (request.role === 'ADMIN') {
          const limited = { ...row };
          delete limited.riskDescription;
          delete limited.clinicalNotes;
          delete limited.observations;
          return limited;
        }
        return row;
      });
      return { ...result, rows, page, pageSize };
    },

    async recalculateSchedule(pregnancyId, input, request, idempotencyHeader) {
      assertRole(request.role, WRITE_ROLES);
      const pregnancy = await pregnancyFor(models, patientClient, pregnancyId, request);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError(400, 'ERR_VALIDATION', 'A JSON object is required.');
      }
      const protocol = config.ancProtocols.find((item) =>
        item.protocolId === input?.protocolId && item.version === input?.version);
      if (!protocol) throw new DomainError(503, 'ERR_ANC_PROTOCOL_NOT_CONFIGURED',
        'The requested approved ANC schedule protocol/version is not configured.');
      if (input.datingMethod !== 'LMP') {
        throw new DomainError(400, 'ERR_VALIDATION', 'datingMethod must identify the approved LMP dating policy.', [
          { field: 'datingMethod', code: 'INVALID_VALUE', message: 'Only configured LMP-based protocol dates are supported.' },
        ]);
      }
      const allowed = new Set(['protocolId', 'version', 'datingMethod']);
      const unknown = Object.keys(input).filter((key) => !allowed.has(key));
      if (unknown.length) throw new DomainError(400, 'ERR_VALIDATION', 'Unknown schedule fields.', unknown.map((field) => ({
        field, code: 'UNKNOWN_FIELD', message: 'Unknown field.',
      })));
      const scheduledDates = protocol.milestones
        .map(({ visitNumber, gestationalAgeWeeks }) => ({
          visitNumber,
          gestationalAgeWeeks,
          scheduledDate: new Date(Date.parse(`${pregnancy.lmpDate}T00:00:00.000Z`) +
            gestationalAgeWeeks * 7 * 86400000).toISOString().slice(0, 10),
        }))
        .sort((a, b) => a.gestationalAgeWeeks - b.gestationalAgeWeeks || a.visitNumber - b.visitNumber);
      const patient = await patientFor(patientClient, pregnancy.patientId, request);
      const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
      const result = await idempotent(models, `schedule.recalculate:${pregnancyId}`, idempotencyKey, async (tx) => {
        const schedule = await tx.createSchedule({
          pregnancyId, protocolId: protocol.protocolId, protocolVersion: protocol.version,
          datingMethod: input.datingMethod, scheduledDates, actorId: request.actorId,
        });
        await tx.enqueueEvent(makeEvent('maternity.anc_schedule.updated.v1', {
          pregnancyId, protocolId: protocol.protocolId, protocolVersion: protocol.version, scheduledDates,
        }, request));
        if (config.remindersEnabled && typeof patient.phoneNumber === 'string' && patient.phoneNumber.trim()) {
          await tx.enqueueEvent(makeEvent('maternity.anc_reminder.requested.v1', {
            pregnancyId,
            patientId: pregnancy.patientId,
            scheduledDates: scheduledDates.map(({ visitNumber, scheduledDate }) => ({ visitNumber, scheduledDate })),
            policy: {
              upcomingReminderHours: config.upcomingReminderHours,
              missedReminderHours: config.missedReminderHours,
            },
          }, request));
        }
        await enqueueAudit(tx, request, 'ANC_SCHEDULE_RECALCULATED', 'PREGNANCY', pregnancyId);
        return schedule;
      });
      if (!result.replayed) wakeOutbox();
      return { ...result.data, idempotentReplay: result.replayed };
    },

    async openLabourEpisode(input, request, idempotencyHeader) {
      assertRole(request.role, WRITE_ROLES);
      if (!config.partographEnabled) throw new DomainError(503, 'ERR_DECISION_REQUIRED',
        'Labour episode capture is disabled pending approved partograph scope and clinical standard.');
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DomainError(400, 'ERR_VALIDATION', 'A JSON object is required.');
      const pregnancy = await pregnancyFor(models, patientClient, input?.pregnancyId, request);
      const startedAt = parseTimestamp(input.startedAt, 'startedAt');
      if (input.location !== undefined && input.location !== null && typeof input.location !== 'string') {
        throw new DomainError(400, 'ERR_VALIDATION', 'location must be text or null.', [
          { field: 'location', code: 'INVALID_TYPE', message: 'location must be text or null.' },
        ]);
      }
      const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
      const result = await idempotent(models, 'labour.open', idempotencyKey, async (tx) => {
        // One open episode per pregnancy: a second "open" (another device, a reopened screen) resumes the first.
        await tx.lockLabourFor(pregnancy.pregnancyId);
        const open = await tx.openLabourEpisodeFor(pregnancy.pregnancyId);
        if (open) {
          const conflict = new DomainError(409, 'ERR_LABOUR_EPISODE_OPEN', 'A labour episode is already open for this pregnancy.');
          conflict.details = { labourEpisodeId: open.labourEpisodeId, startedAt: open.startedAt, location: open.location };
          throw conflict;
        }
        const episode = await tx.createLabourEpisode({
          pregnancyId: pregnancy.pregnancyId, startedAt, location: input.location ?? null, actorId: request.actorId,
        });
        await tx.enqueueEvent(makeEvent('maternity.labour_episode.updated.v1', {
          labourEpisodeId: episode.labourEpisodeId, pregnancyId: pregnancy.pregnancyId, state: 'OPEN',
        }, request));
        await enqueueAudit(tx, request, 'LABOUR_EPISODE_OPENED', 'LABOUR_EPISODE', episode.labourEpisodeId);
        return episode;
      });
      if (!result.replayed) wakeOutbox();
      return { ...result.data, idempotentReplay: result.replayed };
    },

    async recordPartographObservation(episodeId, input, request, idempotencyHeader) {
      assertRole(request.role, WRITE_ROLES);
      if (!config.partographEnabled) throw new DomainError(503, 'ERR_DECISION_REQUIRED',
        'Partograph capture is disabled pending approved clinical configuration.');
      assertUuid(episodeId, 'labourEpisodeId');
      const episode = await models.getLabourEpisode(episodeId);
      if (!episode) throw new DomainError(404, 'ERR_NOT_FOUND', 'Labour episode not found.');
      await pregnancyFor(models, patientClient, episode.pregnancyId, request);
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DomainError(400, 'ERR_VALIDATION', 'A JSON object is required.');
      const observations = validateObservations(input.observations, PARTOGRAPH_FIELDS, 'observations');
      const observedAt = parseTimestamp(input.observedAt, 'observedAt');
      if (input.timeScale !== undefined && input.timeScale !== null && typeof input.timeScale !== 'string') {
        throw new DomainError(400, 'ERR_VALIDATION', 'timeScale must be text or null.', [
          { field: 'timeScale', code: 'INVALID_TYPE', message: 'timeScale must be text or null.' },
        ]);
      }
      const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
      const result = await idempotent(models, `partograph.record:${episodeId}`, idempotencyKey, async (tx) => {
        const record = await tx.createPartographObservation({
          labourEpisodeId: episodeId, observedAt, timeScale: input.timeScale ?? null,
          observations, actorId: request.actorId,
        });
        await tx.enqueueEvent(makeEvent('maternity.labour_episode.updated.v1', {
          labourEpisodeId: episodeId, pregnancyId: episode.pregnancyId, state: 'OBSERVATION_RECORDED',
          observationId: record.observationId, observedAt,
        }, request));
        await enqueueAudit(tx, request, 'PARTOGRAPH_OBSERVATION_RECORDED', 'PARTOGRAPH_OBSERVATION', record.observationId);
        return record;
      });
      if (!result.replayed) wakeOutbox();
      return { ...result.data, idempotentReplay: result.replayed };
    },

    async printablePartograph(episodeId, request) {
      assertRole(request.role, READ_ROLES.filter((role) => role !== 'ADMIN'));
      if (!config.partographEnabled || !config.partographTemplate) {
        throw new DomainError(503, 'ERR_DECISION_REQUIRED', 'Printable partograph is disabled pending approved template/version.');
      }
      const episode = await models.getLabourEpisode(episodeId);
      if (!episode) throw new DomainError(404, 'ERR_NOT_FOUND', 'Labour episode not found.');
      await pregnancyFor(models, patientClient, episode.pregnancyId, request);
      const observations = await models.listPartographObservations(episodeId);
      const fields = config.partographTemplate.fields;
      const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      })[char]);
      const rows = observations.map((item) => `<tr><td>${escape(item.observedAt)}</td>${fields.map((field) =>
        `<td>${item.observations[field] == null ? '' : escape(item.observations[field])}</td>`).join('')}</tr>`).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Partograph ${escape(config.partographTemplate.version)}</title><style>body{font-family:sans-serif;color:#000;background:#fff}table{border-collapse:collapse;width:100%}th,td{border:1px solid #000;padding:.4rem} @media print{body{margin:0}}</style></head><body><h1>Partograph</h1><p>Template version: ${escape(config.partographTemplate.version)}</p><table><thead><tr><th>Observed at (UTC)</th>${fields.map((field) => `<th>${escape(field)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></body></html>`;
      await auditRead(request, 'PARTOGRAPH_PRINTED', null, episode.pregnancyId);
      return { templateVersion: config.partographTemplate.version, printableHtml: html };
    },

    async recordDelivery(pregnancyId, input, request, idempotencyHeader) {
      assertRole(request.role, WRITE_ROLES);
      if (!config.deliveryCaptureEnabled) throw new DomainError(503, 'ERR_DECISION_REQUIRED',
        'Delivery capture is disabled pending approved delivery and newborn scope.');
      await pregnancyFor(models, patientClient, pregnancyId, request); // existence / access check
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new DomainError(400, 'ERR_VALIDATION', 'A JSON object is required.');
      const deliveredAt = parseTimestamp(input?.deliveredAt, 'deliveredAt');
      const allowed = new Set([
        'labourEpisodeId', 'modeOfDelivery', 'deliveredAt', 'birthWeight', 'babySex',
        'apgar1Minute', 'apgar5Minute', 'complications',
      ]);
      const unknown = Object.keys(input).filter((key) => !allowed.has(key));
      if (unknown.length) throw new DomainError(400, 'ERR_VALIDATION', 'Unknown delivery fields.', unknown.map((field) => ({
        field, code: 'UNKNOWN_FIELD', message: 'Unknown field.',
      })));
      if (input.labourEpisodeId) {
        const episode = await models.getLabourEpisode(input.labourEpisodeId);
        if (!episode || episode.pregnancyId !== pregnancyId) {
          throw new DomainError(404, 'ERR_NOT_FOUND', 'Labour episode not found for this pregnancy.');
        }
      }
      if (input.birthWeight !== undefined && input.birthWeight !== null &&
        (typeof input.birthWeight !== 'number' || !Number.isFinite(input.birthWeight) || input.birthWeight < 0)) {
        throw new DomainError(400, 'ERR_VALIDATION', 'birthWeight must be a non-negative number or null.', [
          { field: 'birthWeight', code: 'INVALID_VALUE', message: 'Invalid birth weight.' },
        ]);
      }
      for (const field of ['apgar1Minute', 'apgar5Minute']) {
        if (input[field] !== undefined && input[field] !== null && !Number.isInteger(input[field])) {
          throw new DomainError(400, 'ERR_VALIDATION', `${field} must be an integer or null.`, [
            { field, code: 'INVALID_TYPE', message: `${field} must be an integer or null.` },
          ]);
        }
      }
      for (const field of ['modeOfDelivery', 'babySex', 'complications']) {
        if (input[field] !== undefined && input[field] !== null && typeof input[field] !== 'string') {
          throw new DomainError(400, 'ERR_VALIDATION', `${field} must be text or null.`, [
            { field, code: 'INVALID_TYPE', message: `${field} must be text or null.` },
          ]);
        }
      }
      const idempotencyKey = validateIdempotencyKey(idempotencyHeader);
      const result = await idempotent(models, `delivery.record:${pregnancyId}`, idempotencyKey, async (tx) => {
        const delivery = await tx.createDelivery({
          pregnancyId, labourEpisodeId: input.labourEpisodeId ?? null,
          modeOfDelivery: input.modeOfDelivery ?? null, deliveredAt,
          birthWeight: input.birthWeight ?? null, babySex: input.babySex ?? null,
          apgar1Minute: input.apgar1Minute ?? null, apgar5Minute: input.apgar5Minute ?? null,
          complications: input.complications ?? null, actorId: request.actorId,
        });
        await tx.enqueueEvent(makeEvent('maternity.delivery.recorded.v1', {
          deliveryRecordId: delivery.deliveryRecordId, pregnancyId,
        }, request));
        await enqueueAudit(tx, request, 'DELIVERY_RECORDED', 'DELIVERY', delivery.deliveryRecordId);
        return delivery;
      });
      if (!result.replayed) wakeOutbox();
      return { ...result.data, idempotentReplay: result.replayed };
    },
  };
}
