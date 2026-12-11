import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  appendInvoiceItem,
  BILLING_ENTRY_PERMISSIONS,
  BillingApiError,
  createTariff,
  formatXaf,
  getInvoice,
  isXafAmount,
  listInvoices,
  listTariffs,
  recordInvoicePayment,
  updateTariff,
  type BillingFailure,
  type BillingLanguage,
  type BillingPageMeta,
  type InvoiceDetail,
  type InvoiceSummary,
  type InvoiceStatus,
  type PaymentMethod,
  type PaymentReceipt,
  type ServiceTariff,
  type TariffCategory,
} from './billingApi';

const PAGE_SIZE = 25;

const copy = {
  en: {
    eyebrow: 'M6 · BILLING & INVOICING',
    title: 'Billing workspace',
    intro: 'Review invoices, add approved tariff items, record supported payments, and manage tariffs when permitted.',
    back: 'Back to workspace',
    invoices: 'Invoices',
    tariffs: 'Tariffs',
    invoiceList: 'Invoice register',
    invoiceHint: 'Billing records contain patient identifiers only; patient names are not available in this service.',
    invoiceStatus: 'Invoice status',
    allStatuses: 'All statuses',
    search: 'Apply filters',
    searching: 'Loading invoices…',
    noInvoices: 'No invoices match these filters.',
    invoiceNumber: 'Invoice',
    patient: 'Patient ID',
    status: 'Status',
    total: 'Total',
    paid: 'Paid',
    balance: 'Balance due',
    created: 'Created',
    actions: 'Actions',
    view: 'View invoice',
    previous: 'Previous',
    next: 'Next',
    page: 'Page',
    of: 'of',
    invoiceDetail: 'Invoice details',
    closeDetails: 'Back to invoice list',
    subtotal: 'Subtotal',
    discount: 'Discount',
    lineItems: 'Invoice items',
    description: 'Description',
    category: 'Category',
    quantity: 'Quantity',
    unitPrice: 'Unit price',
    lineTotal: 'Line total',
    noItems: 'No line items are recorded on this invoice.',
    paymentHistory: 'Payment history',
    noPayments: 'No payments are recorded.',
    receipt: 'Receipt',
    collectedBy: 'Collected by',
    externalReference: 'External reference',
    paidAt: 'Paid at',
    printReceipt: 'Print receipt',
    addItem: 'Add tariff item',
    serviceCode: 'Tariff service code',
    serviceCodeHint: 'Enter an active service code. The service supplies the price.',
    addItemReview: 'Review item',
    payment: 'Record payment',
    amount: 'Amount (XAF)',
    paymentMethod: 'Payment method',
    consultation: 'Consultation',
    laboratory: 'Laboratory',
    procedure: 'Procedure',
    consumable: 'Consumable',
    pharmacy: 'Pharmacy',
    cash: 'Cash (XAF)',
    mtn: 'MTN Mobile Money',
    orange: 'Orange Money',
    externalRefHint: 'Required for Mobile Money; use the provider reference only.',
    reviewPayment: 'Review payment',
    createPayment: 'Confirm payment',
    confirmTitle: 'Confirm billing change',
    confirmItem: (code: string, quantity: number) => `Append ${quantity} × ${code} to this unpaid invoice? The tariff price will be applied by Billing Service.`,
    confirmPayment: (amountXaf: string) => `Record a payment of ${amountXaf} XAF on this invoice?`,
    confirmTariffCreate: (code: string) => `Create tariff ${code}? Verify the bilingual names and approved price before continuing.`,
    confirmTariffUpdate: (code: string) => `Save the tariff changes for ${code}? This action is recorded in the audit trail.`,
    confirm: 'Confirm',
    cancel: 'Cancel',
    retrySame: 'Retry the same request',
    cancelPending: 'Close',
    successPayment: 'Payment recorded and receipt issued.',
    successItem: 'Tariff item added to the invoice.',
    successTariffCreate: 'Tariff created.',
    successTariffUpdate: 'Tariff updated.',
    noTariffChanges: 'Change at least one tariff field before saving.',
    amountInvalid: 'Enter a positive whole-XAF amount.',
    amountExceedsBalance: 'Payment cannot exceed the current balance due.',
    methodInvalid: 'Choose a supported payment method.',
    externalRefRequired: 'Enter the Mobile Money provider reference.',
    externalRefTooLong: 'The provider reference must be 100 characters or fewer.',
    codeInvalid: 'Use 1–80 letters, numbers, dots, underscores, or hyphens.',
    quantityInvalid: 'Enter a whole quantity of at least 1.',
    tariffNamesRequired: 'Enter both English and French tariff names.',
    categoryRequired: 'Choose a tariff category.',
    priceInvalid: 'Enter a whole-XAF price (zero or greater).',
    reasonRequired: 'Enter a reason for the tariff change.',
    reasonTooLong: 'The reason must be 250 characters or fewer.',
    noTariffs: 'No tariffs match this filter.',
    tariffList: 'Service tariff catalogue',
    activeTariffs: 'Active tariffs',
    inactiveTariffs: 'Inactive tariffs',
    createTariff: 'Create tariff',
    serviceNameEn: 'Name (English)',
    serviceNameFr: 'Name (French)',
    edit: 'Edit',
    saveUpdate: 'Review changes',
    reason: 'Audit reason',
    active: 'Active',
    inactive: 'Inactive',
    setActive: 'Tariff is active',
    save: 'Save',
    tariffUpdate: 'Update tariff',
    refresh: 'Refresh',
    noToken: 'Your access token is missing. Sign in again before using Billing.',
    accessDenied: 'Your account does not have a Billing permission.',
    invalidResponse: 'The billing service returned an invalid response. No result was assumed.',
    unavailable: 'The billing service could not be reached. Retry the same request.',
    requestFailed: (status: number) => `The billing request failed (HTTP ${status}).`,
    noPermission: 'You do not have permission to use this action.',
    detailUnavailable: 'Invoice details are unavailable.',
    loadingDetail: 'Loading invoice details…',
    retry: 'Retry',
    xaf: 'XAF',
    createdAt: 'Created',
    idempotentReplay: 'This is the original result for the safely retried request.',
    cleanupWarning: 'The payment succeeded, but its retry key could not be cleared. Reconcile the receipt against invoice payment history, then ask a Billing administrator to clear only the matching retry entry from this browser session before another identical payment. Do not retry until reconciled.',
  },
  fr: {
    eyebrow: 'M6 · FACTURATION',
    title: 'Espace de facturation',
    intro: 'Consultez les factures, ajoutez des tarifs approuvés, enregistrez les paiements autorisés et gérez les tarifs selon vos droits.',
    back: 'Retour à l’espace de travail',
    invoices: 'Factures',
    tariffs: 'Tarifs',
    invoiceList: 'Registre des factures',
    invoiceHint: 'Les factures contiennent uniquement des identifiants de patient ; ce service ne fournit pas les noms.',
    invoiceStatus: 'État de la facture',
    allStatuses: 'Tous les états',
    search: 'Appliquer les filtres',
    searching: 'Chargement des factures…',
    noInvoices: 'Aucune facture ne correspond à ces filtres.',
    invoiceNumber: 'Facture',
    patient: 'Identifiant patient',
    status: 'État',
    total: 'Total',
    paid: 'Payé',
    balance: 'Solde dû',
    created: 'Créée le',
    actions: 'Actions',
    view: 'Voir la facture',
    previous: 'Précédent',
    next: 'Suivant',
    page: 'Page',
    of: 'sur',
    invoiceDetail: 'Détails de la facture',
    closeDetails: 'Retour à la liste',
    subtotal: 'Sous-total',
    discount: 'Remise',
    lineItems: 'Articles facturés',
    description: 'Description',
    category: 'Catégorie',
    quantity: 'Quantité',
    unitPrice: 'Prix unitaire',
    lineTotal: 'Total de la ligne',
    noItems: 'Aucun article n’est enregistré sur cette facture.',
    paymentHistory: 'Historique des paiements',
    noPayments: 'Aucun paiement enregistré.',
    receipt: 'Reçu',
    collectedBy: 'Encaissé par',
    externalReference: 'Référence externe',
    paidAt: 'Payé le',
    printReceipt: 'Imprimer le reçu',
    addItem: 'Ajouter un tarif',
    serviceCode: 'Code du tarif',
    serviceCodeHint: 'Saisissez un code de service actif. Le service applique le prix.',
    addItemReview: 'Vérifier l’article',
    payment: 'Enregistrer un paiement',
    amount: 'Montant (XAF)',
    paymentMethod: 'Mode de paiement',
    consultation: 'Consultation',
    laboratory: 'Laboratoire',
    procedure: 'Procédure',
    consumable: 'Consommable',
    pharmacy: 'Pharmacie',
    cash: 'Espèces (XAF)',
    mtn: 'MTN Mobile Money',
    orange: 'Orange Money',
    externalRefHint: 'Requis pour Mobile Money ; saisissez uniquement la référence du fournisseur.',
    reviewPayment: 'Vérifier le paiement',
    createPayment: 'Confirmer le paiement',
    confirmTitle: 'Confirmer la modification de facturation',
    confirmItem: (code: string, quantity: number) => `Ajouter ${quantity} × ${code} à cette facture impayée ? Le service appliquera le prix du tarif.`,
    confirmPayment: (amountXaf: string) => `Enregistrer un paiement de ${amountXaf} XAF sur cette facture ?`,
    confirmTariffCreate: (code: string) => `Créer le tarif ${code} ? Vérifiez les noms bilingues et le prix approuvé.`,
    confirmTariffUpdate: (code: string) => `Enregistrer les modifications du tarif ${code} ? Cette action sera auditée.`,
    confirm: 'Confirmer',
    cancel: 'Annuler',
    retrySame: 'Réessayer la même opération',
    cancelPending: 'Fermer',
    successPayment: 'Paiement enregistré et reçu émis.',
    successItem: 'Tarif ajouté à la facture.',
    successTariffCreate: 'Tarif créé.',
    successTariffUpdate: 'Tarif mis à jour.',
    noTariffChanges: 'Modifiez au moins un champ du tarif avant l’enregistrement.',
    amountInvalid: 'Saisissez un montant positif en XAF entiers.',
    amountExceedsBalance: 'Le paiement ne peut pas dépasser le solde dû.',
    methodInvalid: 'Choisissez un mode de paiement pris en charge.',
    externalRefRequired: 'Saisissez la référence du fournisseur Mobile Money.',
    externalRefTooLong: 'La référence ne doit pas dépasser 100 caractères.',
    codeInvalid: 'Utilisez 1 à 80 lettres, chiffres, points, tirets bas ou tirets.',
    quantityInvalid: 'Saisissez une quantité entière d’au moins 1.',
    tariffNamesRequired: 'Saisissez les noms du tarif en anglais et en français.',
    categoryRequired: 'Choisissez une catégorie de tarif.',
    priceInvalid: 'Saisissez un prix en XAF entiers (zéro ou plus).',
    reasonRequired: 'Saisissez le motif de la modification du tarif.',
    reasonTooLong: 'Le motif ne doit pas dépasser 250 caractères.',
    noTariffs: 'Aucun tarif ne correspond à ce filtre.',
    tariffList: 'Catalogue des tarifs',
    activeTariffs: 'Tarifs actifs',
    inactiveTariffs: 'Tarifs inactifs',
    createTariff: 'Créer un tarif',
    serviceNameEn: 'Nom (anglais)',
    serviceNameFr: 'Nom (français)',
    edit: 'Modifier',
    saveUpdate: 'Vérifier les modifications',
    reason: 'Motif d’audit',
    active: 'Actif',
    inactive: 'Inactif',
    setActive: 'Tarif actif',
    save: 'Enregistrer',
    tariffUpdate: 'Modifier le tarif',
    refresh: 'Actualiser',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous avant d’utiliser la facturation.',
    accessDenied: 'Votre compte ne possède aucune autorisation de facturation.',
    invalidResponse: 'Le service de facturation a renvoyé une réponse invalide. Aucun résultat n’a été supposé.',
    unavailable: 'Le service de facturation est inaccessible. Réessayez la même opération.',
    requestFailed: (status: number) => `La requête de facturation a échoué (HTTP ${status}).`,
    noPermission: 'Vous n’êtes pas autorisé à effectuer cette action.',
    detailUnavailable: 'Les détails de la facture sont indisponibles.',
    loadingDetail: 'Chargement des détails…',
    retry: 'Réessayer',
    xaf: 'XAF',
    createdAt: 'Créée le',
    idempotentReplay: 'Voici le résultat initial de cette opération réessayée de façon sécurisée.',
    cleanupWarning: 'Le paiement a réussi, mais sa clé de nouvelle tentative n’a pas pu être effacée. Rapprochez le reçu avec l’historique des paiements de la facture, puis demandez à un responsable de facturation d’effacer uniquement l’entrée correspondante de cette session avant tout paiement identique. Ne réessayez pas avant le rapprochement.',
  },
} as const;

type Copy = (typeof copy)[BillingLanguage];
type InvoiceFilters = { status: InvoiceStatus | '' };
type ConfirmAction =
  | { kind: 'payment'; invoiceId: string; body: { amountXaf: string; paymentMethod: PaymentMethod; externalRef?: string } }
  | { kind: 'item'; invoiceId: string; body: { serviceCode: string; quantity: number } }
  | { kind: 'create-tariff'; body: { serviceCode: string; category: TariffCategory; nameEn: string; nameFr: string; unitPriceXaf: string } }
  | { kind: 'update-tariff'; serviceCode: string; body: { nameEn?: string; nameFr?: string; unitPriceXaf?: string; isActive?: boolean; reason: string } };

function emptyTariffForm() {
  return {
    serviceCode: '',
    category: '' as TariffCategory | '',
    nameEn: '',
    nameFr: '',
    unitPriceXaf: '',
    reason: '',
    isActive: true,
  };
}

function hasPermission(permissions: string[], permission: string) {
  return permissions.includes(permission);
}

function statusLabel(status: InvoiceStatus, language: BillingLanguage) {
  const labels: Record<InvoiceStatus, string> = {
    UNPAID: language === 'fr' ? 'Impayée' : 'Unpaid',
    PARTIALLY_PAID: language === 'fr' ? 'Partiellement payée' : 'Partially paid',
    PAID: language === 'fr' ? 'Payée' : 'Paid',
    VOIDED: language === 'fr' ? 'Annulée' : 'Voided',
  };
  return labels[status];
}

function categoryLabel(category: string, text: Copy) {
  const categories: Record<string, string> = {
    CONSULTATION: text.consultation,
    LABORATORY: text.laboratory,
    PROCEDURE: text.procedure,
    CONSUMABLE: text.consumable,
    PHARMACY: text.pharmacy,
  };
  return categories[category] ?? category;
}

function pageCount(total: string, pageSize: number) {
  const recordCount = BigInt(total);
  const pages = recordCount === 0n ? 1n : (recordCount + BigInt(pageSize) - 1n) / BigInt(pageSize);
  const maxPages = BigInt(Math.floor(100000 / pageSize) + 1);
  return Number(pages > maxPages ? maxPages : pages);
}

function hasNextPage(offset: number, total: string, pageSize: number) {
  const nextOffset = offset + pageSize;
  return nextOffset <= 100000 && BigInt(nextOffset) < BigInt(total);
}

function dateLabel(value: string, language: BillingLanguage) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === 'fr' ? 'fr-CM' : 'en-CM', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function errorMessage(error: unknown, text: Copy) {
  if (error instanceof BillingApiError) {
    if (error.failure.code === 'ERR_UNAUTHENTICATED') return text.noToken;
    if (error.failure.code === 'ERR_INVALID_RESPONSE') return text.invalidResponse;
    if (error.failure.code === 'ERR_NETWORK') return text.unavailable;
    return error.failure.message || text.requestFailed(error.failure.status);
  }
  return text.invalidResponse;
}

function errorFailure(error: unknown): BillingFailure {
  if (error instanceof BillingApiError) return error.failure;
  return { status: 0, code: 'ERR_UNKNOWN', message: '', retryable: false };
}

function formatAmount(value: string, language: BillingLanguage) {
  return formatXaf(value, language);
}

export function BillingWorkspacePage({
  language,
  permissions,
  backTo,
  isAdmin = false,
  isCashier = false,
}: {
  language: BillingLanguage;
  permissions: string[];
  backTo: string;
  isAdmin?: boolean;
  isCashier?: boolean;
}) {
  const text = copy[language];
  const canReadBilling = isAdmin || isCashier;
  const canListInvoices = canReadBilling && hasPermission(permissions, 'BILLING_LIST_INVOICES');
  const canGetInvoice = canReadBilling && hasPermission(permissions, 'BILLING_GET_INVOICE');
  const canViewTariffs = canReadBilling && hasPermission(permissions, 'BILLING_VIEW_TARIFFS');
  const canCreateTariff = isAdmin && hasPermission(permissions, 'BILLING_CREATE_TARIFF');
  const canUpdateTariff = isAdmin && hasPermission(permissions, 'BILLING_UPDATE_TARIFF');
  const canAccessTariffs = canViewTariffs || canCreateTariff || canUpdateTariff;
  const canAddItem = canReadBilling && hasPermission(permissions, 'BILLING_ADD_INVOICE_ITEM');
  const canRecordPayment = isCashier && hasPermission(permissions, 'BILLING_RECORD_PAYMENT');
  const canAccess = canReadBilling && BILLING_ENTRY_PERMISSIONS.some((permission) => permissions.includes(permission));

  const [activeTab, setActiveTab] = useState<'invoices' | 'tariffs'>(() => canListInvoices ? 'invoices' : 'tariffs');
  const [filterDraft, setFilterDraft] = useState<InvoiceFilters>({ status: '' });
  const [filters, setFilters] = useState<InvoiceFilters>({ status: '' });
  const [invoiceRows, setInvoiceRows] = useState<InvoiceSummary[]>([]);
  const [invoicePage, setInvoicePage] = useState<BillingPageMeta>({ limit: PAGE_SIZE, offset: 0, total: '0' });
  const [invoiceOffset, setInvoiceOffset] = useState(0);
  const [invoiceReload, setInvoiceReload] = useState(0);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [invoiceDetail, setInvoiceDetail] = useState<InvoiceDetail | null>(null);
  const [detailReload, setDetailReload] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [tariffs, setTariffs] = useState<ServiceTariff[]>([]);
  const [tariffPage, setTariffPage] = useState<BillingPageMeta>({ limit: 100, offset: 0, total: '0' });
  const [tariffOffset, setTariffOffset] = useState(0);
  const [tariffActive, setTariffActive] = useState(true);
  const [tariffReload, setTariffReload] = useState(0);
  const [tariffLoading, setTariffLoading] = useState(false);
  const [tariffError, setTariffError] = useState('');
  const [tariffForm, setTariffForm] = useState(emptyTariffForm);
  const [editingCode, setEditingCode] = useState('');
  const [editingBaseline, setEditingBaseline] = useState<ServiceTariff | null>(null);
  const [tariffFormError, setTariffFormError] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [itemQuantity, setItemQuantity] = useState('1');
  const [itemError, setItemError] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [externalRef, setExternalRef] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [mutationLoading, setMutationLoading] = useState(false);
  const [mutationRetryable, setMutationRetryable] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [notice, setNotice] = useState('');
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [receiptCleanupWarning, setReceiptCleanupWarning] = useState('');
  const detailRequestSequence = useRef(0);
  const confirmationDialogRef = useRef<HTMLElement | null>(null);
  const confirmationControls = useRef({
    cancel: () => {},
    mutationLoading: false,
    mutationRetryable: false,
  });
  confirmationControls.current = {
    ...confirmationControls.current,
    mutationLoading,
    mutationRetryable,
  };

  useEffect(() => {
    setItemCode('');
    setItemQuantity('1');
    setItemError('');
    setPaymentAmount('');
    setPaymentMethod('');
    setExternalRef('');
    setPaymentError('');
    setDetailError('');
    setNotice('');
    setReceipt(null);
  }, [selectedInvoiceId]);

  useEffect(() => {
    if (activeTab !== 'invoices' || !canListInvoices) return undefined;
    const controller = new AbortController();
    setInvoiceLoading(true);
    setInvoiceError('');
    listInvoices({
      status: filters.status || undefined,
      limit: PAGE_SIZE,
      offset: invoiceOffset,
    }, language, controller.signal)
      .then((result) => {
        setInvoiceRows(result.data);
        setInvoicePage(result.meta.page ?? { limit: PAGE_SIZE, offset: invoiceOffset, total: '0' });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setInvoiceError(errorMessage(error, text));
      })
      .finally(() => {
        if (!controller.signal.aborted) setInvoiceLoading(false);
      });
    return () => controller.abort();
  }, [activeTab, canListInvoices, filters, invoiceOffset, invoiceReload, language]);

  useEffect(() => {
    if (activeTab !== 'tariffs' || !canViewTariffs) return undefined;
    const controller = new AbortController();
    setTariffLoading(true);
    setTariffError('');
    listTariffs({ isActive: tariffActive, limit: 100, offset: tariffOffset }, language, controller.signal)
      .then((result) => {
        setTariffs(result.data);
        setTariffPage(result.meta.page ?? { limit: 100, offset: tariffOffset, total: '0' });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setTariffError(errorMessage(error, text));
      })
      .finally(() => {
        if (!controller.signal.aborted) setTariffLoading(false);
      });
    return () => controller.abort();
  }, [activeTab, canViewTariffs, language, tariffActive, tariffOffset, tariffReload]);

  useEffect(() => {
    if (!selectedInvoiceId || !canGetInvoice) {
      setInvoiceDetail(null);
      return undefined;
    }
    const controller = new AbortController();
    const requestSequence = ++detailRequestSequence.current;
    setDetailLoading(true);
    setDetailError('');
    getInvoice(selectedInvoiceId, language, controller.signal)
      .then((result) => {
        if (requestSequence === detailRequestSequence.current) setInvoiceDetail(result.data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && requestSequence === detailRequestSequence.current) {
          setDetailError(errorMessage(error, text));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && requestSequence === detailRequestSequence.current) setDetailLoading(false);
      });
    return () => {
      controller.abort();
      if (requestSequence === detailRequestSequence.current) detailRequestSequence.current += 1;
    };
  }, [canGetInvoice, detailReload, language, selectedInvoiceId]);

  const invoicePageNumber = Math.floor(invoiceOffset / PAGE_SIZE) + 1;
  const invoiceTotalPages = pageCount(invoicePage.total, PAGE_SIZE);
  const tariffPageNumber = Math.floor(tariffOffset / 100) + 1;
  const tariffTotalPages = pageCount(tariffPage.total, 100);

  const permissionNotice = useMemo(() => !canAccess ? text.accessDenied : '', [canAccess, text.accessDenied]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSelectedInvoiceId('');
    setFilters({ status: filterDraft.status });
    setInvoiceOffset(0);
  }

  function openInvoice(invoiceId: string) {
    setInvoiceDetail(null);
    setSelectedInvoiceId(invoiceId);
    setReceipt(null);
    setNotice('');
  }

  function retryInvoiceDetails() {
    setDetailReload((value) => value + 1);
  }

  function changeInvoicePage(offset: number) {
    setInvoiceOffset(Math.max(0, offset));
  }

  function changeTariffPage(offset: number) {
    setTariffOffset(Math.max(0, offset));
  }

  function validateItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serviceCode = itemCode.trim();
    const quantity = Number(itemQuantity);
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(serviceCode)) {
      setItemError(text.codeInvalid);
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) {
      setItemError(text.quantityInvalid);
      return;
    }
    if (!invoiceDetail || invoiceDetail.status !== 'UNPAID' || invoiceDetail.amountPaidXaf !== '0') {
      setItemError(text.noPermission);
      return;
    }
    setItemError('');
    setMutationError('');
    setMutationRetryable(false);
    setConfirmAction({ kind: 'item', invoiceId: invoiceDetail.invoiceId, body: { serviceCode, quantity } });
  }

  function validatePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invoiceDetail || !canRecordPayment) {
      setPaymentError(text.noPermission);
      return;
    }
    const amountXaf = paymentAmount.trim();
    const reference = externalRef.trim();
    if (!isXafAmount(amountXaf, false)) {
      setPaymentError(text.amountInvalid);
      return;
    }
    if (BigInt(amountXaf) > BigInt(invoiceDetail.balanceDueXaf)) {
      setPaymentError(text.amountExceedsBalance);
      return;
    }
    if (!paymentMethod) {
      setPaymentError(text.methodInvalid);
      return;
    }
    const requiresReference = paymentMethod === 'MTN_MOMO' || paymentMethod === 'ORANGE_MONEY';
    if (requiresReference && !reference) {
      setPaymentError(text.externalRefRequired);
      return;
    }
    if (reference.length > 100) {
      setPaymentError(text.externalRefTooLong);
      return;
    }
    setPaymentError('');
    setMutationError('');
    setMutationRetryable(false);
    setConfirmAction({
      kind: 'payment',
      invoiceId: invoiceDetail.invoiceId,
      body: {
        amountXaf,
        paymentMethod,
        ...(requiresReference ? { externalRef: reference } : {}),
      },
    });
  }

  function validateCreateTariff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const serviceCode = tariffForm.serviceCode.trim();
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(serviceCode)) {
      setTariffFormError(text.codeInvalid);
      return;
    }
    if (!tariffForm.category) {
      setTariffFormError(text.categoryRequired);
      return;
    }
    if (!tariffForm.nameEn.trim() || !tariffForm.nameFr.trim()) {
      setTariffFormError(text.tariffNamesRequired);
      return;
    }
    if (!isXafAmount(tariffForm.unitPriceXaf)) {
      setTariffFormError(text.priceInvalid);
      return;
    }
    setTariffFormError('');
    setMutationError('');
    setMutationRetryable(false);
    setConfirmAction({
      kind: 'create-tariff',
      body: {
        serviceCode,
        category: tariffForm.category,
        nameEn: tariffForm.nameEn.trim(),
        nameFr: tariffForm.nameFr.trim(),
        unitPriceXaf: tariffForm.unitPriceXaf,
      },
    });
  }

  function beginEdit(tariff: ServiceTariff) {
    setEditingCode(tariff.serviceCode);
    setEditingBaseline({ ...tariff });
    setTariffForm({
      serviceCode: tariff.serviceCode,
      category: tariff.category,
      nameEn: tariff.nameEn,
      nameFr: tariff.nameFr,
      unitPriceXaf: tariff.unitPriceXaf,
      reason: '',
      isActive: tariff.isActive,
    });
    setTariffFormError('');
    setMutationError('');
  }

  function validateUpdateTariff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = tariffForm.reason.trim();
    if (!reason) {
      setTariffFormError(text.reasonRequired);
      return;
    }
    if (reason.length > 250) {
      setTariffFormError(text.reasonTooLong);
      return;
    }
    if (!tariffForm.nameEn.trim() || !tariffForm.nameFr.trim()) {
      setTariffFormError(text.tariffNamesRequired);
      return;
    }
    if (!isXafAmount(tariffForm.unitPriceXaf)) {
      setTariffFormError(text.priceInvalid);
      return;
    }
    const original = editingBaseline;
    if (!original || original.serviceCode !== editingCode) {
      setTariffFormError(text.invalidResponse);
      return;
    }
    const body = {
      ...(tariffForm.nameEn.trim() === original.nameEn ? {} : { nameEn: tariffForm.nameEn.trim() }),
      ...(tariffForm.nameFr.trim() === original.nameFr ? {} : { nameFr: tariffForm.nameFr.trim() }),
      ...(tariffForm.unitPriceXaf === original.unitPriceXaf ? {} : { unitPriceXaf: tariffForm.unitPriceXaf }),
      ...(tariffForm.isActive === original.isActive ? {} : { isActive: tariffForm.isActive }),
      reason,
    };
    if (Object.keys(body).length === 1) {
      setTariffFormError(text.noTariffChanges);
      return;
    }
    setTariffFormError('');
    setMutationError('');
    setMutationRetryable(false);
    setConfirmAction({ kind: 'update-tariff', serviceCode: editingCode, body });
  }

  async function submitConfirmedAction() {
    if (!confirmAction || mutationLoading) return;
    const invoiceMutation = confirmAction.kind === 'item' || confirmAction.kind === 'payment';
    if (invoiceMutation) {
      detailRequestSequence.current += 1;
      setDetailLoading(false);
      setDetailError('');
    }
    setMutationLoading(true);
    setMutationRetryable(false);
    setMutationError('');
    setNotice('');
    setReceiptCleanupWarning('');
    try {
      if (confirmAction.kind === 'item') {
        const result = await appendInvoiceItem(confirmAction.invoiceId, confirmAction.body, language);
        setInvoiceDetail(result.data);
        setInvoiceReload((value) => value + 1);
        setConfirmAction(null);
        setItemCode('');
        setItemQuantity('1');
        setNotice(text.successItem);
        if (result.cleanupWarning) setReceiptCleanupWarning(result.cleanupWarning);
      } else if (confirmAction.kind === 'payment') {
        const result = await recordInvoicePayment(confirmAction.invoiceId, confirmAction.body, language);
        setInvoiceDetail(result.data.invoice);
        setInvoiceReload((value) => value + 1);
        setConfirmAction(null);
        setPaymentAmount('');
        setPaymentMethod('');
        setExternalRef('');
        setReceipt(result.data);
        setNotice(result.data.idempotentReplay ? text.idempotentReplay : text.successPayment);
        if (result.cleanupWarning) setReceiptCleanupWarning(result.cleanupWarning);
      } else if (confirmAction.kind === 'create-tariff') {
        const result = await createTariff(confirmAction.body, language);
        setTariffReload((value) => value + 1);
        setConfirmAction(null);
        setTariffForm(emptyTariffForm());
        setNotice(text.successTariffCreate);
        if (result.cleanupWarning) setReceiptCleanupWarning(result.cleanupWarning);
      } else {
        const result = await updateTariff(confirmAction.serviceCode, confirmAction.body, language);
        setTariffReload((value) => value + 1);
        setConfirmAction(null);
        setEditingCode('');
        setEditingBaseline(null);
        setTariffForm(emptyTariffForm());
        setNotice(text.successTariffUpdate);
        if (result.cleanupWarning) setReceiptCleanupWarning(result.cleanupWarning);
      }
    } catch (error) {
      const failure = errorFailure(error);
      setMutationError(errorMessage(error, text));
      setMutationRetryable(failure.retryable);
      if (!failure.retryable) setConfirmAction(null);
    } finally {
      setMutationLoading(false);
    }
  }

  function cancelConfirmation() {
    if (mutationLoading) return;
    setConfirmAction(null);
    setMutationError('');
    setMutationRetryable(false);
  }

  confirmationControls.current.cancel = cancelConfirmation;

  useEffect(() => {
    if (!confirmAction) return undefined;
    const dialog = confirmationDialogRef.current;
    if (!dialog) return undefined;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const backgroundElements = Array.from(document.body.children)
      .filter((element) => !element.contains(dialog))
      .map((element) => ({ element, wasInert: element.hasAttribute('inert') }));
    backgroundElements.forEach(({ element }) => element.setAttribute('inert', ''));

    const focusableElements = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ));
    focusableElements()[0]?.focus();

    function keepFocusInDialog(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        const controls = confirmationControls.current;
        if (!controls.mutationLoading && !controls.mutationRetryable) controls.cancel();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', keepFocusInDialog);
    return () => {
      document.removeEventListener('keydown', keepFocusInDialog);
      backgroundElements.forEach(({ element, wasInert }) => {
        if (!wasInert) element.removeAttribute('inert');
      });
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [confirmAction]);

  const confirmMessage = confirmAction?.kind === 'item'
    ? text.confirmItem(confirmAction.body.serviceCode, confirmAction.body.quantity)
    : confirmAction?.kind === 'payment'
      ? text.confirmPayment(formatAmount(confirmAction.body.amountXaf, language))
      : confirmAction?.kind === 'create-tariff'
        ? text.confirmTariffCreate(confirmAction.body.serviceCode)
        : confirmAction
          ? text.confirmTariffUpdate(confirmAction.serviceCode)
          : '';

  if (!canAccess) {
    return (
      <section className="portal-workspace billing-workspace">
        <Link to={backTo} className="portal-back-link">← {text.back}</Link>
        <p className="identity-alert identity-alert-error" role="alert">{permissionNotice}</p>
      </section>
    );
  }

  return (
    <section className="portal-workspace billing-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="billing-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.title}</h1>
          <p>{text.intro}</p>
        </div>
        <span className="billing-access-badge">{language === 'fr' ? 'Accès selon les autorisations' : 'Permission-scoped access'}</span>
      </header>

      {notice && <p className="identity-alert identity-alert-success" role="status">{notice}</p>}
      {mutationError && !confirmAction && <p className="identity-alert identity-alert-error" role="alert">{mutationError}</p>}
      {receiptCleanupWarning && <p className="identity-alert identity-alert-error" role="alert">{language === 'fr' ? text.cleanupWarning : receiptCleanupWarning}</p>}

      <nav className="billing-tabs" aria-label={language === 'fr' ? 'Sections de facturation' : 'Billing sections'}>
        {canListInvoices && (
          <button type="button" className={activeTab === 'invoices' ? 'active' : ''} onClick={() => setActiveTab('invoices')}>
            {text.invoices}
          </button>
        )}
        {canAccessTariffs && (
          <button type="button" className={activeTab === 'tariffs' ? 'active' : ''} onClick={() => setActiveTab('tariffs')}>
            {text.tariffs}
          </button>
        )}
      </nav>

      {activeTab === 'invoices' && canListInvoices && (
        <div className="billing-panel">
          {!selectedInvoiceId ? (
            <>
              <div className="billing-panel-heading">
                <div>
                  <h2>{text.invoiceList}</h2>
                  <p>{text.invoiceHint}</p>
                </div>
                <button type="button" className="button button-secondary" onClick={() => setInvoiceReload((value) => value + 1)} disabled={invoiceLoading}>
                  {text.refresh}
                </button>
              </div>
              <form className="billing-filter-form" onSubmit={applyFilters}>
                <label>
                  <span>{text.invoiceStatus}</span>
                  <select
                    value={filterDraft.status}
                    onChange={(event) => setFilterDraft((value) => ({ ...value, status: event.target.value as InvoiceStatus | '' }))}
                  >
                    <option value="">{text.allStatuses}</option>
                    <option value="UNPAID">{statusLabel('UNPAID', language)}</option>
                    <option value="PARTIALLY_PAID">{statusLabel('PARTIALLY_PAID', language)}</option>
                    <option value="PAID">{statusLabel('PAID', language)}</option>
                    <option value="VOIDED">{statusLabel('VOIDED', language)}</option>
                  </select>
                </label>
                <button className="button button-primary" type="submit">{text.search}</button>
              </form>
              {invoiceError && (
                <div className="identity-alert identity-alert-error" role="alert">
                  <span>{invoiceError}</span>
                  <button type="button" className="billing-inline-button" onClick={() => setInvoiceReload((value) => value + 1)}>{text.retry}</button>
                </div>
              )}
              {invoiceLoading ? <p className="billing-loading" role="status">{text.searching}</p> : invoiceRows.length === 0 ? (
                <p className="billing-empty">{text.noInvoices}</p>
              ) : (
                <div className="billing-table-wrap">
                  <table className="billing-table">
                    <thead>
                      <tr>
                        <th scope="col">{text.invoiceNumber}</th>
                        <th scope="col">{text.patient}</th>
                        <th scope="col">{text.status}</th>
                        <th scope="col">{text.total}</th>
                        <th scope="col">{text.paid}</th>
                        <th scope="col">{text.balance}</th>
                        <th scope="col">{text.created}</th>
                        <th scope="col">{text.actions}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoiceRows.map((invoice) => (
                        <tr key={invoice.invoiceId}>
                          <td data-label={text.invoiceNumber}><strong>{invoice.invoiceNumber}</strong></td>
                          <td data-label={text.patient}><span className="billing-id">{invoice.patientId}</span></td>
                          <td data-label={text.status}><span className={`billing-status billing-status-${invoice.status.toLowerCase()}`}>{statusLabel(invoice.status, language)}</span></td>
                          <td data-label={text.total}>{formatAmount(invoice.netTotalXaf, language)} {text.xaf}</td>
                          <td data-label={text.paid}>{formatAmount(invoice.amountPaidXaf, language)} {text.xaf}</td>
                          <td data-label={text.balance}><strong>{formatAmount(invoice.balanceDueXaf, language)} {text.xaf}</strong></td>
                          <td data-label={text.created}>{dateLabel(invoice.createdAt, language)}</td>
                          <td data-label={text.actions}>
                            {canGetInvoice ? (
                              <button type="button" className="billing-link-button" onClick={() => openInvoice(invoice.invoiceId)}>{text.view}</button>
                            ) : <span className="billing-muted">{text.noPermission}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="billing-pagination">
                <span>{text.page} {invoicePageNumber} {text.of} {invoiceTotalPages}</span>
                <div>
                  <button type="button" className="button button-secondary" onClick={() => changeInvoicePage(invoiceOffset - PAGE_SIZE)} disabled={invoiceOffset === 0 || invoiceLoading}>{text.previous}</button>
                  <button type="button" className="button button-secondary" onClick={() => changeInvoicePage(invoiceOffset + PAGE_SIZE)} disabled={!hasNextPage(invoiceOffset, invoicePage.total, PAGE_SIZE) || invoiceLoading}>{text.next}</button>
                </div>
              </div>
            </>
          ) : (
            <section className="billing-detail">
              <div className="billing-panel-heading">
                <div>
                  <h2>{text.invoiceDetail}</h2>
                  {invoiceDetail && <p>{invoiceDetail.invoiceNumber} · <span className="billing-id">{invoiceDetail.patientId}</span></p>}
                </div>
                <div className="billing-toolbar">
                  <button type="button" className="button button-secondary" onClick={retryInvoiceDetails} disabled={detailLoading}>{text.refresh}</button>
                  <button type="button" className="button button-secondary" onClick={() => setSelectedInvoiceId('')}>{text.closeDetails}</button>
                </div>
              </div>
              {detailLoading && <p className="billing-loading" role="status">{text.loadingDetail}</p>}
              {detailError && (
                <div className="identity-alert identity-alert-error" role="alert">
                  <span>{detailError}</span>
                  <button type="button" className="billing-inline-button" onClick={retryInvoiceDetails}>{text.retry}</button>
                </div>
              )}
              {invoiceDetail && (
                <>
                  <dl className="billing-summary-grid">
                    <div><dt>{text.status}</dt><dd><span className={`billing-status billing-status-${invoiceDetail.status.toLowerCase()}`}>{statusLabel(invoiceDetail.status, language)}</span></dd></div>
                    <div><dt>{text.subtotal}</dt><dd>{formatAmount(invoiceDetail.subtotalXaf, language)} {text.xaf}</dd></div>
                    <div><dt>{text.discount}</dt><dd>{formatAmount(invoiceDetail.discountXaf, language)} {text.xaf}</dd></div>
                    <div><dt>{text.total}</dt><dd>{formatAmount(invoiceDetail.netTotalXaf, language)} {text.xaf}</dd></div>
                    <div><dt>{text.paid}</dt><dd>{formatAmount(invoiceDetail.amountPaidXaf, language)} {text.xaf}</dd></div>
                    <div><dt>{text.balance}</dt><dd><strong>{formatAmount(invoiceDetail.balanceDueXaf, language)} {text.xaf}</strong></dd></div>
                  </dl>

                  <h3>{text.lineItems}</h3>
                  {invoiceDetail.lineItems.length === 0 ? <p className="billing-empty">{text.noItems}</p> : (
                    <div className="billing-table-wrap">
                      <table className="billing-table">
                        <thead><tr><th scope="col">{text.description}</th><th scope="col">{text.category}</th><th scope="col">{text.quantity}</th><th scope="col">{text.unitPrice}</th><th scope="col">{text.lineTotal}</th></tr></thead>
                        <tbody>{invoiceDetail.lineItems.map((item) => (
                          <tr key={item.lineItemId}>
                            <td data-label={text.description}>{item.description}</td>
                            <td data-label={text.category}>{categoryLabel(item.category, text)}</td>
                            <td data-label={text.quantity}>{item.quantity}</td>
                            <td data-label={text.unitPrice}>{formatAmount(item.unitPriceXaf, language)} {text.xaf}</td>
                            <td data-label={text.lineTotal}>{formatAmount(item.lineTotalXaf, language)} {text.xaf}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  )}

                  <h3>{text.paymentHistory}</h3>
                  {invoiceDetail.payments.length === 0 ? <p className="billing-empty">{text.noPayments}</p> : (
                    <div className="billing-table-wrap">
                      <table className="billing-table">
                        <thead><tr><th scope="col">{text.receipt}</th><th scope="col">{text.amount}</th><th scope="col">{text.paymentMethod}</th><th scope="col">{text.externalReference}</th><th scope="col">{text.collectedBy}</th><th scope="col">{text.paidAt}</th></tr></thead>
                        <tbody>{invoiceDetail.payments.map((payment) => (
                          <tr key={payment.paymentId}>
                            <td data-label={text.receipt}><strong>{payment.receiptNumber}</strong></td>
                            <td data-label={text.amount}>{formatAmount(payment.amountXaf, language)} {text.xaf}</td>
                            <td data-label={text.paymentMethod}>{paymentLabel(payment.paymentMethod, text)}</td>
                            <td data-label={text.externalReference}>{payment.externalRef || '—'}</td>
                            <td data-label={text.collectedBy}><span className="billing-id">{payment.collectedBy}</span></td>
                            <td data-label={text.paidAt}>{dateLabel(payment.paidAt, language)}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  )}

                  {canAddItem && invoiceDetail.status === 'UNPAID' && invoiceDetail.amountPaidXaf === '0' && (
                    <form className="billing-mutation-card" onSubmit={validateItem}>
                      <h3>{text.addItem}</h3>
                      <p>{text.serviceCodeHint}</p>
                      <div className="billing-form-grid billing-form-grid-2">
                        <label>
                          <span>{text.serviceCode}</span>
                          <input value={itemCode} onChange={(event) => setItemCode(event.target.value)} maxLength={80} required />
                        </label>
                        <label>
                          <span>{text.quantity}</span>
                          <input type="number" min="1" max="2147483647" step="1" value={itemQuantity} onChange={(event) => setItemQuantity(event.target.value)} required />
                        </label>
                      </div>
                      {itemError && <p className="patient-field-error" role="alert">{itemError}</p>}
                      <button className="button button-primary" type="submit">{text.addItemReview}</button>
                    </form>
                  )}

                  {canRecordPayment && ['UNPAID', 'PARTIALLY_PAID'].includes(invoiceDetail.status) && BigInt(invoiceDetail.balanceDueXaf) > 0n && (
                    <form className="billing-mutation-card" onSubmit={validatePayment}>
                      <h3>{text.payment}</h3>
                      <div className="billing-form-grid billing-form-grid-3">
                        <label>
                          <span>{text.amount}</span>
                          <input
                            inputMode="numeric"
                            value={paymentAmount}
                            onChange={(event) => setPaymentAmount(event.target.value)}
                            maxLength={19}
                            autoComplete="off"
                            required
                          />
                        </label>
                        <label>
                          <span>{text.paymentMethod}</span>
                          <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod | '')} required>
                            <option value="">—</option>
                            <option value="CASH_XAF">{text.cash}</option>
                            <option value="MTN_MOMO">{text.mtn}</option>
                            <option value="ORANGE_MONEY">{text.orange}</option>
                          </select>
                        </label>
                        {paymentMethod !== 'CASH_XAF' && (
                          <label>
                            <span>{text.externalReference}</span>
                            <input value={externalRef} onChange={(event) => setExternalRef(event.target.value)} maxLength={100} autoComplete="off" />
                          </label>
                        )}
                      </div>
                      {paymentMethod !== 'CASH_XAF' && <p className="form-hint">{text.externalRefHint}</p>}
                      {paymentError && <p className="patient-field-error" role="alert">{paymentError}</p>}
                      <button className="button button-primary" type="submit">{text.reviewPayment}</button>
                    </form>
                  )}

                  {receipt && receipt.invoice.invoiceId === invoiceDetail.invoiceId && (
                    <article className="billing-receipt billing-receipt-print">
                      <div>
                        <p className="eyebrow">{text.receipt}</p>
                        <h3>{receipt.payment.receiptNumber}</h3>
                      </div>
                      <dl>
                        <div><dt>{text.invoiceNumber}</dt><dd>{receipt.invoice.invoiceNumber}</dd></div>
                        <div><dt>{text.patient}</dt><dd className="billing-id">{receipt.invoice.patientId}</dd></div>
                        <div><dt>{text.amount}</dt><dd>{formatAmount(receipt.payment.amountXaf, language)} {text.xaf}</dd></div>
                        <div><dt>{text.paymentMethod}</dt><dd>{paymentLabel(receipt.payment.paymentMethod, text)}</dd></div>
                        <div><dt>{text.paidAt}</dt><dd>{dateLabel(receipt.payment.paidAt, language)}</dd></div>
                        {receipt.payment.externalRef && <div><dt>{text.externalReference}</dt><dd>{receipt.payment.externalRef}</dd></div>}
                      </dl>
                      <button type="button" className="button button-secondary billing-screen-only" onClick={printReceipt}>{text.printReceipt}</button>
                    </article>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === 'tariffs' && canAccessTariffs && (
        <div className="billing-panel">
          <div className="billing-panel-heading">
            <div><h2>{text.tariffList}</h2><p>{language === 'fr' ? 'Les tarifs sont définis par le service et enregistrés en XAF.' : 'Tariffs are service-owned and recorded in XAF.'}</p></div>
            {canViewTariffs && (
            <div className="billing-toolbar">
              <label>
                <span className="sr-only">{text.status}</span>
                <select value={tariffActive ? 'active' : 'inactive'} onChange={(event) => { setTariffActive(event.target.value === 'active'); setTariffOffset(0); }}>
                  <option value="active">{text.activeTariffs}</option>
                  {isAdmin && <option value="inactive">{text.inactiveTariffs}</option>}
                </select>
              </label>
              <button type="button" className="button button-secondary" onClick={() => setTariffReload((value) => value + 1)} disabled={tariffLoading}>{text.refresh}</button>
            </div>
            )}
          </div>
          {tariffError && canViewTariffs && (
            <div className="identity-alert identity-alert-error" role="alert">
              <span>{tariffError}</span>
              <button type="button" className="billing-inline-button" onClick={() => setTariffReload((value) => value + 1)}>{text.retry}</button>
            </div>
          )}
          {canCreateTariff && !editingCode && (
            <form className="billing-mutation-card billing-tariff-form" onSubmit={validateCreateTariff}>
              <h3>{text.createTariff}</h3>
              <div className="billing-form-grid billing-form-grid-3">
                <label><span>{text.serviceCode}</span><input value={tariffForm.serviceCode} onChange={(event) => setTariffForm((form) => ({ ...form, serviceCode: event.target.value }))} maxLength={80} required /></label>
                <label>
                  <span>{text.category}</span>
                  <select value={tariffForm.category} onChange={(event) => setTariffForm((form) => ({ ...form, category: event.target.value as TariffCategory | '' }))} required>
                    <option value="">—</option>
                    <option value="CONSULTATION">{text.consultation}</option>
                    <option value="LABORATORY">{text.laboratory}</option>
                    <option value="PROCEDURE">{text.procedure}</option>
                    <option value="CONSUMABLE">{text.consumable}</option>
                  </select>
                </label>
                <label><span>{text.unitPrice} ({text.xaf})</span><input inputMode="numeric" maxLength={19} value={tariffForm.unitPriceXaf} onChange={(event) => setTariffForm((form) => ({ ...form, unitPriceXaf: event.target.value }))} required /></label>
                <label><span>{text.serviceNameEn}</span><input value={tariffForm.nameEn} onChange={(event) => setTariffForm((form) => ({ ...form, nameEn: event.target.value }))} maxLength={250} required /></label>
                <label><span>{text.serviceNameFr}</span><input value={tariffForm.nameFr} onChange={(event) => setTariffForm((form) => ({ ...form, nameFr: event.target.value }))} maxLength={250} required /></label>
              </div>
              {tariffFormError && <p className="patient-field-error" role="alert">{tariffFormError}</p>}
              <button className="button button-primary" type="submit">{text.createTariff}</button>
            </form>
          )}
          {editingCode && canUpdateTariff && (
            <form className="billing-mutation-card billing-tariff-form" onSubmit={validateUpdateTariff}>
              <h3>{text.tariffUpdate}: {editingCode}</h3>
              <div className="billing-form-grid billing-form-grid-3">
                <label><span>{text.serviceNameEn}</span><input value={tariffForm.nameEn} onChange={(event) => setTariffForm((form) => ({ ...form, nameEn: event.target.value }))} maxLength={250} required /></label>
                <label><span>{text.serviceNameFr}</span><input value={tariffForm.nameFr} onChange={(event) => setTariffForm((form) => ({ ...form, nameFr: event.target.value }))} maxLength={250} required /></label>
                <label><span>{text.unitPrice} ({text.xaf})</span><input inputMode="numeric" maxLength={19} value={tariffForm.unitPriceXaf} onChange={(event) => setTariffForm((form) => ({ ...form, unitPriceXaf: event.target.value }))} required /></label>
                <label className="billing-checkbox"><input type="checkbox" checked={tariffForm.isActive} onChange={(event) => setTariffForm((form) => ({ ...form, isActive: event.target.checked }))} /><span>{text.setActive}</span></label>
                <label className="billing-full-field"><span>{text.reason}</span><textarea value={tariffForm.reason} onChange={(event) => setTariffForm((form) => ({ ...form, reason: event.target.value }))} maxLength={250} required /></label>
              </div>
              {tariffFormError && <p className="patient-field-error" role="alert">{tariffFormError}</p>}
              <div className="billing-form-actions">
                <button className="button button-primary" type="submit">{text.saveUpdate}</button>
                <button className="button button-secondary" type="button" onClick={() => {
                  setEditingCode('');
                  setEditingBaseline(null);
                  setTariffForm(emptyTariffForm());
                  setTariffFormError('');
                }}>{text.cancel}</button>
              </div>
            </form>
          )}
          {canViewTariffs && (tariffLoading ? <p className="billing-loading" role="status">{text.searching}</p> : tariffs.length === 0 ? (
            <p className="billing-empty">{text.noTariffs}</p>
          ) : (
            <div className="billing-table-wrap">
              <table className="billing-table">
                <thead><tr><th scope="col">{text.serviceCode}</th><th scope="col">{text.category}</th><th scope="col">{text.serviceNameEn}</th><th scope="col">{text.serviceNameFr}</th><th scope="col">{text.unitPrice}</th><th scope="col">{text.status}</th>{canUpdateTariff && <th scope="col">{text.actions}</th>}</tr></thead>
                <tbody>{tariffs.map((tariff) => (
                  <tr key={tariff.serviceCode}>
                    <td data-label={text.serviceCode}><strong>{tariff.serviceCode}</strong></td>
                    <td data-label={text.category}>{categoryLabel(tariff.category, text)}</td>
                    <td data-label={text.serviceNameEn}>{tariff.nameEn}</td>
                    <td data-label={text.serviceNameFr}>{tariff.nameFr}</td>
                    <td data-label={text.unitPrice}>{formatAmount(tariff.unitPriceXaf, language)} {text.xaf}</td>
                    <td data-label={text.status}><span className={`billing-status ${tariff.isActive ? 'billing-status-paid' : 'billing-status-voided'}`}>{tariff.isActive ? text.active : text.inactive}</span></td>
                    {canUpdateTariff && <td data-label={text.actions}><button type="button" className="billing-link-button" onClick={() => beginEdit(tariff)}>{text.edit}</button></td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ))}
          {canViewTariffs && (
            <div className="billing-pagination">
              <span>{text.page} {tariffPageNumber} {text.of} {tariffTotalPages}</span>
              <div>
                <button type="button" className="button button-secondary" onClick={() => changeTariffPage(tariffOffset - 100)} disabled={tariffOffset === 0 || tariffLoading}>{text.previous}</button>
                <button type="button" className="button button-secondary" onClick={() => changeTariffPage(tariffOffset + 100)} disabled={!hasNextPage(tariffOffset, tariffPage.total, 100) || tariffLoading}>{text.next}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {confirmAction && createPortal(
        <div className="billing-dialog-backdrop">
          <section
            ref={confirmationDialogRef}
            className="billing-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-confirm-title"
            aria-describedby="billing-confirm-message"
            tabIndex={-1}
          >
            <p className="eyebrow">{text.eyebrow}</p>
            <h2 id="billing-confirm-title">{text.confirmTitle}</h2>
            <p id="billing-confirm-message">{confirmMessage}</p>
            {mutationError && <p className="identity-alert identity-alert-error" role="alert">{mutationError}</p>}
            <div className="billing-form-actions">
              <button type="button" className="button button-primary" onClick={submitConfirmedAction} disabled={mutationLoading}>
                {mutationLoading ? text.searching : mutationRetryable ? text.retrySame : confirmAction.kind === 'payment' ? text.createPayment : text.confirm}
              </button>
              <button type="button" className="button button-secondary" onClick={cancelConfirmation} disabled={mutationLoading || mutationRetryable}>{text.cancel}</button>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </section>
  );
}

function paymentLabel(method: PaymentMethod, text: Copy) {
  if (method === 'CASH_XAF') return text.cash;
  if (method === 'MTN_MOMO') return text.mtn;
  return text.orange;
}

function printReceipt() {
  const body = document.body;
  const cleanup = () => {
    body.classList.remove('billing-print-mode');
    window.removeEventListener('afterprint', cleanup);
  };
  body.classList.add('billing-print-mode');
  window.addEventListener('afterprint', cleanup, { once: true });
  try {
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
