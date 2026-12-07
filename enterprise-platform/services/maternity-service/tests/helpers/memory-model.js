import { randomUUID } from 'node:crypto';

export function createMemoryModel() {
  const state = {
    pregnancies: new Map(),
    visits: new Map(),
    schedules: new Map(),
    episodes: new Map(),
    observations: new Map(),
    deliveries: new Map(),
    idempotency: new Map(),
    events: [],
    denied: [],
  };
  const model = {
    state,
    transaction: async (work) => work(model),
    health: async () => true,
    lockIdempotency: async (scope, key) => state.idempotency.get(`${scope}:${key}`) ?? null,
    saveIdempotency: async (scope, key, body) => state.idempotency.set(`${scope}:${key}`, structuredClone(body)),
    createPregnancy: async (row) => {
      const saved = { ...row, status: 'ACTIVE', createdBy: row.actorId, createdAt: new Date().toISOString(), updatedBy: row.actorId, updatedAt: new Date().toISOString() };
      state.pregnancies.set(saved.pregnancyId, saved);
      return structuredClone(saved);
    },
    getPregnancy: async (id) => structuredClone(state.pregnancies.get(id) ?? null),
    listPregnancies: async (patientId, limit, offset) => {
      const rows = [...state.pregnancies.values()].filter((row) => row.patientId === patientId);
      return { rows: structuredClone(rows.slice(offset, offset + limit)), total: rows.length };
    },
    createSchedule: async (record) => {
      const saved = { ...record, scheduleId: randomUUID(), createdAt: new Date().toISOString() };
      const rows = state.schedules.get(record.pregnancyId) ?? [];
      rows.push(saved);
      state.schedules.set(record.pregnancyId, rows);
      return structuredClone(saved);
    },
    latestSchedule: async (id) => structuredClone(state.schedules.get(id)?.at(-1) ?? null),
    createVisit: async (record) => {
      const saved = { ...record, visitId: record.visitId ?? randomUUID(), recordedBy: record.actorId, recordedAt: new Date().toISOString() };
      const rows = state.visits.get(record.pregnancyId) ?? [];
      rows.push(saved);
      state.visits.set(record.pregnancyId, rows);
      return structuredClone(saved);
    },
    listVisits: async (id, limit, offset) => {
      const rows = [...(state.visits.get(id) ?? [])].sort((a, b) => a.visitDate.localeCompare(b.visitDate));
      return { rows: structuredClone(rows.slice(offset, offset + limit)), total: rows.length };
    },
    latestRisk: async (id) => {
      const rows = (state.visits.get(id) ?? []).filter((row) => row.riskFlag).sort((a, b) => b.visitDate.localeCompare(a.visitDate));
      return rows[0] ? { riskFlag: true, riskDescription: rows[0].riskDescription, visitDate: rows[0].visitDate } : null;
    },
    createLabourEpisode: async (record) => {
      const saved = { ...record, labourEpisodeId: randomUUID(), createdAt: new Date().toISOString() };
      state.episodes.set(saved.labourEpisodeId, saved);
      return structuredClone(saved);
    },
    getLabourEpisode: async (id) => structuredClone(state.episodes.get(id) ?? null),
    lockLabourFor: async () => {},
    openLabourEpisodeFor: async (pregnancyId) => structuredClone(
      [...state.episodes.values()].find((row) => row.pregnancyId === pregnancyId && !row.endedAt) ?? null),
    createPartographObservation: async (record) => {
      const saved = { ...record, observationId: randomUUID(), recordedAt: new Date().toISOString() };
      const rows = state.observations.get(record.labourEpisodeId) ?? [];
      rows.push(saved);
      state.observations.set(record.labourEpisodeId, rows);
      return structuredClone(saved);
    },
    listPartographObservations: async (id) => structuredClone(state.observations.get(id) ?? []),
    createDelivery: async (record) => {
      const saved = { ...record, deliveryRecordId: randomUUID(), attendingStaff: record.actorId, createdAt: new Date().toISOString() };
      state.deliveries.set(saved.deliveryRecordId, saved);
      return structuredClone(saved);
    },
    enqueueEvent: async (event) => state.events.push(structuredClone(event)),
    recordDenied: async (event) => state.denied.push(structuredClone(event)),
  };
  return model;
}

export function createFakePatientClient() {
  const patients = new Map();
  return {
    patients,
    async getPatient(patientId, { token, correlationId } = {}) {
      if (!token?.startsWith('role:')) throw new Error('invalid staff token');
      if (correlationId !== 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') throw new Error('missing correlation id');
      const patient = patients.get(patientId);
      if (!patient) {
        const error = new Error('patient not found');
        error.status = 404;
        throw error;
      }
      if (patient.sex !== 'FEMALE') {
        const error = new Error('ineligible');
        error.status = 422;
        throw error;
      }
      return structuredClone(patient);
    },
  };
}
