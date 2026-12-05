import { actorOf } from './context.js';
import { sendSuccess } from '../http/envelope.js';
import {
  addDiagnosis, createEncounter, finaliseEncounter, getEncounter, listEncounters, recordVitals, removeDiagnosis, saveSoap, unlockEncounter,
} from '../services/encounter-service.js';
import { searchIcd10 } from '../services/icd10-service.js';
import { createLabRequest, createPrescription, createReferral, encounterOrders, receiveLabResult } from '../services/order-service.js';
import { validateLabRequest, validateLabResultEvent, validatePrescription, validateReferral } from '../validators/order-validators.js';
import {
  validateCreateEncounter, validateDiagnosis, validateIcd10Search, validateId, validateListEncounters, validateSoap, validateUnlock, validateVitals,
} from '../validators/encounter-validators.js';

/** HTTP ↔ service for encounters (MVC: no business rules here). */
export function encounterController(deps) {
  const wake = () => deps.outbox?.wake();
  const extras = (client, row) => encounterOrders(client, row, deps.config.phiKey);
  return {
    create: async (req, res) => {
      const input = validateCreateEncounter(req.body);
      sendSuccess(req, res, await createEncounter(deps, input, actorOf(req), { token: req.token, correlationId: req.id }), 201);
      wake();
    },
    list: async (req, res) => sendSuccess(req, res, await listEncounters(deps, validateListEncounters(req.query))),
    get: async (req, res) => {
      sendSuccess(req, res, await getEncounter(deps, validateId(req.params), actorOf(req), { extras }));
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
    createPrescription: async (req, res) => {
      const { id, items } = validatePrescription(req.params, req.body);
      sendSuccess(req, res, await createPrescription(deps, id, items, actorOf(req)), 201);
      wake();
    },
    createLabRequest: async (req, res) => {
      const { id, input } = validateLabRequest(req.params, req.body);
      sendSuccess(req, res, await createLabRequest(deps, id, input, actorOf(req), { token: req.token, correlationId: req.id }), 201);
      wake();
    },
    createReferral: async (req, res) => {
      const { id, input } = validateReferral(req.params, req.body);
      sendSuccess(req, res, await createReferral(deps, id, input, actorOf(req)), 201);
      wake();
    },
    receiveEvent: async (req, res) => {
      const result = await receiveLabResult(deps, validateLabResultEvent(req.body));
      sendSuccess(req, res, result);
    },
    searchIcd10: async (req, res) => {
      const { q, limit } = validateIcd10Search(req.query);
      sendSuccess(req, res, { items: searchIcd10(q, limit) });
    },
  };
}
