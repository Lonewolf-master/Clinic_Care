import { sendSuccess } from '../http/envelope.js';
import { createDrug, getDrug, listCategories, listDrugs, updateDrug } from '../services/formulary-service.js';
import { validateCreateDrug, validateDrugId, validateListDrugs, validateUpdateDrug } from '../validators/drug-validators.js';
import { actorOf } from './context.js';

/** HTTP adapters for the formulary: validate, call the service, send the envelope. No rules here. */
export const drugController = (deps) => ({
  list: async (req, res) => sendSuccess(req, res, await listDrugs(deps, validateListDrugs(req.query))),
  categories: async (req, res) => sendSuccess(req, res, await listCategories(deps)),
  get: async (req, res) => sendSuccess(req, res, await getDrug(deps, validateDrugId(req.params))),
  create: async (req, res) => {
    sendSuccess(req, res, await createDrug(deps, validateCreateDrug(req.body), actorOf(req)), 201);
    deps.outbox?.wake();
  },
  update: async (req, res) => {
    const { drugId, changes } = validateUpdateDrug(req.params, req.body);
    sendSuccess(req, res, await updateDrug(deps, drugId, changes, actorOf(req)));
    deps.outbox?.wake();
  },
});
