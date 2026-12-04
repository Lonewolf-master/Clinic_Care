import { sendSuccess } from '../http/envelope.js';
import { cancelPrescription, dispensePrescription, getPrescription, listPrescriptions, receivePrescription } from '../services/prescription-service.js';
import {
  validateCancel, validateDispense, validateListPrescriptions, validatePrescriptionEvent, validatePrescriptionId,
} from '../validators/prescription-validators.js';
import { actorOf } from './context.js';

export const prescriptionController = (deps) => ({
  list: async (req, res) => sendSuccess(req, res, await listPrescriptions(deps, validateListPrescriptions(req.query))),
  get: async (req, res) => sendSuccess(req, res, await getPrescription(deps, validatePrescriptionId(req.params), actorOf(req))),
  dispense: async (req, res) => {
    const { id, items } = validateDispense(req.params, req.body);
    sendSuccess(req, res, await dispensePrescription(deps, id, items, actorOf(req)));
    deps.outbox?.wake();
  },
  cancel: async (req, res) => {
    const { id, reason } = validateCancel(req.params, req.body);
    sendSuccess(req, res, await cancelPrescription(deps, id, reason, actorOf(req)));
    deps.outbox?.wake();
  },
  /** POST /api/v1/internal/events — 201 when applied, 200 for a repeat delivery (SRS-INT-28). */
  receiveEvent: async (req, res) => {
    const result = await receivePrescription(deps, validatePrescriptionEvent(req.body));
    sendSuccess(req, res, result, result.applied ? 201 : 200);
  },
});
