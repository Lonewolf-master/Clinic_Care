import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

export type BillingLanguage = 'en' | 'fr';
export type InvoiceStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'VOIDED';
export type TariffCategory = 'CONSULTATION' | 'LABORATORY' | 'PROCEDURE' | 'CONSUMABLE';
export type PaymentMethod = 'CASH_XAF' | 'MTN_MOMO' | 'ORANGE_MONEY';

export const BILLING_PERMISSIONS = [
  'BILLING_VIEW_TARIFFS',
  'BILLING_CREATE_TARIFF',
  'BILLING_UPDATE_TARIFF',
  'BILLING_LIST_INVOICES',
  'BILLING_GET_INVOICE',
  'BILLING_ADD_INVOICE_ITEM',
  'BILLING_RECORD_PAYMENT',
] as const;

export const BILLING_ENTRY_PERMISSIONS = [
  'BILLING_LIST_INVOICES',
  'BILLING_VIEW_TARIFFS',
  'BILLING_CREATE_TARIFF',
] as const;

export interface BillingPageMeta {
  limit: number;
  offset: number;
  total: string;
}

export interface BillingEnvelope<T> {
  data: T;
  meta: Record<string, unknown> & { page?: BillingPageMeta };
  cleanupWarning?: string;
}

export interface InvoiceSummary {
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  status: InvoiceStatus;
  subtotalXaf: string;
  discountXaf: string;
  netTotalXaf: string;
  amountPaidXaf: string;
  balanceDueXaf: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  lineItemId: string;
  category: string;
  description: string;
  quantity: number;
  unitPriceXaf: string;
  lineTotalXaf: string;
  createdAt: string;
}

export interface BillingPayment {
  paymentId: string;
  receiptNumber: string;
  amountXaf: string;
  paymentMethod: PaymentMethod;
  externalRef: string | null;
  collectedBy: string;
  paidAt: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  encounterId: string | null;
  lineItems: InvoiceLineItem[];
  payments: BillingPayment[];
}

export interface ServiceTariff {
  serviceCode: string;
  category: TariffCategory;
  nameEn: string;
  nameFr: string;
  unitPriceXaf: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentReceipt {
  invoice: InvoiceDetail;
  payment: BillingPayment;
  receiptHtml: string;
  idempotentReplay: boolean;
}

export interface BillingFailure {
  status: number;
  code: string;
  message: string;
  field?: string;
  retryable: boolean;
}

export class BillingApiError extends Error {
  constructor(readonly failure: BillingFailure) {
    super(failure.message);
    this.name = 'BillingApiError';
  }
}

interface ApiEnvelope<T> {
  data: T;
  meta: Record<string, unknown>;
}

interface MutationRecord {
  fingerprint: string;
  key: string;
}

type MutationRecords = Record<string, MutationRecord[]>;

const STORAGE_KEY = 'cliniccare.billing.pending-mutations.v1';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const XAF_PATTERN = /^(0|[1-9][0-9]*)$/;
const POSTGRES_BIGINT_MAX = 9223372036854775807n;
const INVOICE_STATUSES: InvoiceStatus[] = ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED'];
const TARIFF_CATEGORIES: TariffCategory[] = ['CONSULTATION', 'LABORATORY', 'PROCEDURE', 'CONSUMABLE'];
const PAYMENT_METHODS: PaymentMethod[] = ['CASH_XAF', 'MTN_MOMO', 'ORANGE_MONEY'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMutationRecord(value: unknown): value is MutationRecord {
  return isRecord(value) && typeof value.fingerprint === 'string' && typeof value.key === 'string';
}

function invalidResponse(status: number, language: BillingLanguage): BillingApiError {
  return new BillingApiError({
    status,
    code: 'ERR_INVALID_RESPONSE',
    message: language === 'fr'
      ? 'Le service de facturation a renvoyé une réponse invalide.'
      : 'The billing service returned an invalid response.',
    retryable: status >= 500 || (status >= 200 && status < 300),
  });
}

function readFailure(payload: unknown, status: number, language: BillingLanguage): BillingApiError {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
  const details = isRecord(error.details) ? error.details : {};
  const fields = Array.isArray(details.fields) ? details.fields : [];
  const firstField = fields.find(isRecord);
  const fallback = status === 401
    ? (language === 'fr' ? 'Reconnectez-vous pour continuer.' : 'Sign in again to continue.')
    : status === 403
      ? (language === 'fr' ? 'Votre compte n’est pas autorisé à effectuer cette action.' : 'Your account is not permitted to perform this action.')
      : status === 404
        ? (language === 'fr' ? 'Cet élément de facturation est introuvable.' : 'This billing record was not found.')
        : status === 409
          ? (language === 'fr' ? 'Cette opération est en conflit avec l’état actuel de la facture.' : 'This operation conflicts with the current invoice state.')
          : status === 422
            ? (language === 'fr' ? 'Vérifiez les données saisies et le solde de la facture.' : 'Check the entered values and the invoice balance.')
            : status >= 500
              ? (language === 'fr' ? 'Le service de facturation est temporairement indisponible.' : 'The billing service is temporarily unavailable.')
              : (language === 'fr' ? `La requête a échoué (HTTP ${status}).` : `The request failed (HTTP ${status}).`);

  return new BillingApiError({
    status,
    code: typeof error.code === 'string' ? error.code : '',
    message: typeof error.message === 'string' && error.message.trim() ? error.message : fallback,
    field: firstField && typeof firstField.field === 'string' ? firstField.field : undefined,
    retryable: status >= 500,
  });
}

function readMutationRecords(): MutationRecords {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
  } catch {
    throw new BillingApiError({
      status: 0,
      code: 'ERR_IDEMPOTENCY_STORAGE',
      message: 'Secure retry storage is unavailable. The change was not submitted.',
      retryable: false,
    });
  }
  if (raw === null) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BillingApiError({
      status: 0,
      code: 'ERR_IDEMPOTENCY_STORAGE',
      message: 'Saved retry information is invalid. The change was not submitted.',
      retryable: false,
    });
  }
  if (!isRecord(parsed)) {
    throw new BillingApiError({
      status: 0,
      code: 'ERR_IDEMPOTENCY_STORAGE',
      message: 'Saved retry information is invalid. The change was not submitted.',
      retryable: false,
    });
  }
  const records: MutationRecords = {};
  for (const [namespace, value] of Object.entries(parsed)) {
    const savedRecords = Array.isArray(value) ? value : [value];
    if (!savedRecords.every(isMutationRecord)) {
      throw new BillingApiError({
        status: 0,
        code: 'ERR_IDEMPOTENCY_STORAGE',
        message: 'Saved retry information is invalid. The change was not submitted.',
        retryable: false,
      });
    }
    records[namespace] = savedRecords;
  }
  return records;
}

function writeMutationRecords(records: MutationRecords) {
  try {
    if (Object.keys(records).length === 0) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    throw new BillingApiError({
      status: 0,
      code: 'ERR_IDEMPOTENCY_STORAGE',
      message: 'Secure retry information could not be saved. The change was not submitted.',
      retryable: false,
    });
  }
}

async function requestFingerprint(body: unknown): Promise<string> {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle || !cryptoApi.getRandomValues) {
    throw new BillingApiError({
      status: 0,
      code: 'ERR_SECURE_CRYPTO_UNAVAILABLE',
      message: 'Secure browser cryptography is unavailable. The change was not submitted.',
      retryable: false,
    });
  }
  const digest = await cryptoApi.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(body)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function randomKey(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `billing-${hex}`;
}

async function getIdempotencyKey(namespace: string, body: unknown): Promise<string> {
  const fingerprint = await requestFingerprint(body);
  const records = readMutationRecords();
  const previous = records[namespace]?.find((record) => record.fingerprint === fingerprint);
  if (previous) return previous.key;
  const key = randomKey();
  records[namespace] = [...(records[namespace] ?? []), { fingerprint, key }];
  writeMutationRecords(records);
  return key;
}

function clearIdempotencyKey(namespace: string, key: string, language: BillingLanguage): string | undefined {
  try {
    const records = readMutationRecords();
    const namespaceRecords = records[namespace];
    const matchingIndex = namespaceRecords?.findIndex((record) => record.key === key) ?? -1;
    if (namespaceRecords && matchingIndex >= 0) {
      namespaceRecords.splice(matchingIndex, 1);
      if (namespaceRecords.length === 0) delete records[namespace];
      writeMutationRecords(records);
    }
    return undefined;
  } catch {
    const isPayment = namespace.endsWith('/payments');
    if (language === 'fr') {
      return isPayment
        ? 'Le paiement a réussi, mais la clé de nouvelle tentative n’a pas pu être effacée. Vérifiez le reçu dans l’historique de la facture, puis demandez à un responsable de facturation d’effacer uniquement l’entrée de nouvelle tentative correspondante de cette session avant tout paiement identique. Ne réessayez pas tant que le paiement n’a pas été rapproché.'
        : 'La modification a réussi, mais sa clé de nouvelle tentative n’a pas pu être effacée. Rapprochez le résultat avec le dossier de facturation, puis demandez à un responsable d’effacer uniquement l’entrée correspondante de cette session avant de répéter la même opération.';
    }
    return isPayment
      ? 'The payment succeeded, but its retry key could not be cleared. Reconcile the receipt against the invoice payment history, then ask a Billing administrator to clear only the matching retry entry from this browser session before another identical payment. Do not retry until the payment is reconciled.'
      : 'The billing change succeeded, but its retry key could not be cleared. Reconcile the result with its billing record, then ask a Billing administrator to clear only the matching retry entry from this browser session before repeating the same operation.';
  }
}

function requiredString(record: Record<string, unknown>, key: string, language: BillingLanguage): string {
  const value = record[key];
  if (typeof value !== 'string' || !value) throw invalidResponse(200, language);
  return value;
}

function amount(record: Record<string, unknown>, key: string, language: BillingLanguage): string {
  const value = record[key];
  if (typeof value !== 'string' || !XAF_PATTERN.test(value) || value.length > 19 || BigInt(value) > POSTGRES_BIGINT_MAX) {
    throw invalidResponse(200, language);
  }
  return value;
}

function parseInvoiceSummary(value: unknown, language: BillingLanguage): InvoiceSummary {
  if (!isRecord(value)) throw invalidResponse(200, language);
  const status = value.status;
  if (
    typeof value.invoiceId !== 'string' || !UUID_PATTERN.test(value.invoiceId) ||
    typeof value.patientId !== 'string' || !UUID_PATTERN.test(value.patientId) ||
    typeof value.invoiceNumber !== 'string' ||
    typeof status !== 'string' || !INVOICE_STATUSES.includes(status as InvoiceStatus)
  ) {
    throw invalidResponse(200, language);
  }
  return {
    invoiceId: value.invoiceId,
    invoiceNumber: value.invoiceNumber,
    patientId: value.patientId,
    status: status as InvoiceStatus,
    subtotalXaf: amount(value, 'subtotalXaf', language),
    discountXaf: amount(value, 'discountXaf', language),
    netTotalXaf: amount(value, 'netTotalXaf', language),
    amountPaidXaf: amount(value, 'amountPaidXaf', language),
    balanceDueXaf: amount(value, 'balanceDueXaf', language),
    createdAt: requiredString(value, 'createdAt', language),
    updatedAt: requiredString(value, 'updatedAt', language),
  };
}

function parsePayment(value: unknown, language: BillingLanguage): BillingPayment {
  if (!isRecord(value)) throw invalidResponse(200, language);
  const paymentMethod = value.paymentMethod;
  if (
    typeof value.paymentId !== 'string' ||
    typeof value.receiptNumber !== 'string' ||
    typeof value.collectedBy !== 'string' ||
    typeof value.paidAt !== 'string' ||
    typeof paymentMethod !== 'string' ||
    !PAYMENT_METHODS.includes(paymentMethod as PaymentMethod) ||
    (value.externalRef !== undefined && value.externalRef !== null && typeof value.externalRef !== 'string')
  ) {
    throw invalidResponse(200, language);
  }
  return {
    paymentId: value.paymentId,
    receiptNumber: value.receiptNumber,
    amountXaf: amount(value, 'amountXaf', language),
    paymentMethod: paymentMethod as PaymentMethod,
    externalRef: typeof value.externalRef === 'string' ? value.externalRef : null,
    collectedBy: value.collectedBy,
    paidAt: value.paidAt,
  };
}

function parseInvoiceDetail(value: unknown, language: BillingLanguage): InvoiceDetail {
  const summary = parseInvoiceSummary(value, language);
  if (!isRecord(value) || !Array.isArray(value.lineItems) || !Array.isArray(value.payments)) {
    throw invalidResponse(200, language);
  }
  const lineItems = value.lineItems.map((item): InvoiceLineItem => {
    if (
      !isRecord(item) ||
      typeof item.lineItemId !== 'string' ||
      typeof item.category !== 'string' ||
      typeof item.description !== 'string' ||
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      typeof item.createdAt !== 'string'
    ) {
      throw invalidResponse(200, language);
    }
    return {
      lineItemId: item.lineItemId,
      category: item.category,
      description: item.description,
      quantity: item.quantity,
      unitPriceXaf: amount(item, 'unitPriceXaf', language),
      lineTotalXaf: amount(item, 'lineTotalXaf', language),
      createdAt: item.createdAt,
    };
  });
  if (value.encounterId !== null && typeof value.encounterId !== 'string') throw invalidResponse(200, language);
  return {
    ...summary,
    encounterId: value.encounterId,
    lineItems,
    payments: value.payments.map((payment) => parsePayment(payment, language)),
  };
}

function parseTariff(value: unknown, language: BillingLanguage): ServiceTariff {
  if (!isRecord(value) || typeof value.category !== 'string' || !TARIFF_CATEGORIES.includes(value.category as TariffCategory) || typeof value.isActive !== 'boolean') {
    throw invalidResponse(200, language);
  }
  return {
    serviceCode: requiredString(value, 'serviceCode', language),
    category: value.category as TariffCategory,
    nameEn: requiredString(value, 'nameEn', language),
    nameFr: requiredString(value, 'nameFr', language),
    unitPriceXaf: amount(value, 'unitPriceXaf', language),
    isActive: value.isActive,
    createdAt: requiredString(value, 'createdAt', language),
    updatedAt: requiredString(value, 'updatedAt', language),
  };
}

function parsePageMeta(meta: Record<string, unknown>, language: BillingLanguage): BillingPageMeta {
  if (!isRecord(meta.page)) throw invalidResponse(200, language);
  const { limit, offset, total } = meta.page;
  if (
    typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 ||
    typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0 ||
    (typeof total !== 'number' && typeof total !== 'string') ||
    !/^(0|[1-9][0-9]*)$/.test(String(total))
  ) {
    throw invalidResponse(200, language);
  }
  return { limit, offset, total: String(total) };
}

function isApiEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  return isRecord(value) && 'data' in value && isRecord(value.meta);
}

async function call<T>(
  path: string,
  language: BillingLanguage,
  parse: (data: unknown) => T,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    mutationNamespace?: string;
    signal?: AbortSignal;
  } = {},
): Promise<BillingEnvelope<T>> {
  let token: string | null;
  try {
    token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    throw new BillingApiError({
      status: 0,
      code: 'ERR_SESSION_STORAGE',
      message: language === 'fr'
        ? 'La session du navigateur est inaccessible. La requête n’a pas été envoyée.'
        : 'Browser session storage is unavailable. The request was not sent.',
      retryable: false,
    });
  }
  if (!token) {
    throw new BillingApiError({
      status: 401,
      code: 'ERR_UNAUTHENTICATED',
      message: language === 'fr' ? 'Reconnectez-vous pour continuer.' : 'Sign in again to continue.',
      retryable: false,
    });
  }

  const method = options.method ?? 'GET';
  let idempotencyKey: string | undefined;
  if (options.mutationNamespace) {
    idempotencyKey = await getIdempotencyKey(options.mutationNamespace, options.body);
  }
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': language,
    Authorization: `Bearer ${token}`,
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new BillingApiError({
      status: 0,
      code: 'ERR_NETWORK',
      message: language === 'fr' ? 'Le service de facturation est inaccessible. Réessayez.' : 'The billing service could not be reached. Retry the same request.',
      retryable: true,
    });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) throw readFailure(null, response.status, language);
    throw invalidResponse(response.status, language);
  }
  if (!response.ok) throw readFailure(payload, response.status, language);
  if (!isApiEnvelope(payload)) throw invalidResponse(response.status, language);

  try {
    const data = parse(payload.data);
    let cleanupWarning: string | undefined;
    if (options.mutationNamespace && idempotencyKey) {
      cleanupWarning = clearIdempotencyKey(options.mutationNamespace, idempotencyKey, language);
    }
    return {
      data,
      meta: payload.meta,
      ...(cleanupWarning ? { cleanupWarning } : {}),
    };
  } catch (error) {
    if (error instanceof BillingApiError) throw error;
    throw invalidResponse(response.status, language);
  }
}

function parseList<T>(data: unknown, parseItem: (item: unknown) => T, language: BillingLanguage): T[] {
  if (!Array.isArray(data)) throw invalidResponse(200, language);
  return data.map(parseItem);
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function isXafAmount(value: string, allowZero = true): boolean {
  return XAF_PATTERN.test(value) && value.length <= 19 &&
    BigInt(value) <= POSTGRES_BIGINT_MAX && (allowZero || BigInt(value) > 0n);
}

export function formatXaf(value: string, language: BillingLanguage): string {
  if (!XAF_PATTERN.test(value)) throw new Error('Invalid XAF amount.');
  return new Intl.NumberFormat(language === 'fr' ? 'fr-CM' : 'en-CM', {
    maximumFractionDigits: 0,
  }).format(BigInt(value));
}

export function listInvoices(
  input: { status?: InvoiceStatus; limit: number; offset: number },
  language: BillingLanguage,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ limit: String(input.limit), offset: String(input.offset) });
  if (input.status) query.set('status', input.status);
  return call(
    `/api/v1/billing/invoices?${query.toString()}`,
    language,
    (data) => parseList(data, (item) => parseInvoiceSummary(item, language), language),
    { signal },
  ).then((result) => ({ ...result, meta: { ...result.meta, page: parsePageMeta(result.meta, language) } }));
}

export function getInvoice(invoiceId: string, language: BillingLanguage, signal?: AbortSignal) {
  if (!isUuid(invoiceId)) throw new Error('Invalid invoice ID.');
  return call(`/api/v1/billing/invoices/${encodeURIComponent(invoiceId)}`, language, (data) => parseInvoiceDetail(data, language), { signal });
}

export function listTariffs(
  input: { isActive: boolean; category?: TariffCategory; limit: number; offset: number },
  language: BillingLanguage,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({
    isActive: String(input.isActive),
    limit: String(input.limit),
    offset: String(input.offset),
  });
  if (input.category) query.set('category', input.category);
  return call(
    `/api/v1/billing/tariffs?${query.toString()}`,
    language,
    (data) => parseList(data, (item) => parseTariff(item, language), language),
    { signal },
  ).then((result) => ({ ...result, meta: { ...result.meta, page: parsePageMeta(result.meta, language) } }));
}

export function createTariff(
  body: Omit<ServiceTariff, 'isActive' | 'createdAt' | 'updatedAt'>,
  language: BillingLanguage,
) {
  const request = {
    serviceCode: body.serviceCode,
    category: body.category,
    nameEn: body.nameEn,
    nameFr: body.nameFr,
    unitPriceXaf: body.unitPriceXaf,
  };
  return call('/api/v1/billing/tariffs', language, (data) => parseTariff(data, language), {
    method: 'POST',
    body: request,
    mutationNamespace: 'POST:/api/v1/billing/tariffs',
  });
}

export function updateTariff(
  serviceCode: string,
  body: { nameEn?: string; nameFr?: string; unitPriceXaf?: string; isActive?: boolean; reason: string },
  language: BillingLanguage,
) {
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(serviceCode)) throw new Error('Invalid tariff service code.');
  return call(
    `/api/v1/billing/tariffs/${encodeURIComponent(serviceCode)}`,
    language,
    (data) => parseTariff(data, language),
    {
      method: 'PATCH',
      body,
      mutationNamespace: `PATCH:/api/v1/billing/tariffs/${serviceCode}`,
    },
  );
}

export function appendInvoiceItem(
  invoiceId: string,
  body: { serviceCode: string; quantity: number },
  language: BillingLanguage,
) {
  if (!isUuid(invoiceId)) throw new Error('Invalid invoice ID.');
  return call(
    `/api/v1/billing/invoices/${encodeURIComponent(invoiceId)}/items`,
    language,
    (data) => parseInvoiceDetail(data, language),
    {
      method: 'POST',
      body,
      mutationNamespace: `POST:/api/v1/billing/invoices/${invoiceId}/items`,
    },
  );
}

export function recordInvoicePayment(
  invoiceId: string,
  body: { amountXaf: string; paymentMethod: PaymentMethod; externalRef?: string },
  language: BillingLanguage,
) {
  if (!isUuid(invoiceId)) throw new Error('Invalid invoice ID.');
  return call(
    `/api/v1/billing/invoices/${encodeURIComponent(invoiceId)}/payments`,
    language,
    (data): PaymentReceipt => {
      if (!isRecord(data) || typeof data.receiptHtml !== 'string' || typeof data.idempotentReplay !== 'boolean') {
        throw invalidResponse(200, language);
      }
      return {
        invoice: parseInvoiceDetail(data.invoice, language),
        payment: parsePayment(data.payment, language),
        receiptHtml: data.receiptHtml,
        idempotentReplay: data.idempotentReplay,
      };
    },
    {
      method: 'POST',
      body,
      mutationNamespace: `POST:/api/v1/billing/invoices/${invoiceId}/payments`,
    },
  );
}
