import { Router } from 'express';
import { BILLING_ROLES } from '../domain/roles.js';
import { requireRoles } from '../middlewares/require-roles.middleware.js';
import { createBillingController } from '../controllers/billing.controller.js';
import { asyncHandler } from '../utils/async-handler.js';

export function createBillingRouter(dependencies) {
  const router = Router();
  const controller = createBillingController(dependencies);
  const cashierOrAdmin = requireRoles(BILLING_ROLES.CASHIER, BILLING_ROLES.ADMIN);
  const adminOnly = requireRoles(BILLING_ROLES.ADMIN);

  router.get('/tariffs', cashierOrAdmin, asyncHandler(controller.listTariffs));
  router.post('/tariffs', adminOnly, asyncHandler(controller.createTariff));
  router.patch('/tariffs/:serviceCode', adminOnly, asyncHandler(controller.updateTariff));
  router.get('/invoices', cashierOrAdmin, asyncHandler(controller.listInvoices));
  router.get('/invoices/:id', cashierOrAdmin, asyncHandler(controller.getInvoice));
  router.post('/invoices/:id/items', cashierOrAdmin, asyncHandler(controller.addManualItem));
  router.post('/invoices/:id/payments', requireRoles(BILLING_ROLES.CASHIER), asyncHandler(controller.recordPayment));

  return router;
}
