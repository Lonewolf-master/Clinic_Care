import { Router } from 'express';
import { BILLING_ROLES } from '../domain/roles.js';
import { requireRoles } from '../middlewares/require-roles.middleware.js';
import { createBillingController } from '../controllers/billing.controller.js';
import { asyncHandler } from '../utils/async-handler.js';

export function createBillingRouter(dependencies) {
  const router = Router();
  const controller = createBillingController(dependencies);

  router.get('/tariffs', requireRoles('BILLING_VIEW_TARIFFS', BILLING_ROLES.CASHIER, BILLING_ROLES.ADMIN), asyncHandler(controller.listTariffs));
  router.post('/tariffs', requireRoles('BILLING_CREATE_TARIFF', BILLING_ROLES.ADMIN), asyncHandler(controller.createTariff));
  router.patch('/tariffs/:serviceCode', requireRoles('BILLING_UPDATE_TARIFF', BILLING_ROLES.ADMIN), asyncHandler(controller.updateTariff));
  router.get('/invoices', requireRoles('BILLING_LIST_INVOICES', BILLING_ROLES.CASHIER, BILLING_ROLES.ADMIN), asyncHandler(controller.listInvoices));
  router.get('/invoices/:id', requireRoles('BILLING_GET_INVOICE', BILLING_ROLES.CASHIER, BILLING_ROLES.ADMIN), asyncHandler(controller.getInvoice));
  router.post('/invoices/:id/items', requireRoles('BILLING_ADD_INVOICE_ITEM', BILLING_ROLES.CASHIER, BILLING_ROLES.ADMIN), asyncHandler(controller.addManualItem));
  router.post('/invoices/:id/payments', requireRoles('BILLING_RECORD_PAYMENT', BILLING_ROLES.CASHIER), asyncHandler(controller.recordPayment));

  return router;
}
