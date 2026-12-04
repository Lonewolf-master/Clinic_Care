import { createHash } from 'node:crypto';
import { badRequest, forbidden, notFound } from '../domain/errors.js';
import { BILLING_ROLES } from '../domain/roles.js';
import {
  validateIdempotencyKey,
  validateManualLineInput,
  validatePagination,
  validatePaymentInput,
  validateTariffCreateInput,
  validateTariffFilters,
  validateTariffUpdateInput,
} from '../domain/billing.rules.js';
import { toInvoiceDetail, toInvoiceSummary, renderReceiptHtml } from '../views/billing.view.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireUuid = (value, field) => {
  if (!UUID_PATTERN.test(value || '')) throw badRequest(`${field} must be a UUID.`, { field });
  return value;
};

const success = (res, req, status, data, meta = {}) => res.status(status).json({
  data,
  meta: { correlationId: req.correlationId, ...meta },
});

const toTariff = (tariff) => ({
  ...tariff,
  unitPriceXaf: String(tariff.unitPriceXaf),
});

export function createBillingController({ billingService, repository, clinicName }) {
  return {
    listTariffs: async (req, res) => {
      const filters = validateTariffFilters(req.query);
      if (!filters.isActive && !req.auth.roles.includes(BILLING_ROLES.ADMIN)) {
        throw forbidden();
      }
      const result = await repository.listTariffs(filters);
      return success(res, req, 200, result.rows.map(toTariff), {
        page: { limit: filters.limit, offset: filters.offset, total: result.total },
      });
    },

    createTariff: async (req, res) => {
      const input = validateTariffCreateInput(req.body);
      const idempotencyKey = validateIdempotencyKey(req.get('idempotency-key'));
      const requestHash = createHash('sha256')
        .update(JSON.stringify({ operation: 'createTariff', ...input, unitPriceXaf: input.unitPriceXaf.toString() }))
        .digest('hex');
      const result = await repository.createTariff({
        input,
        actorId: req.auth.userId,
        idempotencyKey,
        requestHash,
      });
      return success(res, req, result.idempotentReplay ? 200 : 201, toTariff(result.tariff), {
        idempotentReplay: result.idempotentReplay,
      });
    },

    updateTariff: async (req, res) => {
      const serviceCode = req.params.serviceCode;
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(serviceCode || '')) {
        throw badRequest('serviceCode is invalid.', { field: 'serviceCode' });
      }
      const changes = validateTariffUpdateInput(req.body);
      const idempotencyKey = validateIdempotencyKey(req.get('idempotency-key'));
      const requestHash = createHash('sha256')
        .update(JSON.stringify({
          operation: 'updateTariff',
          serviceCode,
          ...changes,
          ...(changes.unitPriceXaf === undefined ? {} : { unitPriceXaf: changes.unitPriceXaf.toString() }),
        }))
        .digest('hex');
      const result = await repository.updateTariff({
        serviceCode,
        changes,
        actorId: req.auth.userId,
        idempotencyKey,
        requestHash,
      });
      return success(res, req, 200, toTariff(result.tariff), {
        idempotentReplay: result.idempotentReplay,
      });
    },

    listInvoices: async (req, res) => {
      const isReceptionist = req.auth.roles.includes(BILLING_ROLES.RECEPTIONIST);
      if (isReceptionist) {
        throw forbidden();
      }
      const patientId = req.query.patientId
        ? requireUuid(req.query.patientId, 'patientId')
        : undefined;
      const { limit, offset } = validatePagination(req.query);
      const result = await repository.listInvoices({
        patientId,
        status: req.query.status,
        limit,
        offset,
      });
      return success(res, req, 200, result.rows.map(toInvoiceSummary), {
        page: { limit, offset, total: result.total },
      });
    },

    getInvoice: async (req, res) => {
      const invoiceId = requireUuid(req.params.id, 'invoiceId');
      const invoice = await repository.getInvoice(invoiceId);
      if (!invoice) throw notFound();
      return success(res, req, 200, toInvoiceDetail(invoice));
    },

    addManualItem: async (req, res) => {
      const invoiceId = requireUuid(req.params.id, 'invoiceId');
      const input = validateManualLineInput(req.body);
      const idempotencyKey = validateIdempotencyKey(req.get('idempotency-key'));
      const requestHash = createHash('sha256')
        .update(JSON.stringify(input))
        .digest('hex');
      const result = await billingService.addManualItem({
        invoiceId,
        ...input,
        actorId: req.auth.userId,
        idempotencyKey,
        requestHash,
      });
      return success(res, req, result.idempotentReplay ? 200 : 201, toInvoiceDetail(result.invoice), {
        idempotentReplay: result.idempotentReplay,
      });
    },

    recordPayment: async (req, res) => {
      const invoiceId = requireUuid(req.params.id, 'invoiceId');
      const input = validatePaymentInput(req.body);
      const idempotencyKey = validateIdempotencyKey(req.get('idempotency-key'));
      const requestHash = createHash('sha256')
        .update(JSON.stringify({
          amountXaf: input.amountXaf.toString(),
          paymentMethod: input.paymentMethod,
          externalRef: input.externalRef,
        }))
        .digest('hex');
      const result = await billingService.recordPayment({
        invoiceId,
        ...input,
        actorId: req.auth.userId,
        idempotencyKey,
        requestHash,
        correlationId: req.correlationId,
      });
      if (!result.invoice) throw new Error('Payment invoice snapshot was not returned.');
      const response = {
        invoice: toInvoiceDetail(result.invoice),
        payment: {
          paymentId: result.payment.paymentId,
          receiptNumber: result.payment.receiptNumber,
          amountXaf: String(result.payment.amountXaf),
          paymentMethod: result.payment.paymentMethod,
          externalRef: result.payment.externalRef,
          collectedBy: result.payment.collectedBy,
          paidAt: result.payment.paidAt,
        },
        receiptHtml: renderReceiptHtml({
          clinicName,
          invoice: {
            ...result.invoice,
            lineItems: result.invoice.lineItems.map((line) => ({
              ...line,
              lineTotalXaf: String(line.lineTotalXaf),
            })),
          },
          payment: {
            ...result.payment,
            amountXaf: String(result.payment.amountXaf),
          },
        }),
        idempotentReplay: result.idempotentReplay,
      };
      return success(res, req, result.idempotentReplay ? 200 : 201, response);
    },
  };
}
