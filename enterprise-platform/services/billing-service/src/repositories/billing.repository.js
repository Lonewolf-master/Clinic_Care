import { randomUUID } from 'node:crypto';
import { assertInvoiceCanAcceptManualLine } from '../domain/billing.rules.js';
import { conflict, notFound, unprocessable, unavailable } from '../domain/errors.js';
import { addXaf, multiplyXaf, parseXafAmount } from '../domain/money.js';

const INVOICE_STATUSES = new Set(['UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED']);
const SUPPORTED_EVENT_TYPES = new Map([
  ['consultation.completed.v1', { sourceService: 'clinical-service', category: 'CONSULTATION' }],
  ['lab.results.validated.v1', { sourceService: 'laboratory-service', category: 'LABORATORY' }],
]);
const PG_UNIQUE_VIOLATION = '23505';

const mapInvoice = (row) => ({
  invoiceId: row.invoice_id,
  invoiceNumber: row.invoice_number,
  patientId: row.patient_id,
  encounterId: row.encounter_id,
  subtotalXaf: row.subtotal_xaf,
  discountXaf: row.discount_xaf,
  netTotalXaf: row.net_total_xaf,
  amountPaidXaf: row.amount_paid_xaf,
  balanceDueXaf: row.balance_due_xaf,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapPayment = (row) => ({
  paymentId: row.payment_id,
  invoiceId: row.invoice_id,
  receiptNumber: row.receipt_number,
  amountXaf: row.amount_xaf,
  paymentMethod: row.payment_method,
  externalRef: row.external_ref,
  collectedBy: row.collected_by,
  paidAt: row.paid_at,
});

const mapTariff = (row) => ({
  serviceCode: row.service_code,
  category: row.category,
  nameEn: row.name_en,
  nameFr: row.name_fr,
  unitPriceXaf: row.unit_price_xaf,
  isActive: row.is_active,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const TARIFF_COLUMNS = `service_code, category, name_en, name_fr,
                        unit_price_xaf, is_active, created_at, updated_at`;

async function transaction(pool, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error(JSON.stringify({
        level: 'error',
        service: 'billing-service',
        message: 'Database transaction rollback failed.',
        errorCode: rollbackError?.code || 'UNCLASSIFIED',
      }));
    }
    throw error;
  } finally {
    client.release();
  }
}

async function getInvoiceSnapshot(client, invoiceId) {
  const invoiceResult = await client.query(
    `SELECT invoice_id, invoice_number, patient_id, encounter_id,
            subtotal_xaf, discount_xaf, net_total_xaf, amount_paid_xaf,
            balance_due_xaf, status, created_at, updated_at
       FROM billing_invoices
      WHERE invoice_id = $1`,
    [invoiceId],
  );
  if (!invoiceResult.rowCount) return null;

  const [linesResult, paymentsResult] = await Promise.all([
    client.query(
      `SELECT line_item_id, category, description, quantity, unit_price_xaf, line_total_xaf, created_at
         FROM billing_invoice_line_items
        WHERE invoice_id = $1
        ORDER BY created_at, line_item_id`,
      [invoiceId],
    ),
    client.query(
      `SELECT payment_id, invoice_id, receipt_number, amount_xaf, payment_method,
              external_ref, collected_by, paid_at
         FROM billing_payments
        WHERE invoice_id = $1
        ORDER BY paid_at, payment_id`,
      [invoiceId],
    ),
  ]);
  return {
    ...mapInvoice(invoiceResult.rows[0]),
    lineItems: linesResult.rows.map((row) => ({
      lineItemId: row.line_item_id,
      category: row.category,
      description: row.description,
      quantity: row.quantity,
      unitPriceXaf: row.unit_price_xaf,
      lineTotalXaf: row.line_total_xaf,
      createdAt: row.created_at,
    })),
    payments: paymentsResult.rows.map(mapPayment),
  };
}

async function allocateNumber(client, kind, year) {
  const result = await client.query(
    `INSERT INTO billing_number_counters (number_kind, year, last_number)
     VALUES ($1, $2, 1)
     ON CONFLICT (number_kind, year)
     DO UPDATE SET last_number = billing_number_counters.last_number + 1
     RETURNING last_number`,
    [kind, year],
  );
  return `${kind}-${year}-${String(result.rows[0].last_number).padStart(6, '0')}`;
}

async function getClinicYear(client, timeZone) {
  const result = await client.query('SELECT clock_timestamp() AS current_time');
  return new Intl.DateTimeFormat('en', { timeZone, year: 'numeric' }).format(result.rows[0].current_time);
}

async function insertOutboxEvent(client, type, aggregateId, correlationId, data) {
  const eventId = randomUUID();
  const occurredAt = new Date().toISOString();
  const event = { eventId, type, occurredAt, correlationId, data };
  await client.query(
    `INSERT INTO billing_event_outbox (event_id, event_type, aggregate_id, payload, delivery_status, created_at)
     VALUES ($1, $2, $3, $4::jsonb, 'PENDING', $5)`,
    [eventId, type, aggregateId, JSON.stringify(event), occurredAt],
  );
}

export class BillingRepository {
  constructor(pool, { clinicTimeZone }) {
    this.pool = pool;
    this.clinicTimeZone = clinicTimeZone;
  }

  async healthCheck() {
    const result = await this.pool.query(
      `SELECT to_regclass('public.billing_invoices') IS NOT NULL
          AND to_regclass('public.billing_service_tariffs') IS NOT NULL
          AND to_regclass('public.billing_audit_entries') IS NOT NULL
          AND to_regclass('public.billing_number_counters') IS NOT NULL
          AND to_regclass('public.billing_invoice_line_items') IS NOT NULL
          AND to_regclass('public.billing_payments') IS NOT NULL
          AND to_regclass('public.billing_event_outbox') IS NOT NULL AS ready`,
    );
    if (!result.rows[0].ready) {
      throw unavailable();
    }
  }

  async listTariffs({ category, isActive, limit, offset }) {
    const values = [];
    const filters = [];
    if (category) {
      values.push(category);
      filters.push(`category = $${values.length}`);
    }
    if (isActive !== undefined) {
      values.push(isActive);
      filters.push(`is_active = $${values.length}`);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await this.pool.query(
      `SELECT count(*)::text AS total FROM billing_service_tariffs ${where}`,
      values,
    );
    values.push(limit, offset);
    const rowsResult = await this.pool.query(
      `SELECT ${TARIFF_COLUMNS}
         FROM billing_service_tariffs
         ${where}
        ORDER BY category, service_code
        LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values,
    );
    return { rows: rowsResult.rows.map(mapTariff), total: countResult.rows[0].total };
  }

  async createTariff({ input, actorId, idempotencyKey, requestHash }) {
    try {
      return await transaction(this.pool, async (client) => {
        const replay = await client.query(
          `SELECT action, request_hash, after_state
             FROM billing_audit_entries
            WHERE actor_id = $1 AND idempotency_key = $2`,
          [actorId, idempotencyKey],
        );
        if (replay.rowCount) {
          if (replay.rows[0].action !== 'TARIFF_CREATED' || replay.rows[0].request_hash !== requestHash) {
            throw conflict('Idempotency-Key was already used for a different tariff request.');
          }
          return { tariff: replay.rows[0].after_state, idempotentReplay: true };
        }

        const tariffResult = await client.query(
          `INSERT INTO billing_service_tariffs
            (service_code, category, name_en, name_fr, unit_price_xaf)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING ${TARIFF_COLUMNS}`,
          [input.serviceCode, input.category, input.nameEn, input.nameFr, input.unitPriceXaf.toString()],
        );
        const tariff = mapTariff(tariffResult.rows[0]);
        await client.query(
          `INSERT INTO billing_audit_entries
            (audit_entry_id, actor_id, action, target_id, after_state, idempotency_key, request_hash)
           VALUES ($1, $2, 'TARIFF_CREATED', $3, $4::jsonb, $5, $6)`,
          [randomUUID(), actorId, input.serviceCode, JSON.stringify(tariff), idempotencyKey, requestHash],
        );
        return { tariff, idempotentReplay: false };
      });
    } catch (error) {
      if (error?.code !== PG_UNIQUE_VIOLATION) throw error;
      const replay = await this.pool.query(
        `SELECT action, request_hash, after_state
           FROM billing_audit_entries
          WHERE actor_id = $1 AND idempotency_key = $2`,
        [actorId, idempotencyKey],
      );
      if (replay.rowCount) {
        if (replay.rows[0].action !== 'TARIFF_CREATED' || replay.rows[0].request_hash !== requestHash) {
          throw conflict('Idempotency-Key was already used for a different tariff request.');
        }
        return { tariff: replay.rows[0].after_state, idempotentReplay: true };
      }
      throw conflict('A tariff with this serviceCode already exists.');
    }
  }

  async updateTariff({ serviceCode, changes, actorId, idempotencyKey, requestHash }) {
    try {
      return await transaction(this.pool, async (client) => {
        const replay = await client.query(
          `SELECT action, request_hash, after_state
             FROM billing_audit_entries
            WHERE actor_id = $1 AND idempotency_key = $2`,
          [actorId, idempotencyKey],
        );
        if (replay.rowCount) {
          if (replay.rows[0].action !== 'TARIFF_UPDATED'
            || replay.rows[0].target_id !== serviceCode
            || replay.rows[0].request_hash !== requestHash) {
            throw conflict('Idempotency-Key was already used for a different tariff request.');
          }
          return { tariff: replay.rows[0].after_state, idempotentReplay: true };
        }

        const currentResult = await client.query(
          `SELECT ${TARIFF_COLUMNS}
             FROM billing_service_tariffs
            WHERE service_code = $1
            FOR UPDATE`,
          [serviceCode],
        );
        if (!currentResult.rowCount) throw notFound();
        const before = mapTariff(currentResult.rows[0]);
        const after = {
          ...before,
          nameEn: changes.nameEn ?? before.nameEn,
          nameFr: changes.nameFr ?? before.nameFr,
          unitPriceXaf: changes.unitPriceXaf === undefined
            ? before.unitPriceXaf
            : changes.unitPriceXaf.toString(),
          isActive: changes.isActive ?? before.isActive,
        };
        const updatedResult = await client.query(
          `UPDATE billing_service_tariffs
              SET name_en = $2,
                  name_fr = $3,
                  unit_price_xaf = $4,
                  is_active = $5,
                  updated_at = clock_timestamp()
            WHERE service_code = $1
            RETURNING ${TARIFF_COLUMNS}`,
          [serviceCode, after.nameEn, after.nameFr, after.unitPriceXaf, after.isActive],
        );
        const tariff = mapTariff(updatedResult.rows[0]);
        await client.query(
          `INSERT INTO billing_audit_entries
            (audit_entry_id, actor_id, action, target_id, reason, before_state, after_state,
             idempotency_key, request_hash)
           VALUES ($1, $2, 'TARIFF_UPDATED', $3, $4, $5::jsonb, $6::jsonb, $7, $8)`,
          [
            randomUUID(),
            actorId,
            serviceCode,
            changes.reason,
            JSON.stringify(before),
            JSON.stringify(tariff),
            idempotencyKey,
            requestHash,
          ],
        );
        return { tariff, idempotentReplay: false };
      });
    } catch (error) {
      if (error?.code !== PG_UNIQUE_VIOLATION) throw error;
      const replay = await this.pool.query(
        `SELECT action, target_id, request_hash, after_state
           FROM billing_audit_entries
          WHERE actor_id = $1 AND idempotency_key = $2`,
        [actorId, idempotencyKey],
      );
      if (!replay.rowCount) throw error;
      if (replay.rows[0].action !== 'TARIFF_UPDATED'
        || replay.rows[0].target_id !== serviceCode
        || replay.rows[0].request_hash !== requestHash) {
        throw conflict('Idempotency-Key was already used for a different tariff request.');
      }
      return { tariff: replay.rows[0].after_state, idempotentReplay: true };
    }
  }

  async listInvoices({ patientId, status, limit, offset }) {
    if (status && !INVOICE_STATUSES.has(status)) {
      throw unprocessable('status is not a supported invoice status.', { field: 'status' });
    }
    const values = [];
    const filters = [];
    if (patientId) {
      values.push(patientId);
      filters.push(`patient_id = $${values.length}`);
    }
    if (status) {
      values.push(status);
      filters.push(`status = $${values.length}`);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await this.pool.query(
      `SELECT count(*)::text AS total FROM billing_invoices ${where}`,
      values,
    );
    values.push(limit, offset);
    const rowsResult = await this.pool.query(
      `SELECT invoice_id, invoice_number, patient_id, encounter_id,
              subtotal_xaf, discount_xaf, net_total_xaf, amount_paid_xaf,
              balance_due_xaf, status, created_at, updated_at
         FROM billing_invoices
         ${where}
        ORDER BY created_at DESC, invoice_id DESC
        LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values,
    );
    return {
      rows: rowsResult.rows.map((row) => ({
        ...mapInvoice(row),
        lineItems: [],
        payments: [],
      })),
      total: countResult.rows[0].total,
    };
  }

  async getInvoice(invoiceId) {
    return getInvoiceSnapshot(this.pool, invoiceId);
  }

  async addManualItem({
    invoiceId,
    serviceCode,
    quantity,
    actorId,
    idempotencyKey,
    requestHash,
  }) {
    try {
      return await transaction(this.pool, async (client) => {
        const replay = await client.query(
          `SELECT invoice_id, request_hash
             FROM billing_invoice_line_items
            WHERE created_by = $1 AND idempotency_key = $2`,
          [actorId, idempotencyKey],
        );
        if (replay.rowCount) {
          if (replay.rows[0].request_hash !== requestHash || replay.rows[0].invoice_id !== invoiceId) {
            throw conflict('Idempotency-Key was already used for a different invoice item request.');
          }
          return {
            invoice: await getInvoiceSnapshot(client, invoiceId),
            idempotentReplay: true,
          };
        }

        const invoiceResult = await client.query(
          `SELECT invoice_id, invoice_number, patient_id, encounter_id, subtotal_xaf,
                  discount_xaf, net_total_xaf, amount_paid_xaf, balance_due_xaf,
                  status, created_at, updated_at
             FROM billing_invoices
            WHERE invoice_id = $1
            FOR UPDATE`,
          [invoiceId],
        );
        if (!invoiceResult.rowCount) throw notFound();
        const invoice = mapInvoice(invoiceResult.rows[0]);
        assertInvoiceCanAcceptManualLine(invoice);

        const tariffResult = await client.query(
          `SELECT service_code, category, name_en, unit_price_xaf
             FROM billing_service_tariffs
            WHERE service_code = $1 AND is_active = TRUE`,
          [serviceCode],
        );
        if (!tariffResult.rowCount) {
          throw unprocessable('The requested active service tariff is unavailable.', { field: 'serviceCode' });
        }
        const tariff = tariffResult.rows[0];
        const unitPriceXaf = parseXafAmount(tariff.unit_price_xaf, { allowZero: true });
        const lineTotalXaf = multiplyXaf(unitPriceXaf, quantity);
        const subtotalXaf = addXaf(BigInt(invoice.subtotalXaf), lineTotalXaf);
        const netTotalXaf = subtotalXaf - BigInt(invoice.discountXaf);
        const lineItemId = randomUUID();

        await client.query(
          `INSERT INTO billing_invoice_line_items
            (line_item_id, invoice_id, source_service, source_entity_id, source_event_id,
             idempotency_key, request_hash, created_by, service_code, category, description,
             quantity, unit_price_xaf, line_total_xaf, created_at)
           VALUES ($1, $2, NULL, NULL, NULL, $3, $4, $5, $6, $7, $8, $9, $10, $11, clock_timestamp())`,
          [
            lineItemId,
            invoiceId,
            idempotencyKey,
            requestHash,
            actorId,
            tariff.service_code,
            tariff.category,
            tariff.name_en,
            quantity,
            unitPriceXaf.toString(),
            lineTotalXaf.toString(),
          ],
        );
        await client.query(
          `UPDATE billing_invoices
              SET subtotal_xaf = $2,
                  net_total_xaf = $3,
                  balance_due_xaf = $3 - amount_paid_xaf,
                  updated_at = clock_timestamp()
            WHERE invoice_id = $1`,
          [invoiceId, subtotalXaf.toString(), netTotalXaf.toString()],
        );

        return {
          invoice: await getInvoiceSnapshot(client, invoiceId),
          idempotentReplay: false,
        };
      });
    } catch (error) {
      if (error?.code !== PG_UNIQUE_VIOLATION) throw error;
      const replay = await this.pool.query(
        `SELECT invoice_id, request_hash
           FROM billing_invoice_line_items
          WHERE created_by = $1 AND idempotency_key = $2`,
        [actorId, idempotencyKey],
      );
      if (!replay.rowCount) throw error;
      if (replay.rows[0].request_hash !== requestHash || replay.rows[0].invoice_id !== invoiceId) {
        throw conflict('Idempotency-Key was already used for a different invoice item request.');
      }
      return {
        invoice: await this.getInvoice(invoiceId),
        idempotentReplay: true,
      };
    }
  }

  async addBillableEvent(event) {
    const eventRule = SUPPORTED_EVENT_TYPES.get(event.type);
    if (!eventRule) {
      throw unprocessable('This event type or its billing policy is not approved for automatic invoicing.');
    }

    return transaction(this.pool, async (client) => {
      const duplicate = await client.query(
        `SELECT line.invoice_id, invoice.patient_id, invoice.encounter_id,
                line.service_code, line.category, line.quantity
           FROM billing_invoice_line_items AS line
           JOIN billing_invoices AS invoice ON invoice.invoice_id = line.invoice_id
          WHERE line.source_service = $1 AND line.source_entity_id = $2`,
        [eventRule.sourceService, event.data.sourceEntityId],
      );
      if (duplicate.rowCount) {
        const row = duplicate.rows[0];
        if (row.patient_id !== event.data.patientId
          || row.encounter_id !== event.data.encounterId
          || row.service_code !== event.data.serviceCode
          || row.category !== eventRule.category
          || row.quantity !== event.data.quantity) {
          throw conflict('A repeated source entity was received with different billing data.');
        }
        return { invoice: await getInvoiceSnapshot(client, row.invoice_id), idempotentReplay: true };
      }

      await client.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [event.data.encounterId],
      );
      let invoiceResult = await client.query(
        `SELECT invoice_id, invoice_number, patient_id, encounter_id, subtotal_xaf,
                discount_xaf, net_total_xaf, amount_paid_xaf, balance_due_xaf,
                status, created_at, updated_at
           FROM billing_invoices
          WHERE encounter_id = $1
          FOR UPDATE`,
        [event.data.encounterId],
      );
      if (!invoiceResult.rowCount) {
        const year = await getClinicYear(client, this.clinicTimeZone);
        const invoiceNumber = await allocateNumber(client, 'INV', year);
        const invoiceId = randomUUID();
        await client.query(
          `INSERT INTO billing_invoices
            (invoice_id, invoice_number, patient_id, encounter_id, subtotal_xaf,
             discount_xaf, net_total_xaf, amount_paid_xaf, balance_due_xaf,
             status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 0, 0, 0, 0, 0, 'UNPAID', clock_timestamp(), clock_timestamp())
           ON CONFLICT (encounter_id) DO NOTHING`,
          [invoiceId, invoiceNumber, event.data.patientId, event.data.encounterId],
        );
        invoiceResult = await client.query(
          `SELECT invoice_id, invoice_number, patient_id, encounter_id, subtotal_xaf,
                  discount_xaf, net_total_xaf, amount_paid_xaf, balance_due_xaf,
                  status, created_at, updated_at
             FROM billing_invoices
            WHERE encounter_id = $1
            FOR UPDATE`,
          [event.data.encounterId],
        );
      }

      const invoice = mapInvoice(invoiceResult.rows[0]);
      if (invoice.patientId !== event.data.patientId) {
        throw conflict('The event patient does not match the existing encounter invoice.');
      }
      assertInvoiceCanAcceptManualLine(invoice);

      const tariffResult = await client.query(
        `SELECT service_code, category, name_en, unit_price_xaf
           FROM billing_service_tariffs
          WHERE service_code = $1 AND is_active = TRUE`,
        [event.data.serviceCode],
      );
      if (!tariffResult.rowCount || tariffResult.rows[0].category !== eventRule.category) {
        throw unprocessable('No active tariff matches the billable event.');
      }
      const tariff = tariffResult.rows[0];
      const unitPriceXaf = parseXafAmount(tariff.unit_price_xaf, { allowZero: true });
      const lineTotalXaf = multiplyXaf(unitPriceXaf, event.data.quantity);
      const subtotalXaf = addXaf(BigInt(invoice.subtotalXaf), lineTotalXaf);
      const lineInsert = await client.query(
        `INSERT INTO billing_invoice_line_items
          (line_item_id, invoice_id, source_service, source_entity_id, source_event_id,
           created_by, service_code, category, description, quantity,
           unit_price_xaf, line_total_xaf, created_at)
         VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, $8, $9, $10, $11, clock_timestamp())
         ON CONFLICT (source_service, source_entity_id)
           WHERE source_service IS NOT NULL DO NOTHING
         RETURNING line_item_id`,
        [
          randomUUID(),
          invoice.invoiceId,
          eventRule.sourceService,
          event.data.sourceEntityId,
          event.eventId,
          tariff.service_code,
          tariff.category,
          tariff.name_en,
          event.data.quantity,
          unitPriceXaf.toString(),
          lineTotalXaf.toString(),
        ],
      );
      if (!lineInsert.rowCount) {
        const duplicateLine = await client.query(
          `SELECT line.invoice_id, invoice.patient_id, invoice.encounter_id,
                  line.service_code, line.category, line.quantity
             FROM billing_invoice_line_items AS line
             JOIN billing_invoices AS invoice ON invoice.invoice_id = line.invoice_id
            WHERE line.source_service = $1 AND line.source_entity_id = $2`,
          [eventRule.sourceService, event.data.sourceEntityId],
        );
        if (!duplicateLine.rowCount) throw new Error('Idempotency record was not persisted.');
        const row = duplicateLine.rows[0];
        if (row.patient_id !== event.data.patientId
          || row.encounter_id !== event.data.encounterId
          || row.service_code !== event.data.serviceCode
          || row.category !== eventRule.category
          || row.quantity !== event.data.quantity) {
          throw conflict('A repeated source entity was received with different billing data.');
        }
        return {
          invoice: await getInvoiceSnapshot(client, row.invoice_id),
          idempotentReplay: true,
        };
      }

      await client.query(
        `UPDATE billing_invoices
            SET subtotal_xaf = subtotal_xaf + $2::bigint,
                net_total_xaf = net_total_xaf + $2::bigint,
                balance_due_xaf = balance_due_xaf + $2::bigint,
                updated_at = clock_timestamp()
          WHERE invoice_id = $1`,
        [invoice.invoiceId, lineTotalXaf.toString()],
      );
      return {
        invoice: await getInvoiceSnapshot(client, invoice.invoiceId),
        idempotentReplay: false,
      };
    });
  }

  async recordPayment({
    invoiceId,
    amountXaf,
    paymentMethod,
    externalRef,
    actorId,
    idempotencyKey,
    requestHash,
    correlationId,
  }) {
    try {
      return await transaction(this.pool, async (client) => {
        const priorPayment = await client.query(
          `SELECT payment_id, invoice_id, receipt_number, amount_xaf, payment_method,
                  external_ref, collected_by, paid_at, request_hash
             FROM billing_payments
            WHERE collected_by = $1 AND idempotency_key = $2`,
          [actorId, idempotencyKey],
        );
        if (priorPayment.rowCount) {
          if (priorPayment.rows[0].request_hash !== requestHash
            || priorPayment.rows[0].invoice_id !== invoiceId) {
            throw conflict('Idempotency-Key was already used for a different payment request.');
          }
          const payment = mapPayment(priorPayment.rows[0]);
          return {
            payment,
            invoice: await getInvoiceSnapshot(client, invoiceId),
            idempotentReplay: true,
          };
        }

        const invoiceResult = await client.query(
          `SELECT invoice_id, invoice_number, patient_id, encounter_id,
                  subtotal_xaf, discount_xaf, net_total_xaf, amount_paid_xaf,
                  balance_due_xaf, status, created_at, updated_at
             FROM billing_invoices
            WHERE invoice_id = $1
            FOR UPDATE`,
          [invoiceId],
        );
        if (!invoiceResult.rowCount) throw notFound();
        const invoice = mapInvoice(invoiceResult.rows[0]);
        if (!['UNPAID', 'PARTIALLY_PAID'].includes(invoice.status)) {
          throw conflict('Only UNPAID or PARTIALLY_PAID invoices can accept a payment.');
        }
        const balanceDueXaf = BigInt(invoice.balanceDueXaf);
        if (amountXaf > balanceDueXaf) {
          throw unprocessable('Payment amount exceeds the current balance due.', {
            balanceDueXaf: balanceDueXaf.toString(),
            currency: 'XAF',
          });
        }

        const paidAmount = addXaf(BigInt(invoice.amountPaidXaf), amountXaf);
        const newBalance = BigInt(invoice.netTotalXaf) - paidAmount;
        const nextStatus = newBalance === 0n ? 'PAID' : 'PARTIALLY_PAID';
        const year = await getClinicYear(client, this.clinicTimeZone);
        const receiptNumber = await allocateNumber(client, 'REC', year);
        const paymentId = randomUUID();
        const paidAtResult = await client.query('SELECT clock_timestamp() AS paid_at');
        const paidAt = paidAtResult.rows[0].paid_at;

        await client.query(
          `INSERT INTO billing_payments
            (payment_id, invoice_id, receipt_number, amount_xaf, payment_method,
             external_ref, collected_by, paid_at, idempotency_key, request_hash)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            paymentId,
            invoiceId,
            receiptNumber,
            amountXaf.toString(),
            paymentMethod,
            externalRef,
            actorId,
            paidAt,
            idempotencyKey,
            requestHash,
          ],
        );
        await client.query(
          `UPDATE billing_invoices
              SET amount_paid_xaf = $2,
                  balance_due_xaf = $3,
                  status = $4,
                  updated_at = clock_timestamp()
            WHERE invoice_id = $1`,
          [invoiceId, paidAmount.toString(), newBalance.toString(), nextStatus],
        );

        const payment = {
          paymentId,
          invoiceId,
          receiptNumber,
          amountXaf: amountXaf.toString(),
          paymentMethod,
          externalRef,
          collectedBy: actorId,
          paidAt,
        };
        await insertOutboxEvent(client, 'payment.recorded.v1', invoiceId, correlationId, {
          invoiceId,
          patientId: invoice.patientId,
          paymentId,
          receiptNumber,
          amountXaf: amountXaf.toString(),
          paymentMethod,
          paidAt: paidAt.toISOString(),
        });
        if (nextStatus === 'PAID') {
          await insertOutboxEvent(client, 'invoice.settled.v1', invoiceId, correlationId, {
            invoiceId,
            patientId: invoice.patientId,
            netTotalXaf: invoice.netTotalXaf,
            settledAt: paidAt.toISOString(),
          });
        }
        return {
          payment,
          invoice: await getInvoiceSnapshot(client, invoiceId),
          idempotentReplay: false,
        };
      });
    } catch (error) {
      if (error?.code !== PG_UNIQUE_VIOLATION) throw error;
      const duplicate = await this.pool.query(
        `SELECT payment_id, invoice_id, receipt_number, amount_xaf, payment_method,
                external_ref, collected_by, paid_at, request_hash
           FROM billing_payments
          WHERE collected_by = $1 AND idempotency_key = $2`,
        [actorId, idempotencyKey],
      );
      if (!duplicate.rowCount) throw error;
      if (duplicate.rows[0].request_hash !== requestHash || duplicate.rows[0].invoice_id !== invoiceId) {
        throw conflict('Idempotency-Key was already used for a different payment request.');
      }
      return {
        payment: mapPayment(duplicate.rows[0]),
        invoice: await this.getInvoice(invoiceId),
        idempotentReplay: true,
      };
    }
  }
}
