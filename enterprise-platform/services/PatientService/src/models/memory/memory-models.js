// WHAT: Provides transaction-aware in-memory twins of the production models.
// COVERS: unit and API tests without PostgreSQL
// USES: structuredClone and Node crypto
import { randomUUID } from 'node:crypto';
import { normalizeNameText } from '../../domain/normalize.js';

export function createMemoryModels(options = {}) {
  const state = { patients: [], counters: new Map(), history: [], accessAudit: [], outbox: [],
    offline: new Map(), accounts: [], refreshTokens: [], otpCodes: [] };
  const patient = {
    async insert(row) {
      if (options.failPatientInsert?.(row)) throw new Error('injected model failure');
      state.patients.push(structuredClone(row)); return structuredClone(row);
    },
    async getById(id) { return structuredClone(state.patients.find((row) => row.patientId === id) ?? null); },
    async getByClinicId(id) { return structuredClone(state.patients.find((row) => row.clinicId === id) ?? null); },
    async findAll() { return structuredClone(state.patients); },
    async update(id, values) {
      const row = state.patients.find((item) => item.patientId === id);
      if (!row) return null;
      Object.assign(row, structuredClone(values)); return structuredClone(row);
    },
    async setPhoto(id, photoUrl) { return this.update(id, { photoUrl }); },
    async findDuplicates(fields) {
      const key = normalizeNameText(fields.firstName, fields.lastName);
      return structuredClone(state.patients.filter((row) =>
        (normalizeNameText(row.firstName, row.lastName) === key && row.dateOfBirth === fields.dateOfBirth)
        || row.phoneNumber === fields.phoneNumber));
    },
    async search(criteria = {}) {
      let rows = state.patients.filter((row) => {
        if (criteria.patientId && row.patientId !== criteria.patientId) return false;
        if (criteria.clinicId && row.clinicId !== criteria.clinicId) return false;
        if (criteria.phone && row.phoneNumber !== criteria.phone) return false;
        if (criteria.dob && row.dateOfBirth !== criteria.dob) return false;
        if (criteria.name && !normalizeNameText(row.firstName, row.lastName).includes(criteria.name)) return false;
        return true;
      });
      rows = rows.sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName) || a.clinicId.localeCompare(b.clinicId));
      const total = rows.length;
      const offset = (criteria.page - 1) * criteria.pageSize;
      return { rows: structuredClone(rows.slice(offset, offset + criteria.pageSize)), total };
    }
  };
  const clinicIdCounter = {
    async next(year) {
      const value = (state.counters.get(year) ?? 0) + 1;
      if (value > 999999) throw new Error('ID_SEQUENCE_EXHAUSTED');
      state.counters.set(year, value); return value;
    }
  };
  const patientAuditHistory = { async insert(row) { state.history.push({ historyId: randomUUID(), ...structuredClone(row) }); } };
  const accessAudit = { async insert(row) { state.accessAudit.push({ auditId: randomUUID(), ...structuredClone(row) }); } };
  const outboxEvent = {
    async insert(row) { state.outbox.push({ eventId: row.eventId ?? randomUUID(), status: 'PENDING', attempts: 0, ...structuredClone(row) }); },
    async pending(limit = 50) { return structuredClone(state.outbox.filter((row) => row.status === 'PENDING').slice(0, limit)); },
    async markPublished(id, at) { Object.assign(state.outbox.find((row) => row.eventId === id), { status: 'PUBLISHED', publishedAt: at }); },
    async markUnrouted(id, reason) { Object.assign(state.outbox.find((row) => row.eventId === id), { status: 'UNROUTED', lastError: reason }); },
    async markFailed(id, attempts, lastError, dead) { Object.assign(state.outbox.find((row) => row.eventId === id), { attempts, lastError, status: dead ? 'DEAD' : 'PENDING' }); }
  };
  const offlineRegistration = {
    async get(key) { return structuredClone(state.offline.get(key) ?? [...state.offline.values()].find((row) => row.provisionalPatientId === key) ?? null); },
    async insert(key, value) { state.offline.set(key, structuredClone(value)); return structuredClone(value); }
  };
  const patientPortalAccount = {
    async insert(row) { const account = { accountId: randomUUID(), failedAttempts: 0, isLocked: false, isVerified: false, ...structuredClone(row) }; state.accounts.push(account); return structuredClone(account); },
    async findById(id) { return structuredClone(state.accounts.find((a) => a.accountId === id) ?? null); },
    async findByIdentifier(identifier) { return structuredClone(state.accounts.find((a) => a.clinicId === identifier || a.phoneNumber === identifier) ?? null); },
    async findByPatientId(id) { return structuredClone(state.accounts.find((a) => a.patientId === id) ?? null); },
    async update(id, fields) { const account = state.accounts.find((a) => a.accountId === id); if (!account) return null; Object.assign(account, structuredClone(fields)); return structuredClone(account); },
    async updateByPatientId(id, fields) { const account = state.accounts.find((a) => a.patientId === id); if (!account) return null; Object.assign(account, structuredClone(fields)); return structuredClone(account); }
  };
  const refreshToken = {
    async insert(row) { state.refreshTokens.push({ tokenId: randomUUID(), revokedAt: null, ...structuredClone(row) }); },
    async find(hash) { return structuredClone(state.refreshTokens.find((row) => row.tokenHash === hash) ?? null); },
    async revoke(id, at) { const row = state.refreshTokens.find((item) => item.tokenId === id); if (row) row.revokedAt = at; },
    async revokeAll(accountId, at) { state.refreshTokens.filter((item) => item.accountId === accountId).forEach((item) => { item.revokedAt = at; }); }
  };
  const otpCode = {
    async latest(accountId, purpose) { return structuredClone(state.otpCodes.filter((row) => row.accountId === accountId && row.purpose === purpose).at(-1) ?? null); },
    async insert(row) { state.otpCodes.push({ otpId: randomUUID(), attempts: 0, consumedAt: null, ...structuredClone(row) }); },
    async update(id, fields) { const row = state.otpCodes.find((item) => item.otpId === id); if (row) Object.assign(row, structuredClone(fields)); }
  };
  return {
    patient, clinicIdCounter, patientAuditHistory, accessAudit, outboxEvent, offlineRegistration,
    patientPortalAccount, refreshToken, otpCode, state,
    async withTransaction(work) {
      const snapshot = structuredClone(state);
      try { return await work(this); } catch (error) {
        for (const key of Object.keys(state)) state[key] = snapshot[key];
        throw error;
      }
    }
  };
}
