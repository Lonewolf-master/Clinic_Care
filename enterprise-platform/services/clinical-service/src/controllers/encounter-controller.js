import { actorOf } from './context.js';
import { sendSuccess } from '../http/envelope.js';
import {
  addDiagnosis, createEncounter, finaliseEncounter, getEncounter, listEncounters, recordVitals, removeDiagnosis, saveSoap, unlockEncounter,
} from '../services/encounter-service.js';
import { searchIcd10 } from '../services/icd10-service.js';
import {
  validateCreateEncounter, validateDiagnosis, validateIcd10Search, validateId, validateListEncounters, validateSoap, validateUnlock, validateVitals,
} from '../validators/encounter-validators.js';

/** HTTP ↔ service for encounters (MVC: no business rules here). */
export function encounterController(deps) {
  const wake = () => deps.outbox?.wake();
  return {
    create: async (req, res) => {
      const input = validateCreateEncounter(req.body);
      sendSuccess(req, res, await createEncounter(deps, input, actorOf(req), { token: req.token, correlationId: req.id }), 201);
      wake();
    },
    list: async (req, res) => sendSuccess(req, res, await listEncounters(deps, validateListEncounters(req.query))),
    get: async (req, res) => {
      sendSuccess(req, res, await getEncounter(deps, validateId(req.params), actorOf(req), { extras: deps.encounterExtras }));
      wake();
    },
    saveSoap: async (req, res) => {
      const { id, input } = validateSoap(req.params, req.body);
      sendSuccess(req, res, await saveSoap(deps, id, input, actorOf(req)));
      wake();
    },
    recordVitals: async (req, res) => {
      const { id, input } = validateVitals(req.params, req.body);
      sendSuccess(req, res, await recordVitals(deps, id, input, actorOf(req)), 201);
      wake();
    },
    addDiagnosis: async (req, res) => {
      const { id, input } = validateDiagnosis(req.params, req.body);
      sendSuccess(req, res, await addDiagnosis(deps, id, input, actorOf(req)), 201);
      wake();
    },
    removeDiagnosis: async (req, res) => {
      const id = validateId(req.params);
      const diagnosisId = validateId(req.params, 'diagnosisId');
      sendSuccess(req, res, await removeDiagnosis(deps, id, diagnosisId, actorOf(req)));
      wake();
    },
    finalise: async (req, res) => {
      sendSuccess(req, res, await finaliseEncounter(deps, validateId(req.params), actorOf(req)));
      wake();
    },
    unlock: async (req, res) => {
      const { id, unlockReason } = validateUnlock(req.params, req.body);
      sendSuccess(req, res, await unlockEncounter(deps, id, { unlockReason }, actorOf(req)));
      wake();
    },
    searchIcd10: async (req, res) => {
      const { q, limit } = validateIcd10Search(req.query);
      sendSuccess(req, res, { items: searchIcd10(q, limit) });
    },
  };
}
