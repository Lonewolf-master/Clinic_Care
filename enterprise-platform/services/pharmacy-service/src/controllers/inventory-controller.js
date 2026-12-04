import { sendSuccess } from '../http/envelope.js';
import { adjustStock, listInventory, listMovements, receiveStock } from '../services/inventory-service.js';
import { validateAdjust, validateListInventory, validateListMovements, validateReceive } from '../validators/inventory-validators.js';
import { actorOf } from './context.js';

export const inventoryController = (deps) => ({
  list: async (req, res) => sendSuccess(req, res, await listInventory(deps, validateListInventory(req.query))),
  receive: async (req, res) => {
    sendSuccess(req, res, await receiveStock(deps, validateReceive(req.body), actorOf(req)), 201);
    deps.outbox?.wake();
  },
  adjust: async (req, res) => {
    sendSuccess(req, res, await adjustStock(deps, validateAdjust(req.body), actorOf(req)), 201);
    deps.outbox?.wake();
  },
  movements: async (req, res) => {
    const { drugId, query } = validateListMovements(req.params, req.query);
    sendSuccess(req, res, await listMovements(deps, drugId, query));
  },
});
