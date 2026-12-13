import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

/*
 * Pharmacy workspace (pharmacy-service): the prescription queue and dispensing (INT-PHA-01/02, FR-PHA-02, SM-PHA-01),
 * stock with its append-only history (INT-PHA-03, FR-PHA-03, SM-PHA-02) and the formulary (FR-PHA-06).
 * pharmacy-service enforces every rule and permission; this screen only mirrors them.
 */

type Language = 'en' | 'fr';
export type PharmacyMode = 'queue' | 'stock' | 'formulary';
/** The write a portal action names. An account holding the write code but not the matching read code gets a by-ID form. */
export type PharmacyStep = 'cancel' | 'receive' | 'adjust' | 'update';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Action codes signed into the identity token; pharmacy-service enforces the same codes (and roles) on every request. */
export const PHARMACY_PERMISSIONS = {
  viewPrescriptions: 'VIEW_PRESCRIPTIONS',
  dispense: 'DISPENSE',
  cancel: 'CANCEL_PRESCRIPTION',
  viewInventory: 'VIEW_INVENTORY',
  recordMovement: 'RECORD_STOCK_MOVEMENT',
  viewFormulary: 'VIEW_FORMULARY',
  manageFormulary: 'MANAGE_FORMULARY',
} as const;

const STATUSES = ['PENDING', 'PARTIALLY_DISPENSED', 'DISPENSED', 'CANCELLED'] as const;
export type PrescriptionStatus = (typeof STATUSES)[number];
/** SM-PHA-01: dispensing continues while PENDING or PARTIALLY_DISPENSED; only PENDING may be cancelled (OD-PHA-004). */
const DISPENSABLE = new Set<string>(['PENDING', 'PARTIALLY_DISPENSED']);
const MOVEMENT_TYPES = ['RECEIVED', 'DISPENSED', 'ADJUSTED', 'EXPIRED', 'DAMAGED'] as const;
const ADJUSTMENT_TYPES = ['ADJUSTED', 'EXPIRED', 'DAMAGED'] as const;
type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];
const PAGE_SIZE = 20;
/** pharmacy-service guard: one movement moves at most 1 000 000 units. */
const MAX_QUANTITY = 1_000_000;

interface PrescriptionItem {
  drugId: string; drugName: string; dosage?: string | null; frequency?: string | null; duration?: string | null;
  route?: string | null; notes?: string | null;
}
interface Dispense {
  dispenseId: string; drugId: string; quantityRequested: number; quantityDispensed: number;
  batchNumber?: string | null; dispensedBy: string; dispensedAt: string;
}
interface Prescription {
  prescriptionId: string; patientId: string; patientName?: string | null; encounterId: string; prescribedBy: string;
  prescribedAt: string; status: string; items: PrescriptionItem[]; receivedAt?: string;
  cancelledBy?: string; cancelledAt?: string; cancelReason?: string; dispenses?: Dispense[];
}
interface DispenseResult {
  status: string;
  items: Array<{ drugId: string; drugName: string; quantityRequested: number; quantityDispensed: number; stockAfter: number }>;
  rejected: Array<{ drugId: string; drugName: string; currentStock: number }>;
}
interface StockItem {
  drugId: string; drugName: string; brandName?: string | null; unit: string; category: string; currentStock: number;
  minimumStockLevel: number; isLowStock: boolean; isActive: boolean; isControlledSubstance: boolean;
}
interface Movement {
  movementId: string; movementType: string; quantity: number; stockAfter: number; reason?: string | null;
  batchNumber?: string | null; userId: string; movedAt: string;
}
interface Drug {
  drugId: string; drugName: string; brandName?: string | null; unit: string; category: string; dosageForms: string;
  isControlledSubstance: boolean; minimumStockLevel: number; isActive: boolean;
}
interface ApiFailure { status: number; code: string; message: string; fields: Record<string, string> }

const copy = {
  en: {
    back: 'Back to Pharmacy',
    eyebrow: 'Pharmacy',
    titles: { queue: 'Prescription queue', stock: 'Stock', formulary: 'Medicine formulary' },
    intros: {
      queue: 'Prescriptions sent by doctors, oldest first. Open one to check the patient and hand over the medicines.',
      stock: 'Current stock of each medicine. Open one to see its history, record a delivery or record a correction.',
      formulary: 'The medicines the clinic can prescribe and dispense.',
    },
    privacy: 'Prescriptions contain patient health information. Opening one is recorded in the audit log.',
    queue: 'Queue', stockList: 'Stock', formularyList: 'Formulary',
    loading: 'Loading…', open: 'Open', previous: 'Previous', nextPage: 'Next',
    page: (page: number, pages: number): string => `Page ${page} of ${pages}`,
    status: 'Status', patient: 'Patient', patientId: 'Patient ID', medicines: 'Medicines', prescribed: 'Prescribed',
    prescribedBy: 'Prescribed by', received: 'Received in pharmacy', encounter: 'Consultation',
    statusLabels: {
      PENDING: 'Waiting', PARTIALLY_DISPENSED: 'Partly dispensed', DISPENSED: 'Dispensed', CANCELLED: 'Cancelled',
    } as Record<string, string>,
    noPrescriptions: 'No prescriptions with this status.',
    medicineCount: (count: number): string => (count === 1 ? '1 medicine' : `${count} medicines`),
    identityTitle: 'Patient', dateOfBirth: 'Date of birth', sex: 'Sex', recordNumber: 'Medical record number',
    years: (age: number): string => (age === 1 ? '1 year' : `${age} years`),
    identityUnavailable: 'The patient record could not be loaded. Check the patient’s identity with their card or another record before handing anything over.',
    nameFromPrescription: 'Name on the prescription', nameNotOnPrescription: 'Name not on prescription',
    itemsTitle: 'Prescribed medicines',
    medicine: 'Medicine', directions: 'Directions', handedOver: 'Handed over', inStock: 'In stock', state: 'State',
    complete: 'Complete', openItem: 'Still to hand over', notStarted: 'Not started',
    controlled: 'Controlled', notes: 'Notes',
    dispenseTitle: 'Hand over medicines',
    dispenseHint: 'Tick each medicine you are handing over now and enter the quantity. Medicines you leave unticked stay open for later.',
    handOver: (name: string): string => `Hand over ${name}`,
    quantity: 'Quantity', batch: 'Batch number (optional)', batchColumn: 'Batch',
    stockUnknown: 'Stock not shown: your account cannot read stock levels.',
    outOfStock: 'Out of stock: this medicine will not be handed over and stays open.',
    shortStock: (stock: number): string => `Only ${stock} in stock: ${stock} will be handed over and this medicine stays open.`,
    confirmIdentity: 'I have checked the patient’s identity (name and date of birth) against the prescription.',
    confirmIdentityFallback: 'I have checked the patient’s identity with their card or another record.',
    dispense: 'Hand over', dispensing: 'Recording…',
    chooseItem: 'Tick at least one medicine to hand over.',
    quantityInvalid: `Enter a whole number from 1 to ${MAX_QUANTITY.toLocaleString('en-GB')}.`,
    identityRequired: 'Confirm that you have checked the patient’s identity.',
    dispensed: (status: string): string => (status === 'DISPENSED' ? 'Recorded. Every medicine on this prescription has now been handed over.' : 'Recorded. Some medicines are still to be handed over.'),
    dispensedLine: (name: string, given: number, asked: number): string => (given === asked ? `${name}: ${given} handed over.` : `${name}: ${given} of ${asked} handed over (not enough stock).`),
    rejectedLine: (name: string): string => `${name}: not handed over, out of stock.`,
    historyTitle: 'Hand-over history', noHistory: 'Nothing has been handed over yet.',
    when: 'When', asked: 'Asked', given: 'Given', by: 'By',
    cancelTitle: 'Cancel this prescription',
    cancelHint: 'Only a prescription that is still waiting can be cancelled. Cancellation cannot be undone.',
    cancelReason: 'Reason', cancelPrescription: 'Cancel prescription', confirmCancel: 'Confirm cancellation', keep: 'Keep the prescription',
    cancelWarning: 'The prescription will be closed and nothing more can be handed over from it.',
    reasonRequired: 'Enter a reason.', cancelled: 'The prescription was cancelled.',
    cancelledFacts: 'Cancelled', cancelReasonLabel: 'Cancellation reason',
    search: 'Search by name', category: 'Category', allCategories: 'All categories',
    lowOnly: 'Low stock only', showWithdrawn: 'Show withdrawn medicines',
    unit: 'Unit', minimum: 'Alert level', low: 'Low', withdrawn: 'Withdrawn', active: 'Active',
    noStock: 'No medicines match.',
    movementsTitle: 'Stock history', type: 'Type', allTypes: 'All types', change: 'Change', after: 'Stock after', reason: 'Reason',
    movementLabels: { RECEIVED: 'Received', DISPENSED: 'Dispensed', ADJUSTED: 'Correction', EXPIRED: 'Expired', DAMAGED: 'Damaged' } as Record<string, string>,
    noMovements: 'No stock movements.',
    currentStock: 'Current stock',
    receiveTitle: 'Record a delivery', receiveHint: 'Adds the delivered quantity to stock. Each delivery is recorded once: do not submit it twice.',
    receive: 'Record delivery', received_: 'Delivery recorded.',
    adjustTitle: 'Record a correction or write-off',
    adjustHint: 'Stock history is never edited. To fix a mistake, record a new correction.',
    adjustType: 'What happened', adjustLabels: { ADJUSTED: 'Count correction', EXPIRED: 'Expired, removed', DAMAGED: 'Damaged, removed' } as Record<string, string>,
    direction: 'Direction', add: 'Add to stock', remove: 'Remove from stock',
    quantityRemoved: 'Quantity removed',
    adjust: 'Record', adjusted: 'Recorded.',
    belowZero: (stock: number): string => `Only ${stock} in stock: stock cannot go below zero.`,
    inactiveNoMoves: 'This medicine is withdrawn from the formulary, so no stock movements can be recorded.',
    addDrug: 'Add a medicine', editDrug: 'Edit', drugName: 'Medicine name', brandName: 'Brand name (optional)',
    dosageForms: 'Dosage forms', minimumLevel: 'Low-stock alert level', controlledSubstance: 'Controlled substance',
    save: 'Save', saving: 'Saving…', cancel: 'Cancel', required: 'Required.', tooLong: (max: number): string => `At most ${max} characters.`,
    levelInvalid: 'Enter a whole number, 0 or more (0 means no alert).',
    nothingChanged: 'Nothing has changed.', saved: 'Saved.',
    withdraw: 'Withdraw', reactivate: 'Reactivate',
    confirmWithdraw: (name: string): string => `Withdraw ${name}? It can no longer be prescribed, dispensed or moved in stock. It is never deleted and can be reactivated.`,
    confirmReactivate: (name: string): string => `Reactivate ${name}?`,
    yes: 'Yes', no: 'No',
    noDrugs: 'No medicines match.',
    readOnly: 'You can view the formulary. Only an Admin can change it.',
    forbidden: 'Your account is not allowed to do this.', unavailable: 'The pharmacy service is unavailable. Try again shortly.',
    requestFailed: (status: number): string => `The request failed (${status}).`, invalidResponse: 'The pharmacy service sent an unexpected response.',
    noToken: 'Your session has ended. Sign in again.',
    notAllowedStep: 'This prescription can no longer be changed this way. It has been reloaded.',
    noAccess: 'Your account cannot open this part of the pharmacy.',
    byIdNote: 'Your account can make this change but cannot read these records, so enter the ID you were given. No record details are shown.',
    prescriptionIdLabel: 'Prescription ID', drugIdLabel: 'Medicine ID', invalidId: 'Enter a valid ID (UUID).',
    notCancellable: 'This prescription was not cancelled: only a prescription that is still waiting can be cancelled.',
    updateByIdTitle: 'Update a medicine by ID',
    updateByIdHint: 'Fill in only what should change. Empty fields stay as they are.',
    unchanged: 'No change', formularyStatus: 'Formulary status', yesValue: 'Yes', noValue: 'No',
    confirmWithdrawById: 'Withdraw this medicine? It can no longer be prescribed, dispensed or moved in stock. It is never deleted and can be reactivated.',
    confirmReactivateById: 'Reactivate this medicine?',
    confirmChange: 'Confirm', keepAsIs: 'Go back',
  },
  fr: {
    back: 'Retour à la pharmacie',
    eyebrow: 'Pharmacie',
    titles: { queue: 'File des ordonnances', stock: 'Stock', formulary: 'Formulaire des médicaments' },
    intros: {
      queue: 'Ordonnances envoyées par les médecins, de la plus ancienne à la plus récente. Ouvrez-en une pour vérifier le patient et remettre les médicaments.',
      stock: 'Stock actuel de chaque médicament. Ouvrez-en un pour voir son historique, enregistrer une livraison ou une correction.',
      formulary: 'Les médicaments que la clinique peut prescrire et délivrer.',
    },
    privacy: 'Les ordonnances contiennent des informations de santé. L’ouverture d’une ordonnance est enregistrée dans le journal d’audit.',
    queue: 'File', stockList: 'Stock', formularyList: 'Formulaire',
    loading: 'Chargement…', open: 'Ouvrir', previous: 'Précédent', nextPage: 'Suivant',
    page: (page: number, pages: number): string => `Page ${page} sur ${pages}`,
    status: 'Statut', patient: 'Patient', patientId: 'ID du patient', medicines: 'Médicaments', prescribed: 'Prescrite le',
    prescribedBy: 'Prescrite par', received: 'Reçue en pharmacie', encounter: 'Consultation',
    statusLabels: {
      PENDING: 'En attente', PARTIALLY_DISPENSED: 'Délivrée en partie', DISPENSED: 'Délivrée', CANCELLED: 'Annulée',
    } as Record<string, string>,
    noPrescriptions: 'Aucune ordonnance avec ce statut.',
    medicineCount: (count: number): string => (count === 1 ? '1 médicament' : `${count} médicaments`),
    identityTitle: 'Patient', dateOfBirth: 'Date de naissance', sex: 'Sexe', recordNumber: 'Numéro de dossier',
    years: (age: number): string => (age === 1 ? '1 an' : `${age} ans`),
    identityUnavailable: 'Le dossier du patient n’a pas pu être chargé. Vérifiez l’identité du patient avec sa carte ou un autre dossier avant toute remise.',
    nameFromPrescription: 'Nom sur l’ordonnance', nameNotOnPrescription: 'Nom absent de l’ordonnance',
    itemsTitle: 'Médicaments prescrits',
    medicine: 'Médicament', directions: 'Posologie', handedOver: 'Remis', inStock: 'En stock', state: 'État',
    complete: 'Terminé', openItem: 'Reste à remettre', notStarted: 'Pas commencé',
    controlled: 'Contrôlé', notes: 'Notes',
    dispenseTitle: 'Remettre les médicaments',
    dispenseHint: 'Cochez chaque médicament remis maintenant et saisissez la quantité. Les médicaments non cochés restent ouverts.',
    handOver: (name: string): string => `Remettre ${name}`,
    quantity: 'Quantité', batch: 'Numéro de lot (facultatif)', batchColumn: 'Lot',
    stockUnknown: 'Stock non affiché : votre compte ne peut pas consulter les niveaux de stock.',
    outOfStock: 'Rupture de stock : ce médicament ne sera pas remis et reste ouvert.',
    shortStock: (stock: number): string => `Seulement ${stock} en stock : ${stock} seront remis et ce médicament reste ouvert.`,
    confirmIdentity: 'J’ai vérifié l’identité du patient (nom et date de naissance) par rapport à l’ordonnance.',
    confirmIdentityFallback: 'J’ai vérifié l’identité du patient avec sa carte ou un autre dossier.',
    dispense: 'Remettre', dispensing: 'Enregistrement…',
    chooseItem: 'Cochez au moins un médicament à remettre.',
    quantityInvalid: `Saisissez un nombre entier de 1 à ${MAX_QUANTITY.toLocaleString('fr-FR')}.`,
    identityRequired: 'Confirmez que vous avez vérifié l’identité du patient.',
    dispensed: (status: string): string => (status === 'DISPENSED' ? 'Enregistré. Tous les médicaments de cette ordonnance ont été remis.' : 'Enregistré. Certains médicaments restent à remettre.'),
    dispensedLine: (name: string, given: number, asked: number): string => (given === asked ? `${name} : ${given} remis.` : `${name} : ${given} sur ${asked} remis (stock insuffisant).`),
    rejectedLine: (name: string): string => `${name} : non remis, rupture de stock.`,
    historyTitle: 'Historique des remises', noHistory: 'Rien n’a encore été remis.',
    when: 'Date', asked: 'Demandé', given: 'Remis', by: 'Par',
    cancelTitle: 'Annuler cette ordonnance',
    cancelHint: 'Seule une ordonnance encore en attente peut être annulée. L’annulation est définitive.',
    cancelReason: 'Motif', cancelPrescription: 'Annuler l’ordonnance', confirmCancel: 'Confirmer l’annulation', keep: 'Garder l’ordonnance',
    cancelWarning: 'L’ordonnance sera fermée et plus rien ne pourra être remis.',
    reasonRequired: 'Saisissez un motif.', cancelled: 'L’ordonnance a été annulée.',
    cancelledFacts: 'Annulée le', cancelReasonLabel: 'Motif d’annulation',
    search: 'Rechercher par nom', category: 'Catégorie', allCategories: 'Toutes les catégories',
    lowOnly: 'Stock bas uniquement', showWithdrawn: 'Afficher les médicaments retirés',
    unit: 'Unité', minimum: 'Seuil d’alerte', low: 'Bas', withdrawn: 'Retiré', active: 'Actif',
    noStock: 'Aucun médicament ne correspond.',
    movementsTitle: 'Historique du stock', type: 'Type', allTypes: 'Tous les types', change: 'Variation', after: 'Stock après', reason: 'Motif',
    movementLabels: { RECEIVED: 'Reçu', DISPENSED: 'Délivré', ADJUSTED: 'Correction', EXPIRED: 'Périmé', DAMAGED: 'Endommagé' } as Record<string, string>,
    noMovements: 'Aucun mouvement de stock.',
    currentStock: 'Stock actuel',
    receiveTitle: 'Enregistrer une livraison', receiveHint: 'Ajoute la quantité livrée au stock. Chaque livraison s’enregistre une seule fois : ne l’envoyez pas deux fois.',
    receive: 'Enregistrer la livraison', received_: 'Livraison enregistrée.',
    adjustTitle: 'Enregistrer une correction ou une perte',
    adjustHint: 'L’historique du stock n’est jamais modifié. Pour corriger une erreur, enregistrez une nouvelle correction.',
    adjustType: 'Que s’est-il passé', adjustLabels: { ADJUSTED: 'Correction d’inventaire', EXPIRED: 'Périmé, retiré', DAMAGED: 'Endommagé, retiré' } as Record<string, string>,
    direction: 'Sens', add: 'Ajouter au stock', remove: 'Retirer du stock',
    quantityRemoved: 'Quantité retirée',
    adjust: 'Enregistrer', adjusted: 'Enregistré.',
    belowZero: (stock: number): string => `Seulement ${stock} en stock : le stock ne peut pas devenir négatif.`,
    inactiveNoMoves: 'Ce médicament est retiré du formulaire : aucun mouvement de stock ne peut être enregistré.',
    addDrug: 'Ajouter un médicament', editDrug: 'Modifier', drugName: 'Nom du médicament', brandName: 'Nom commercial (facultatif)',
    dosageForms: 'Formes galéniques', minimumLevel: 'Seuil d’alerte de stock bas', controlledSubstance: 'Substance contrôlée',
    save: 'Enregistrer', saving: 'Enregistrement…', cancel: 'Annuler', required: 'Obligatoire.', tooLong: (max: number): string => `${max} caractères au maximum.`,
    levelInvalid: 'Saisissez un nombre entier, 0 ou plus (0 = pas d’alerte).',
    nothingChanged: 'Rien n’a changé.', saved: 'Enregistré.',
    withdraw: 'Retirer', reactivate: 'Réactiver',
    confirmWithdraw: (name: string): string => `Retirer ${name} ? Il ne pourra plus être prescrit, délivré ni déplacé en stock. Il n’est jamais supprimé et peut être réactivé.`,
    confirmReactivate: (name: string): string => `Réactiver ${name} ?`,
    yes: 'Oui', no: 'Non',
    noDrugs: 'Aucun médicament ne correspond.',
    readOnly: 'Vous pouvez consulter le formulaire. Seul un administrateur peut le modifier.',
    forbidden: 'Votre compte n’est pas autorisé à faire cela.', unavailable: 'Le service de pharmacie est indisponible. Réessayez dans un instant.',
    requestFailed: (status: number): string => `La requête a échoué (${status}).`, invalidResponse: 'Le service de pharmacie a envoyé une réponse inattendue.',
    noToken: 'Votre session est terminée. Reconnectez-vous.',
    notAllowedStep: 'Cette ordonnance ne peut plus être modifiée ainsi. Elle a été rechargée.',
    noAccess: 'Votre compte ne peut pas ouvrir cette partie de la pharmacie.',
    byIdNote: 'Votre compte peut faire cette modification mais ne peut pas lire ces dossiers : saisissez l’identifiant fourni. Aucun détail n’est affiché.',
    prescriptionIdLabel: 'Identifiant de l’ordonnance', drugIdLabel: 'Identifiant du médicament', invalidId: 'Saisissez un identifiant valide (UUID).',
    notCancellable: 'L’ordonnance n’a pas été annulée : seule une ordonnance encore en attente peut l’être.',
    updateByIdTitle: 'Modifier un médicament par identifiant',
    updateByIdHint: 'Renseignez seulement ce qui doit changer. Les champs vides restent inchangés.',
    unchanged: 'Inchangé', formularyStatus: 'Statut au formulaire', yesValue: 'Oui', noValue: 'Non',
    confirmWithdrawById: 'Retirer ce médicament ? Il ne pourra plus être prescrit, délivré ni mouvementé en stock. Il n’est jamais supprimé et peut être réactivé.',
    confirmReactivateById: 'Réactiver ce médicament ?',
    confirmChange: 'Confirmer', keepAsIs: 'Revenir',
  },
};

type Copy = (typeof copy)['en'];

/* ───────────────────────── API helpers ───────────────────────── */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatDateTime(value: string | null | undefined, language: Language) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  return date.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/** Date of birth is a calendar date: format it without a time-zone shift, with the age in whole years. */
function formatBirth(value: string | undefined, text: Copy, language: Language) {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  if (!match) return value || '—';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const today = new Date();
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
  const shown = date.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return age >= 0 ? `${shown} (${text.years(age)})` : shown;
}

function readFailure(payload: unknown, status: number, text: Copy): ApiFailure {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
  const fields: Record<string, string> = {};
  if (Array.isArray(error.fields)) {
    for (const field of error.fields) {
      if (isRecord(field) && typeof field.field === 'string' && typeof field.message === 'string') fields[field.field] = field.message;
    }
  }
  const code = typeof error.code === 'string' ? error.code : '';
  const rule = isRecord(error.details) && typeof error.details.rule === 'string' ? error.details.rule : '';
  const fallback = status === 403 ? text.forbidden
    : status === 502 || status === 503 || status === 504 ? text.unavailable
      : text.requestFailed(status);
  // SM-PHA-01 refuses a hand-over and OD-PHA-004 a cancellation once the prescription has moved on: both mean the
  // record on screen is stale, so callers reload it.
  const message = rule === 'SM-PHA-01' || rule === 'OD-PHA-004' ? text.notAllowedStep
    : typeof error.message === 'string' && error.message.trim() ? error.message : fallback;
  return { status, code, message, fields };
}

class PharmacyRequestError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(failure.message);
  }
}

export async function callPharmacyApi<T>(
  path: string,
  text: Copy,
  language: Language,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) throw new PharmacyRequestError({ status: 401, code: 'ERR_UNAUTHENTICATED', message: text.noToken, fields: {} });
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': language, Authorization: `Bearer ${token}` };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET', headers, signal: options.signal,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new PharmacyRequestError({ status: 0, code: 'ERR_NETWORK', message: text.unavailable, fields: {} });
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new PharmacyRequestError(readFailure(payload, response.status, text));
  if (!isRecord(payload) || payload.status !== 'success' || !('data' in payload)) {
    throw new PharmacyRequestError({ status: response.status, code: 'ERR_INVALID_RESPONSE', message: text.invalidResponse, fields: {} });
  }
  return payload.data as T;
}

function failureOf(error: unknown, text: Copy): ApiFailure {
  if (error instanceof PharmacyRequestError) return error.failure;
  return { status: 0, code: '', message: text.invalidResponse, fields: {} };
}

function itemsOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  return isRecord(data) && Array.isArray(data.items) ? data.items : [];
}

function totalOf(data: unknown, fallback: number): number {
  if (isRecord(data) && isRecord(data.pagination) && typeof data.pagination.total === 'number') return data.pagination.total;
  return fallback;
}

function personName(item: Record<string, unknown>): string {
  if (typeof item.name === 'string' && item.name) return item.name;
  return [item.firstName, item.lastName].filter((part): part is string => typeof part === 'string' && part.length > 0).join(' ');
}

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** A whole number in [min, max], or null. */
export function wholeNumber(value: string, min: number, max = MAX_QUANTITY): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return number >= min && number <= max ? number : null;
}

/**
 * Hand-over state per prescribed medicine, as pharmacy-service computes it: complete when its latest hand-over gave
 * the full quantity asked for (OD-PHA-001), otherwise still open.
 */
export function itemProgress(dispenses: Dispense[] = []) {
  const progress = new Map<string, { given: number; complete: boolean }>();
  for (const record of dispenses) {
    const current = progress.get(record.drugId) ?? { given: 0, complete: false };
    progress.set(record.drugId, {
      given: current.given + record.quantityDispensed,
      complete: record.quantityDispensed === record.quantityRequested,
    });
  }
  return progress;
}

/* ───────────────────────── Patient identity ───────────────────────── */

interface PatientIdentity { name: string; dateOfBirth?: string; gender?: string; medicalRecordNumber?: string }

function usePatientIdentity(patientId: string, canRead: boolean, text: Copy, language: Language) {
  const [identity, setIdentity] = useState<PatientIdentity | null | 'failed'>(null);
  useEffect(() => {
    if (!canRead) { setIdentity('failed'); return undefined; }
    const controller = new AbortController();
    setIdentity(null);
    callPharmacyApi<unknown>(`/api/v1/PatientServices/${encodeURIComponent(patientId)}`, text, language, { signal: controller.signal })
      .then((data) => {
        const name = isRecord(data) ? personName(data) : '';
        if (!isRecord(data) || !name) { setIdentity('failed'); return; }
        const field = (key: string) => (typeof data[key] === 'string' && data[key] ? data[key] as string : undefined);
        setIdentity({ name, dateOfBirth: field('dateOfBirth'), gender: field('gender'), medicalRecordNumber: field('medicalRecordNumber') });
      })
      .catch(() => { if (!controller.signal.aborted) setIdentity('failed'); });
    return () => controller.abort();
  }, [patientId, canRead, text, language]);
  return identity;
}

function IdentityPanel({ text, language, prescription, identity }: {
  text: Copy; language: Language; prescription: Prescription; identity: PatientIdentity | null | 'failed';
}) {
  const known = identity && identity !== 'failed';
  return (
    <section className="patient-registration-section lab-identity" aria-label={text.identityTitle}>
      <h2>{text.identityTitle}</h2>
      {identity === null && <p className="admin-loading" role="status">{text.loading}</p>}
      {identity === 'failed' && <Alert kind="warning">{text.identityUnavailable}</Alert>}
      <dl className="maternity-facts">
        {known && (
          <>
            <div><dt>{text.patient}</dt><dd><strong>{identity.name}</strong></dd></div>
            <div><dt>{text.dateOfBirth}</dt><dd>{formatBirth(identity.dateOfBirth, text, language)}</dd></div>
            <div><dt>{text.sex}</dt><dd>{identity.gender ?? '—'}</dd></div>
            <div><dt>{text.recordNumber}</dt><dd>{identity.medicalRecordNumber ?? '—'}</dd></div>
          </>
        )}
        {!known && prescription.patientName && (
          <div><dt>{text.nameFromPrescription}</dt><dd><strong>{prescription.patientName}</strong></dd></div>
        )}
        <div className={known ? '' : 'maternity-facts-wide'}><dt>{text.patientId}</dt><dd><code>{prescription.patientId}</code></dd></div>
      </dl>
    </section>
  );
}

/* ───────────────────────── Small components ───────────────────────── */

function Alert({ kind, children }: { kind: 'error' | 'success' | 'warning'; children: ReactNode }) {
  if (kind === 'warning') {
    return (
      <div className="attention-banner attention-banner-warning maternity-banner" role="status">
        <span className="attention-symbol" aria-hidden="true">!</span>
        <div>{children}</div>
      </div>
    );
  }
  return <p className={`identity-alert identity-alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p>;
}

function FieldError({ message }: { message?: string }) {
  return message ? <small className="patient-field-error">{message}</small> : null;
}

function StatusPill({ text, status }: { text: Copy; status: string }) {
  // Waiting states are amber, not red: red is kept for cancellation, so a normal queue does not read as errors.
  const tone = status === 'DISPENSED' ? 'active' : status === 'CANCELLED' ? 'deactivated' : 'pending';
  return <span className={`status-pill status-${tone}`}>{text.statusLabels[status] ?? status}</span>;
}

function Pagination({ text, page, pages, onPage }: { text: Copy; page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav className="admin-pagination" aria-label={text.page(page, pages)}>
      <span>{text.page(page, pages)}</span>
      <button type="button" className="button button-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>{text.previous}</button>
      <button type="button" className="button button-secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>{text.nextPage}</button>
    </nav>
  );
}

function directions(item: PrescriptionItem) {
  return [item.dosage, item.frequency, item.duration, item.route].filter(Boolean).join(' · ');
}

/* ───────────────────────── Prescription queue ───────────────────────── */

/** `onOpen` is left out when the prescription-detail operation is not in the loaded contract. */
function PrescriptionQueue({ text, language, initialStatus, onOpen }: {
  text: Copy; language: Language; initialStatus: PrescriptionStatus;
  onOpen?: (prescription: Prescription) => void;
}) {
  const [status, setStatus] = useState<PrescriptionStatus>(initialStatus);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ items: Prescription[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setError('');
    const params = new URLSearchParams({ status, page: String(page), pageSize: String(PAGE_SIZE) });
    callPharmacyApi<unknown>(`/api/v1/prescriptions?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((item): item is Prescription => isRecord(item) && typeof item.prescriptionId === 'string');
        setState({ items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [status, page, text, language]);

  // The queue shows only what the prescription carries (OD-PHA-007): it does not read patient records, each of which
  // PatientService would log as a PATIENT_VIEW. The record is read when a prescription is opened, for the identity check.
  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;

  return (
    <section className="patient-registration-section" aria-label={text.titles.queue}>
      <div className="clinical-filters">
        <label>
          <span>{text.status}</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as PrescriptionStatus); setPage(1); }}>
            {STATUSES.map((value) => <option key={value} value={value}>{text.statusLabels[value]}</option>)}
          </select>
        </label>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!state && !error && <p className="admin-loading" role="status">{text.loading}</p>}
      {state && (
        <>
          <div className="admin-table-scroll">
            <table className="admin-users-table">
              <thead>
                <tr><th>{text.patient}</th><th>{text.medicines}</th><th>{text.status}</th><th>{text.prescribed}</th><th /></tr>
              </thead>
              <tbody>
                {state.items.map((prescription) => {
                  return (
                    <tr key={prescription.prescriptionId}>
                      <td>
                        {prescription.patientName ? <strong>{prescription.patientName}</strong> : (
                          <>
                            <span>{text.nameNotOnPrescription}</span>
                            <small className="clinical-cell-note"><code title={prescription.patientId}>{prescription.patientId.slice(0, 8)}</code></small>
                          </>
                        )}
                      </td>
                      <td>
                        <strong>{text.medicineCount(prescription.items?.length ?? 0)}</strong>
                        <small className="clinical-cell-note">{(prescription.items ?? []).map((item) => item.drugName).join(', ')}</small>
                      </td>
                      <td><StatusPill text={text} status={prescription.status} /></td>
                      <td>{formatDateTime(prescription.prescribedAt, language)}</td>
                      <td>
                        {onOpen && <button type="button" className="button button-secondary" onClick={() => onOpen(prescription)}>{text.open}</button>}
                      </td>
                    </tr>
                  );
                })}
                {!state.items.length && <tr><td colSpan={5} className="admin-empty">{text.noPrescriptions}</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination text={text} page={page} pages={pages} onPage={setPage} />
        </>
      )}
    </section>
  );
}

/* ───────────────────────── Prescription record ───────────────────────── */

interface PrescriptionCan { dispense: boolean; cancel: boolean; viewStock: boolean; readPatients: boolean }

/** Current stock of the prescribed medicines (VIEW_INVENTORY), so the pharmacist sees shortages before handing over. */
function useStockLevels(items: PrescriptionItem[], canView: boolean, refresh: number, text: Copy, language: Language) {
  const [stock, setStock] = useState<Record<string, number>>({});
  const key = items.map((item) => `${item.drugId}:${item.drugName}`).join('|');
  useEffect(() => {
    if (!canView || !items.length) return undefined;
    const controller = new AbortController();
    Promise.all(items.map((item) => {
      const params = new URLSearchParams({ search: item.drugName, pageSize: '100' });
      return callPharmacyApi<unknown>(`/api/v1/inventory?${params}`, text, language, { signal: controller.signal })
        .then((data) => {
          const match = itemsOf(data).find((row) => isRecord(row) && row.drugId === item.drugId);
          return isRecord(match) && typeof match.currentStock === 'number' ? [item.drugId, match.currentStock] as const : null;
        })
        .catch(() => null);
    })).then((pairs) => {
      if (controller.signal.aborted) return;
      setStock(Object.fromEntries(pairs.filter((pair): pair is readonly [string, number] => pair !== null)));
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canView, refresh, text, language]);
  return stock;
}

function PrescriptionRecord({ text, language, prescriptionId, patientId, can }: {
  text: Copy; language: Language; prescriptionId: string; patientId: string; can: PrescriptionCan;
}) {
  const identity = usePatientIdentity(patientId, can.readPatients, text, language);
  const [prescription, setPrescription] = useState<Prescription | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [notice, setNotice] = useState<ReactNode>(null);
  const [warning, setWarning] = useState('');
  // One write at a time on a prescription: a hand-over and a cancellation are never in flight together.
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    callPharmacyApi<Prescription>(`/api/v1/prescriptions/${encodeURIComponent(prescriptionId)}`, text, language, { signal: controller.signal })
      .then((data) => setPrescription(data))
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [prescriptionId, refresh, text, language]);

  const items = useMemo(() => prescription?.items ?? [], [prescription]);
  const stock = useStockLevels(items, can.viewStock, refresh, text, language);

  if (error && !prescription) return <Alert kind="error">{error}</Alert>;
  if (!prescription) return <p className="admin-loading" role="status">{text.loading}</p>;

  const progress = itemProgress(prescription.dispenses);
  // Reloading remounts the forms, so it only follows the outcome of the single write in flight (`pending`).
  const reload = (message?: ReactNode) => { setPending(false); setNotice(message ?? null); setWarning(''); setRefresh((value) => value + 1); };
  const reloadAfterRefusal = (message: string) => { setPending(false); setNotice(null); setWarning(message); setRefresh((value) => value + 1); };
  const dispensable = DISPENSABLE.has(prescription.status);
  const openItems = items.filter((item) => !progress.get(item.drugId)?.complete);

  return (
    <>
      {notice && <Alert kind="success">{notice}</Alert>}
      {warning && <Alert kind="warning">{warning}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      <section className="patient-registration-section">
        <dl className="maternity-facts">
          <div><dt>{text.status}</dt><dd><StatusPill text={text} status={prescription.status} /></dd></div>
          <div><dt>{text.medicines}</dt><dd>{text.medicineCount(items.length)}</dd></div>
          <div><dt>{text.prescribed}</dt><dd>{formatDateTime(prescription.prescribedAt, language)}</dd></div>
          <div><dt>{text.received}</dt><dd>{formatDateTime(prescription.receivedAt, language)}</dd></div>
        </dl>
      </section>

      <IdentityPanel text={text} language={language} prescription={prescription} identity={identity} />

      <section className="patient-registration-section" aria-label={text.itemsTitle}>
        <h2>{text.itemsTitle}</h2>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead>
              <tr>
                <th>{text.medicine}</th><th>{text.directions}</th><th>{text.handedOver}</th>
                {can.viewStock && <th>{text.inStock}</th>}<th>{text.state}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const itemState = progress.get(item.drugId);
                return (
                  <tr key={item.drugId}>
                    <td><strong>{item.drugName}</strong>{item.notes ? <small className="clinical-cell-note">{text.notes}: {item.notes}</small> : null}</td>
                    <td>{directions(item) || '—'}</td>
                    <td>{itemState?.given ?? 0}</td>
                    {can.viewStock && <td>{stock[item.drugId] ?? '—'}</td>}
                    <td>
                      {itemState?.complete
                        ? <span className="status-pill status-active">{text.complete}</span>
                        : <span className="status-pill status-pending">{itemState ? text.openItem : text.notStarted}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {prescription.status === 'CANCELLED' && (
        <section className="patient-registration-section">
          <dl className="maternity-facts">
            <div><dt>{text.cancelledFacts}</dt><dd>{formatDateTime(prescription.cancelledAt, language)}</dd></div>
            <div className="maternity-facts-wide"><dt>{text.cancelReasonLabel}</dt><dd>{prescription.cancelReason ?? '—'}</dd></div>
          </dl>
        </section>
      )}

      {dispensable && can.dispense && openItems.length > 0 && (
        <DispenseForm key={`${refresh}-${openItems.length}`} text={text} language={language} prescriptionId={prescription.prescriptionId}
          items={openItems} stock={can.viewStock ? stock : null} identity={identity} locked={pending} onBusy={setPending}
          onDone={(result) => reload(
            <>
              {text.dispensed(result.status)}
              <span className="pharmacy-result-lines">
                {result.items.map((line) => <span key={line.drugId}>{text.dispensedLine(line.drugName, line.quantityDispensed, line.quantityRequested)}</span>)}
                {result.rejected.map((line) => <span key={line.drugId}>{text.rejectedLine(line.drugName)}</span>)}
              </span>
            </>,
          )}
          onRefused={reloadAfterRefusal} />
      )}

      <History text={text} language={language} prescription={prescription} />

      {prescription.status === 'PENDING' && can.cancel && (
        <CancelForm text={text} language={language} prescriptionId={prescription.prescriptionId} locked={pending} onBusy={setPending}
          onDone={() => reload(text.cancelled)} onRefused={reloadAfterRefusal} />
      )}
    </>
  );
}

function DispenseForm({ text, language, prescriptionId, items, stock, identity, locked, onBusy, onDone, onRefused }: {
  text: Copy; language: Language; prescriptionId: string; items: PrescriptionItem[]; stock: Record<string, number> | null;
  identity: PatientIdentity | null | 'failed'; locked: boolean; onBusy: (busy: boolean) => void;
  onDone: (result: DispenseResult) => void; onRefused: (message: string) => void;
}) {
  const [lines, setLines] = useState<Record<string, { selected: boolean; quantity: string; batch: string }>>(
    () => Object.fromEntries(items.map((item) => [item.drugId, { selected: false, quantity: '', batch: '' }])),
  );
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (drugId: string, patch: Partial<{ selected: boolean; quantity: string; batch: string }>) =>
    setLines((current) => ({ ...current, [drugId]: { ...current[drugId], ...patch } }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    const chosen = items.filter((item) => lines[item.drugId]?.selected);
    if (!chosen.length) next.form = text.chooseItem;
    const body = chosen.map((item) => {
      const line = lines[item.drugId];
      const quantity = wholeNumber(line.quantity, 1);
      if (quantity === null) next[item.drugId] = text.quantityInvalid;
      return { drugId: item.drugId, quantityDispensed: quantity ?? 0, ...(line.batch.trim() ? { batchNumber: line.batch.trim() } : {}) };
    });
    if (!confirmed) next.confirm = text.identityRequired;
    setErrors(next);
    if (Object.keys(next).length || locked) return;
    setBusy(true);
    onBusy(true);
    setFailure('');
    try {
      const result = await callPharmacyApi<DispenseResult>(`/api/v1/prescriptions/${encodeURIComponent(prescriptionId)}/dispense`, text, language,
        { method: 'POST', body: { items: body } });
      onDone({ status: result.status, items: result.items ?? [], rejected: result.rejected ?? [] });
    } catch (submitError) {
      const problem = failureOf(submitError, text);
      // An item completed or a status changed elsewhere: reload so the form shows what is still open.
      if (problem.message === text.notAllowedStep || Object.values(problem.fields).length) {
        onRefused(problem.message === text.notAllowedStep ? problem.message : Object.values(problem.fields).join(' '));
        return;
      }
      setFailure(problem.message);
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate aria-label={text.dispenseTitle}>
      <fieldset className="maternity-fieldset" disabled={busy || locked}>
        <section className="patient-registration-section">
          <p className="eyebrow">{text.dispenseTitle}</p>
          <h2>{text.dispenseTitle}</h2>
          <p className="patient-search-hint">{text.dispenseHint}</p>
          {stock === null && <p className="patient-search-hint">{text.stockUnknown}</p>}
          {failure && <Alert kind="error">{failure}</Alert>}
          {errors.form && <Alert kind="error">{errors.form}</Alert>}
          <div className="pharmacy-dispense-lines">
            {items.map((item) => {
              const line = lines[item.drugId];
              const available = stock?.[item.drugId];
              const quantity = wholeNumber(line.quantity, 1);
              return (
                <fieldset key={item.drugId} className="pharmacy-dispense-line">
                  <label className="maternity-check clinical-check">
                    <input type="checkbox" checked={line.selected} onChange={(event) => update(item.drugId, { selected: event.target.checked })} />
                    <span><strong>{item.drugName}</strong>{directions(item) ? ` — ${directions(item)}` : ''}</span>
                  </label>
                  {line.selected && (
                    <div className="identity-form-grid patient-registration-grid">
                      <label>
                        <span>{text.quantity}</span>
                        <input inputMode="numeric" value={line.quantity} aria-label={`${text.quantity} — ${item.drugName}`}
                          onChange={(event) => update(item.drugId, { quantity: event.target.value })} />
                        <FieldError message={errors[item.drugId]} />
                      </label>
                      <label>
                        <span>{text.batch}</span>
                        <input value={line.batch} maxLength={100} aria-label={`${text.batch} — ${item.drugName}`}
                          onChange={(event) => update(item.drugId, { batch: event.target.value })} />
                      </label>
                    </div>
                  )}
                  {line.selected && available === 0 && <Alert kind="warning">{text.outOfStock}</Alert>}
                  {line.selected && available !== undefined && available > 0 && quantity !== null && quantity > available && (
                    <Alert kind="warning">{text.shortStock(available)}</Alert>
                  )}
                </fieldset>
              );
            })}
          </div>
          <label className="maternity-check clinical-check lab-identity-check">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>{identity === 'failed' ? text.confirmIdentityFallback : text.confirmIdentity}</span>
          </label>
          <FieldError message={errors.confirm} />
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={busy || identity === null}>{busy ? text.dispensing : text.dispense}</button>
        </div>
      </fieldset>
    </form>
  );
}

function History({ text, language, prescription }: { text: Copy; language: Language; prescription: Prescription }) {
  const names = new Map(prescription.items.map((item) => [item.drugId, item.drugName]));
  const dispenses = prescription.dispenses ?? [];
  return (
    <section className="patient-registration-section" aria-label={text.historyTitle}>
      <h2>{text.historyTitle}</h2>
      {!dispenses.length ? <p className="patient-search-hint">{text.noHistory}</p> : (
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{text.when}</th><th>{text.medicine}</th><th>{text.asked}</th><th>{text.given}</th><th>{text.batchColumn}</th></tr></thead>
            <tbody>
              {dispenses.map((record) => (
                <tr key={record.dispenseId}>
                  <td>{formatDateTime(record.dispensedAt, language)}</td>
                  <td>{names.get(record.drugId) ?? record.drugId}</td>
                  <td>{record.quantityRequested}</td>
                  <td>{record.quantityDispensed}</td>
                  <td>{record.batchNumber ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** With `prescriptionId` null (by-ID form, CANCEL_PRESCRIPTION without VIEW_PRESCRIPTIONS) the ID is typed in. */
function CancelForm({ text, language, prescriptionId, locked = false, onBusy, onDone, onRefused }: {
  text: Copy; language: Language; prescriptionId: string | null; locked?: boolean; onBusy?: (busy: boolean) => void;
  onDone: () => void; onRefused?: (message: string) => void;
}) {
  const [idInput, setIdInput] = useState('');
  const target = prescriptionId ?? idInput.trim();
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (locked) return;
    setBusy(true);
    onBusy?.(true);
    setError('');
    try {
      await callPharmacyApi(`/api/v1/prescriptions/${encodeURIComponent(target)}/cancel`, text, language,
        { method: 'POST', body: { reason: reason.trim() } });
      onDone();
    } catch (cancelError) {
      const problem = failureOf(cancelError, text);
      if (problem.message === text.notAllowedStep && onRefused) { onRefused(problem.message); return; }
      setError(problem.message === text.notAllowedStep ? text.notCancellable : problem.message);
      setConfirming(false);
      setBusy(false);
      onBusy?.(false);
    }
  }

  return (
    <div className="patient-registration-form lab-cancel" aria-label={text.cancelTitle}>
      <section className="patient-registration-section">
        <h2>{text.cancelTitle}</h2>
        <p className="patient-search-hint">{text.cancelHint}</p>
        {error && <Alert kind="error">{error}</Alert>}
        {prescriptionId === null && (
          <label className="maternity-wide">
            <span>{text.prescriptionIdLabel}</span>
            <input value={idInput} maxLength={36} disabled={confirming} onChange={(event) => setIdInput(event.target.value)} />
          </label>
        )}
        <label className="maternity-wide">
          <span>{text.cancelReason}</span>
          <textarea value={reason} maxLength={500} rows={2} disabled={confirming}
            onChange={(event) => setReason(event.target.value)} />
        </label>
        {confirming && <Alert kind="warning">{text.cancelWarning}</Alert>}
      </section>
      <div className="patient-registration-actions">
        {confirming ? (
          <>
            <button type="button" className="button button-danger-quiet" disabled={busy || locked} onClick={confirm}>{text.confirmCancel}</button>
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirming(false)}>{text.keep}</button>
          </>
        ) : (
          <button type="button" className="button button-secondary" disabled={locked}
            onClick={() => {
              if (prescriptionId === null && !UUID.test(target)) { setError(text.invalidId); return; }
              if (!reason.trim()) { setError(text.reasonRequired); return; }
              setError(''); setConfirming(true);
            }}>
            {text.cancelPrescription}
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Stock ───────────────────────── */

function useCategories(text: Copy, language: Language, enabled: boolean, refresh = 0) {
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    callPharmacyApi<unknown>('/api/v1/drugs/categories', text, language, { signal: controller.signal })
      .then((data) => setCategories(itemsOf(data).map((row) => (isRecord(row) && typeof row.category === 'string' ? row.category : '')).filter(Boolean)))
      .catch(() => { /* the filter simply offers no categories */ });
    return () => controller.abort();
  }, [text, language, enabled, refresh]);
  return categories;
}

function StockList({ text, language, canReadCategories, onOpen }: {
  text: Copy; language: Language; canReadCategories: boolean; onOpen: (item: StockItem) => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ items: StockItem[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const query = useDebounced(search.trim());
  const categories = useCategories(text, language, canReadCategories);

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), isActive: String(!withdrawn) });
    if (query) params.set('search', query);
    if (category) params.set('category', category);
    if (lowOnly) params.set('lowStock', 'true');
    callPharmacyApi<unknown>(`/api/v1/inventory?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((item): item is StockItem => isRecord(item) && typeof item.drugId === 'string');
        setState({ items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [query, category, lowOnly, withdrawn, page, text, language]);

  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;
  return (
    <section className="patient-registration-section" aria-label={text.titles.stock}>
      <div className="clinical-filters">
        <label>
          <span>{text.search}</span>
          <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        {categories.length > 0 && (
          <label>
            <span>{text.category}</span>
            <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
              <option value="">{text.allCategories}</option>
              {categories.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        )}
        <label className="maternity-check clinical-check">
          <input type="checkbox" checked={lowOnly} onChange={(event) => { setLowOnly(event.target.checked); setPage(1); }} />
          <span>{text.lowOnly}</span>
        </label>
        <label className="maternity-check clinical-check">
          <input type="checkbox" checked={withdrawn} onChange={(event) => { setWithdrawn(event.target.checked); setPage(1); }} />
          <span>{text.showWithdrawn}</span>
        </label>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!state && !error && <p className="admin-loading" role="status">{text.loading}</p>}
      {state && (
        <>
          <div className="admin-table-scroll">
            <table className="admin-users-table">
              <thead><tr><th>{text.medicine}</th><th>{text.category}</th><th>{text.inStock}</th><th>{text.minimum}</th><th /></tr></thead>
              <tbody>
                {state.items.map((item) => (
                  <tr key={item.drugId}>
                    <td>
                      <strong>{item.drugName}</strong>
                      {item.isControlledSubstance && <span className="status-pill status-pending pharmacy-tag">{text.controlled}</span>}
                      {!item.isActive && <span className="status-pill status-deactivated pharmacy-tag">{text.withdrawn}</span>}
                      {item.brandName ? <small className="clinical-cell-note">{item.brandName}</small> : null}
                    </td>
                    <td>{item.category}</td>
                    <td>
                      <strong>{item.currentStock}</strong> {item.unit}
                      {item.isLowStock && <span className="status-pill status-deactivated pharmacy-tag">{text.low}</span>}
                    </td>
                    <td>{item.minimumStockLevel}</td>
                    <td><button type="button" className="button button-secondary" onClick={() => onOpen(item)}>{text.open}</button></td>
                  </tr>
                ))}
                {!state.items.length && <tr><td colSpan={5} className="admin-empty">{text.noStock}</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination text={text} page={page} pages={pages} onPage={setPage} />
        </>
      )}
    </section>
  );
}

/** `canHistory` is false when the movements operation is not in the loaded contract: the record then shows the listed stock. */
function StockRecord({ text, language, item, canHistory, canReceive, canAdjust }: {
  text: Copy; language: Language; item: StockItem; canHistory: boolean; canReceive: boolean; canAdjust: boolean;
}) {
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState<{ currentStock: number; items: Movement[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!canHistory) return undefined;
    const controller = new AbortController();
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (type) params.set('type', type);
    callPharmacyApi<unknown>(`/api/v1/inventory/${encodeURIComponent(item.drugId)}/movements?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((row): row is Movement => isRecord(row) && typeof row.movementId === 'string');
        const currentStock = isRecord(data) && typeof data.currentStock === 'number' ? data.currentStock : item.currentStock;
        setState({ currentStock, items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [canHistory, item.drugId, item.currentStock, type, page, refresh, text, language]);

  const current = state?.currentStock ?? item.currentStock;
  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;
  // One movement at a time: a success remounts both forms, so the other one must not be mid-submission.
  const [pending, setPending] = useState(false);
  const done = (message: string) => { setPending(false); setNotice(message); setPage(1); setRefresh((value) => value + 1); };

  return (
    <>
      {notice && <Alert kind="success">{notice}</Alert>}
      <section className="patient-registration-section">
        <dl className="maternity-facts">
          <div><dt>{text.medicine}</dt><dd><strong>{item.drugName}</strong>{item.brandName ? <small> · {item.brandName}</small> : null}</dd></div>
          <div><dt>{text.category}</dt><dd>{item.category}</dd></div>
          <div><dt>{text.currentStock}</dt><dd><strong>{current}</strong> {item.unit}{item.isLowStock ? <span className="status-pill status-deactivated pharmacy-tag">{text.low}</span> : null}</dd></div>
          <div><dt>{text.minimum}</dt><dd>{item.minimumStockLevel}</dd></div>
          {!item.isActive && <div><dt>{text.status}</dt><dd><span className="status-pill status-deactivated">{text.withdrawn}</span></dd></div>}
        </dl>
      </section>

      {(canReceive || canAdjust) && !item.isActive && <Alert kind="warning">{text.inactiveNoMoves}</Alert>}
      {item.isActive && canReceive && (
        <ReceiveForm key={`r-${refresh}`} text={text} language={language} drugId={item.drugId} locked={pending} onBusy={setPending}
          onDone={() => done(text.received_)} />
      )}
      {item.isActive && canAdjust && (
        <AdjustForm key={`a-${refresh}`} text={text} language={language} drugId={item.drugId} currentStock={current} locked={pending} onBusy={setPending}
          onDone={() => done(text.adjusted)} />
      )}

      {canHistory && <section className="patient-registration-section" aria-label={text.movementsTitle}>
        <h2>{text.movementsTitle}</h2>
        <div className="clinical-filters">
          <label>
            <span>{text.type}</span>
            <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}>
              <option value="">{text.allTypes}</option>
              {MOVEMENT_TYPES.map((value) => <option key={value} value={value}>{text.movementLabels[value]}</option>)}
            </select>
          </label>
        </div>
        {error && <Alert kind="error">{error}</Alert>}
        {!state && !error && <p className="admin-loading" role="status">{text.loading}</p>}
        {state && (
          <>
            <div className="admin-table-scroll">
              <table className="admin-users-table">
                <thead><tr><th>{text.when}</th><th>{text.type}</th><th>{text.change}</th><th>{text.after}</th><th>{text.reason}</th><th>{text.batchColumn}</th></tr></thead>
                <tbody>
                  {state.items.map((movement) => (
                    <tr key={movement.movementId}>
                      <td>{formatDateTime(movement.movedAt, language)}</td>
                      <td>{text.movementLabels[movement.movementType] ?? movement.movementType}</td>
                      <td className={movement.quantity < 0 ? 'pharmacy-change-out' : 'pharmacy-change-in'}>{movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}</td>
                      <td>{movement.stockAfter}</td>
                      <td>{movement.reason ?? '—'}</td>
                      <td>{movement.batchNumber ?? '—'}</td>
                    </tr>
                  ))}
                  {!state.items.length && <tr><td colSpan={6} className="admin-empty">{text.noMovements}</td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination text={text} page={page} pages={pages} onPage={setPage} />
          </>
        )}
      </section>}
    </>
  );
}

/** With `drugId` null (by-ID form, RECORD_STOCK_MOVEMENT without VIEW_INVENTORY) the medicine ID is typed in. */
function ReceiveForm({ text, language, drugId, locked, onBusy, onDone }: {
  text: Copy; language: Language; drugId: string | null; locked: boolean; onBusy: (busy: boolean) => void; onDone: () => void;
}) {
  const [idInput, setIdInput] = useState('');
  const target = drugId ?? idInput.trim();
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [batch, setBatch] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amount = wholeNumber(quantity, 1);
    const next: Record<string, string> = {};
    if (drugId === null && !UUID.test(target)) next.drugId = text.invalidId;
    if (amount === null) next.quantity = text.quantityInvalid;
    if (!reason.trim()) next.reason = text.reasonRequired;
    setErrors(next);
    if (Object.keys(next).length) return;
    if (locked) return;
    setBusy(true);
    onBusy(true);
    setFailure('');
    try {
      await callPharmacyApi('/api/v1/inventory/receive', text, language, {
        method: 'POST', body: { drugId: target, quantity: amount, reason: reason.trim(), ...(batch.trim() ? { batchNumber: batch.trim() } : {}) },
      });
      onDone();
    } catch (submitError) {
      const problem = failureOf(submitError, text);
      setFailure(problem.message);
      setErrors({ quantity: problem.fields.quantity ?? '', reason: problem.fields.reason ?? '' });
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate aria-label={text.receiveTitle}>
      <fieldset className="maternity-fieldset" disabled={busy || locked}>
        <section className="patient-registration-section">
          <h2>{text.receiveTitle}</h2>
          <p className="patient-search-hint">{text.receiveHint}</p>
          {failure && <Alert kind="error">{failure}</Alert>}
          <div className="identity-form-grid patient-registration-grid">
            {drugId === null && (
              <label className="maternity-wide">
                <span>{text.drugIdLabel}</span>
                <input value={idInput} maxLength={36} onChange={(event) => setIdInput(event.target.value)} />
                <FieldError message={errors.drugId} />
              </label>
            )}
            <label><span>{text.quantity}</span><input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /><FieldError message={errors.quantity} /></label>
            <label><span>{text.batch}</span><input value={batch} maxLength={100} onChange={(event) => setBatch(event.target.value)} /></label>
            <label className="maternity-wide"><span>{text.reason}</span><input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /><FieldError message={errors.reason} /></label>
          </div>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? text.saving : text.receive}</button>
        </div>
      </fieldset>
    </form>
  );
}

/** By ID (`drugId` null) the stock is unknown, so pharmacy-service alone enforces the zero floor. */
function AdjustForm({ text, language, drugId, currentStock, locked, onBusy, onDone }: {
  text: Copy; language: Language; drugId: string | null; currentStock?: number; locked: boolean; onBusy: (busy: boolean) => void; onDone: () => void;
}) {
  const [idInput, setIdInput] = useState('');
  const target = drugId ?? idInput.trim();
  const [type, setType] = useState<AdjustmentType>('ADJUSTED');
  const [direction, setDirection] = useState<'add' | 'remove'>('remove');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [batch, setBatch] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  // EXPIRED and DAMAGED always remove stock; only a count correction may add.
  const removes = type !== 'ADJUSTED' || direction === 'remove';

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amount = wholeNumber(quantity, 1);
    const next: Record<string, string> = {};
    if (drugId === null && !UUID.test(target)) next.drugId = text.invalidId;
    if (amount === null) next.quantity = text.quantityInvalid;
    else if (removes && currentStock !== undefined && amount > currentStock) next.quantity = text.belowZero(currentStock);
    if (!reason.trim()) next.reason = text.reasonRequired;
    setErrors(next);
    if (Object.keys(next).length || amount === null) return;
    if (locked) return;
    setBusy(true);
    onBusy(true);
    setFailure('');
    try {
      await callPharmacyApi('/api/v1/inventory/adjust', text, language, {
        method: 'POST',
        body: { drugId: target, movementType: type, quantity: removes ? -amount : amount, reason: reason.trim(), ...(batch.trim() ? { batchNumber: batch.trim() } : {}) },
      });
      onDone();
    } catch (submitError) {
      const problem = failureOf(submitError, text);
      setFailure(problem.message);
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate aria-label={text.adjustTitle}>
      <fieldset className="maternity-fieldset" disabled={busy || locked}>
        <section className="patient-registration-section">
          <h2>{text.adjustTitle}</h2>
          <p className="patient-search-hint">{text.adjustHint}</p>
          {failure && <Alert kind="error">{failure}</Alert>}
          <div className="identity-form-grid patient-registration-grid">
            {drugId === null && (
              <label className="maternity-wide">
                <span>{text.drugIdLabel}</span>
                <input value={idInput} maxLength={36} onChange={(event) => setIdInput(event.target.value)} />
                <FieldError message={errors.drugId} />
              </label>
            )}
            <label>
              <span>{text.adjustType}</span>
              <select value={type} onChange={(event) => setType(event.target.value as AdjustmentType)}>
                {ADJUSTMENT_TYPES.map((value) => <option key={value} value={value}>{text.adjustLabels[value]}</option>)}
              </select>
            </label>
            {type === 'ADJUSTED' && (
              <label>
                <span>{text.direction}</span>
                <select value={direction} onChange={(event) => setDirection(event.target.value as 'add' | 'remove')}>
                  <option value="remove">{text.remove}</option>
                  <option value="add">{text.add}</option>
                </select>
              </label>
            )}
            <label>
              <span>{removes ? text.quantityRemoved : text.quantity}</span>
              <input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
              <FieldError message={errors.quantity} />
            </label>
            <label><span>{text.batch}</span><input value={batch} maxLength={100} onChange={(event) => setBatch(event.target.value)} /></label>
            <label className="maternity-wide"><span>{text.reason}</span><input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} /><FieldError message={errors.reason} /></label>
          </div>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? text.saving : text.adjust}</button>
        </div>
      </fieldset>
    </form>
  );
}

/* ───────────────────────── Formulary ───────────────────────── */

type DrugDraft = { drugName: string; brandName: string; unit: string; category: string; dosageForms: string; minimumStockLevel: string; isControlledSubstance: boolean };
const LIMITS: Record<'drugName' | 'brandName' | 'unit' | 'category' | 'dosageForms', number> = { drugName: 200, brandName: 200, unit: 50, category: 100, dosageForms: 200 };
const emptyDrug = (): DrugDraft => ({ drugName: '', brandName: '', unit: '', category: '', dosageForms: '', minimumStockLevel: '0', isControlledSubstance: false });
const draftOf = (drug: Drug): DrugDraft => ({
  drugName: drug.drugName, brandName: drug.brandName ?? '', unit: drug.unit, category: drug.category, dosageForms: drug.dosageForms,
  minimumStockLevel: String(drug.minimumStockLevel), isControlledSubstance: drug.isControlledSubstance,
});

export function validateDrugDraft(draft: DrugDraft, text: Copy) {
  const errors: Record<string, string> = {};
  for (const field of ['drugName', 'unit', 'category', 'dosageForms'] as const) if (!draft[field].trim()) errors[field] = text.required;
  for (const [field, max] of Object.entries(LIMITS) as Array<[keyof typeof LIMITS, number]>) {
    if (!errors[field] && draft[field].trim().length > max) errors[field] = text.tooLong(max);
  }
  if (wholeNumber(draft.minimumStockLevel, 0) === null) errors.minimumStockLevel = text.levelInvalid;
  return errors;
}

/** Body for POST (every field) or PATCH (only what changed). */
export function drugBody(draft: DrugDraft, original?: Drug): Record<string, unknown> {
  const full: Record<string, unknown> = {
    drugName: draft.drugName.trim(), brandName: draft.brandName.trim() || null, unit: draft.unit.trim(), category: draft.category.trim(),
    dosageForms: draft.dosageForms.trim(), minimumStockLevel: Number(draft.minimumStockLevel.trim()), isControlledSubstance: draft.isControlledSubstance,
  };
  if (!original) {
    if (full.brandName === null) delete full.brandName;
    return full;
  }
  const before: Record<string, unknown> = { ...original, brandName: original.brandName ?? null };
  return Object.fromEntries(Object.entries(full).filter(([key, value]) => before[key] !== value));
}

function DrugForm({ text, language, drug, onSaved, onCancel }: {
  text: Copy; language: Language; drug?: Drug; onSaved: () => void; onCancel: () => void;
}) {
  const [draft, setDraft] = useState<DrugDraft>(() => (drug ? draftOf(drug) : emptyDrug()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<DrugDraft>) => setDraft((current) => ({ ...current, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next = validateDrugDraft(draft, text);
    setErrors(next);
    if (Object.keys(next).length) return;
    const body = drugBody(draft, drug);
    if (drug && !Object.keys(body).length) { setFailure(text.nothingChanged); return; }
    setBusy(true);
    setFailure('');
    try {
      await callPharmacyApi(drug ? `/api/v1/drugs/${encodeURIComponent(drug.drugId)}` : '/api/v1/drugs', text, language,
        { method: drug ? 'PATCH' : 'POST', body });
      onSaved();
    } catch (saveError) {
      const problem = failureOf(saveError, text);
      setFailure(problem.message);
      setErrors(problem.fields);
      setBusy(false);
    }
  }

  const textField = (field: keyof typeof LIMITS, label: string) => (
    <label>
      <span>{label}</span>
      <input value={draft[field]} maxLength={LIMITS[field]} onChange={(event) => set({ [field]: event.target.value })} />
      <FieldError message={errors[field]} />
    </label>
  );

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate aria-label={drug ? text.editDrug : text.addDrug}>
      <fieldset className="maternity-fieldset" disabled={busy}>
        <section className="patient-registration-section">
          <h2>{drug ? `${text.editDrug}: ${drug.drugName}` : text.addDrug}</h2>
          {failure && <Alert kind="error">{failure}</Alert>}
          <div className="identity-form-grid patient-registration-grid">
            {textField('drugName', text.drugName)}
            {textField('brandName', text.brandName)}
            {textField('category', text.category)}
            {textField('unit', text.unit)}
            {textField('dosageForms', text.dosageForms)}
            <label>
              <span>{text.minimumLevel}</span>
              <input inputMode="numeric" value={draft.minimumStockLevel} onChange={(event) => set({ minimumStockLevel: event.target.value })} />
              <FieldError message={errors.minimumStockLevel} />
            </label>
          </div>
          <label className="maternity-check clinical-check">
            <input type="checkbox" checked={draft.isControlledSubstance} onChange={(event) => set({ isControlledSubstance: event.target.checked })} />
            <span>{text.controlledSubstance}</span>
          </label>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? text.saving : text.save}</button>
          <button type="button" className="button button-secondary" disabled={busy} onClick={onCancel}>{text.cancel}</button>
        </div>
      </fieldset>
    </form>
  );
}

function Formulary({ text, language, canReadCategories, canCreate, canUpdate }: {
  text: Copy; language: Language; canReadCategories: boolean; canCreate: boolean; canUpdate: boolean;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [withdrawn, setWithdrawn] = useState(false);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState<{ items: Drug[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Drug | 'new' | null>(null);
  const [toggling, setToggling] = useState<Drug | null>(null);
  const [busy, setBusy] = useState(false);
  const query = useDebounced(search.trim());
  const categories = useCategories(text, language, canReadCategories, refresh);

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (!withdrawn) params.set('isActive', 'true');
    if (query) params.set('search', query);
    if (category) params.set('category', category);
    callPharmacyApi<unknown>(`/api/v1/drugs?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((item): item is Drug => isRecord(item) && typeof item.drugId === 'string');
        setState({ items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [query, category, withdrawn, page, refresh, text, language]);

  async function toggle(drug: Drug) {
    setBusy(true);
    setError('');
    try {
      await callPharmacyApi(`/api/v1/drugs/${encodeURIComponent(drug.drugId)}`, text, language, { method: 'PATCH', body: { isActive: !drug.isActive } });
      setNotice(text.saved);
      setRefresh((value) => value + 1);
    } catch (toggleError) {
      setError(failureOf(toggleError, text).message);
    }
    setToggling(null);
    setBusy(false);
  }

  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;
  return (
    <section className="patient-registration-section" aria-label={text.titles.formulary}>
      {!canCreate && !canUpdate && <p className="patient-search-hint">{text.readOnly}</p>}
      {notice && <Alert kind="success">{notice}</Alert>}
      {editing && (
        <DrugForm key={editing === 'new' ? 'new' : editing.drugId} text={text} language={language} drug={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); setNotice(text.saved); setRefresh((value) => value + 1); }} />
      )}
      {canCreate && !editing && (
        <div className="patient-registration-actions clinical-actions-left">
          <button type="button" className="button button-primary" onClick={() => { setNotice(''); setEditing('new'); }}>{text.addDrug}</button>
        </div>
      )}
      <div className="clinical-filters">
        <label>
          <span>{text.search}</span>
          <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        {categories.length > 0 && (
          <label>
            <span>{text.category}</span>
            <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
              <option value="">{text.allCategories}</option>
              {categories.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        )}
        <label className="maternity-check clinical-check">
          <input type="checkbox" checked={withdrawn} onChange={(event) => { setWithdrawn(event.target.checked); setPage(1); }} />
          <span>{text.showWithdrawn}</span>
        </label>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {toggling && (
        <Alert kind="warning">
          {toggling.isActive ? text.confirmWithdraw(toggling.drugName) : text.confirmReactivate(toggling.drugName)}
          <span className="patient-registration-actions clinical-actions-left">
            <button type="button" className={`button ${toggling.isActive ? 'button-danger-quiet' : 'button-primary'}`} disabled={busy} onClick={() => toggle(toggling)}>{text.yes}</button>
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => setToggling(null)}>{text.no}</button>
          </span>
        </Alert>
      )}
      {!state && !error && <p className="admin-loading" role="status">{text.loading}</p>}
      {state && (
        <>
          <div className="admin-table-scroll">
            <table className="admin-users-table">
              <thead><tr><th>{text.medicine}</th><th>{text.category}</th><th>{text.dosageForms}</th><th>{text.unit}</th><th>{text.status}</th>{canUpdate && <th />}</tr></thead>
              <tbody>
                {state.items.map((drug) => (
                  <tr key={drug.drugId}>
                    <td>
                      <strong>{drug.drugName}</strong>
                      {drug.isControlledSubstance && <span className="status-pill status-pending pharmacy-tag">{text.controlled}</span>}
                      {drug.brandName ? <small className="clinical-cell-note">{drug.brandName}</small> : null}
                    </td>
                    <td>{drug.category}</td>
                    <td>{drug.dosageForms}</td>
                    <td>{drug.unit}</td>
                    <td><span className={`status-pill status-${drug.isActive ? 'active' : 'deactivated'}`}>{drug.isActive ? text.active : text.withdrawn}</span></td>
                    {canUpdate && (
                      <td className="clinical-row-actions">
                        <button type="button" className="button button-secondary" onClick={() => { setNotice(''); setEditing(drug); }}>{text.editDrug}</button>
                        <button type="button" className="button button-secondary" onClick={() => { setNotice(''); setToggling(drug); }}>
                          {drug.isActive ? text.withdraw : text.reactivate}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {!state.items.length && <tr><td colSpan={canUpdate ? 6 : 5} className="admin-empty">{text.noDrugs}</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination text={text} page={page} pages={pages} onPage={setPage} />
        </>
      )}
    </section>
  );
}

/* ───────────────────────── Writes by ID ───────────────────────── */

/**
 * For an account holding a pharmacy write code without the matching read code (custom grants or denials; no default
 * profile). The form takes the record's ID, reads nothing, and keeps the write's own checks and confirmations.
 * Dispensing has no by-ID form: it needs the prescription and the patient identity check.
 */
function WriteById({ text, language, step }: { text: Copy; language: Language; step: PharmacyStep }) {
  const [round, setRound] = useState(0);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const done = (message: string) => { setPending(false); setNotice(message); setRound((value) => value + 1); };
  return (
    <>
      <p className="patient-search-hint">{text.byIdNote}</p>
      {notice && <Alert kind="success">{notice}</Alert>}
      {step === 'cancel' && <CancelForm key={round} text={text} language={language} prescriptionId={null} onDone={() => done(text.cancelled)} />}
      {step === 'receive' && (
        <ReceiveForm key={round} text={text} language={language} drugId={null} locked={pending} onBusy={setPending} onDone={() => done(text.received_)} />
      )}
      {step === 'adjust' && (
        <AdjustForm key={round} text={text} language={language} drugId={null} locked={pending} onBusy={setPending} onDone={() => done(text.adjusted)} />
      )}
      {step === 'update' && <DrugUpdateById key={round} text={text} language={language} onDone={() => done(text.saved)} />}
    </>
  );
}

const DRUG_TEXT_FIELDS = ['drugName', 'brandName', 'unit', 'category', 'dosageForms'] as const;

/** PATCH /drugs/{id} without reading the medicine: only the filled-in fields are sent; a status change is confirmed first. */
function DrugUpdateById({ text, language, onDone }: { text: Copy; language: Language; onDone: () => void }) {
  const [drugId, setDrugId] = useState('');
  const [fields, setFields] = useState<Record<(typeof DRUG_TEXT_FIELDS)[number], string>>({ drugName: '', brandName: '', unit: '', category: '', dosageForms: '' });
  const [level, setLevel] = useState('');
  const [controlled, setControlled] = useState<'' | 'yes' | 'no'>('');
  const [status, setStatus] = useState<'' | 'withdraw' | 'reactivate'>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const labels: Record<(typeof DRUG_TEXT_FIELDS)[number], string> = {
    drugName: text.drugName, brandName: text.brandName, unit: text.unit, category: text.category, dosageForms: text.dosageForms,
  };

  function body(): Record<string, unknown> | null {
    const next: Record<string, string> = {};
    if (!UUID.test(drugId.trim())) next.drugId = text.invalidId;
    const out: Record<string, unknown> = {};
    for (const field of DRUG_TEXT_FIELDS) {
      const value = fields[field].trim();
      if (!value) continue;
      if (value.length > LIMITS[field]) next[field] = text.tooLong(LIMITS[field]);
      else out[field] = value;
    }
    if (level.trim()) {
      const value = wholeNumber(level, 0);
      if (value === null) next.minimumStockLevel = text.levelInvalid;
      else out.minimumStockLevel = value;
    }
    if (controlled) out.isControlledSubstance = controlled === 'yes';
    if (status) out.isActive = status === 'reactivate';
    if (!next.drugId && !Object.keys(next).length && !Object.keys(out).length) next.form = text.nothingChanged;
    setErrors(next);
    return Object.keys(next).length ? null : out;
  }

  async function send(payload: Record<string, unknown>) {
    setBusy(true);
    setFailure('');
    try {
      await callPharmacyApi(`/api/v1/drugs/${encodeURIComponent(drugId.trim())}`, text, language, { method: 'PATCH', body: payload });
      onDone();
    } catch (saveError) {
      const problem = failureOf(saveError, text);
      setFailure(problem.message);
      setErrors(problem.fields);
      setConfirming(false);
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const payload = body();
    if (!payload) return;
    if (status && !confirming) { setConfirming(true); return; }
    void send(payload);
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate aria-label={text.updateByIdTitle}>
      <fieldset className="maternity-fieldset" disabled={busy}>
        <section className="patient-registration-section">
          <h2>{text.updateByIdTitle}</h2>
          <p className="patient-search-hint">{text.updateByIdHint}</p>
          {failure && <Alert kind="error">{failure}</Alert>}
          {errors.form && <Alert kind="error">{errors.form}</Alert>}
          <div className="identity-form-grid patient-registration-grid">
            <label className="maternity-wide">
              <span>{text.drugIdLabel}</span>
              <input value={drugId} maxLength={36} disabled={confirming} onChange={(event) => setDrugId(event.target.value)} />
              <FieldError message={errors.drugId} />
            </label>
            {DRUG_TEXT_FIELDS.map((field) => (
              <label key={field}>
                <span>{labels[field]}</span>
                <input value={fields[field]} disabled={confirming} onChange={(event) => setFields((current) => ({ ...current, [field]: event.target.value }))} />
                <FieldError message={errors[field]} />
              </label>
            ))}
            <label>
              <span>{text.minimumLevel}</span>
              <input inputMode="numeric" value={level} disabled={confirming} onChange={(event) => setLevel(event.target.value)} />
              <FieldError message={errors.minimumStockLevel} />
            </label>
            <label>
              <span>{text.controlledSubstance}</span>
              <select value={controlled} disabled={confirming} onChange={(event) => setControlled(event.target.value as '' | 'yes' | 'no')}>
                <option value="">{text.unchanged}</option>
                <option value="yes">{text.yesValue}</option>
                <option value="no">{text.noValue}</option>
              </select>
            </label>
            <label>
              <span>{text.formularyStatus}</span>
              <select value={status} disabled={confirming} onChange={(event) => setStatus(event.target.value as '' | 'withdraw' | 'reactivate')}>
                <option value="">{text.unchanged}</option>
                <option value="withdraw">{text.withdraw}</option>
                <option value="reactivate">{text.reactivate}</option>
              </select>
            </label>
          </div>
          {confirming && <Alert kind="warning">{status === 'withdraw' ? text.confirmWithdrawById : text.confirmReactivateById}</Alert>}
        </section>
        <div className="patient-registration-actions">
          {confirming ? (
            <>
              <button type="submit" className={`button ${status === 'withdraw' ? 'button-danger-quiet' : 'button-primary'}`}>{busy ? text.saving : text.confirmChange}</button>
              <button type="button" className="button button-secondary" onClick={() => setConfirming(false)}>{text.keepAsIs}</button>
            </>
          ) : (
            <button type="submit" className="button button-primary">{busy ? text.saving : text.save}</button>
          )}
        </div>
      </fieldset>
    </form>
  );
}

/* ───────────────────────── Page ───────────────────────── */

/** Contract operations ("method path") behind each workspace step. */
export const PHARMACY_OPERATIONS = {
  viewPrescriptions: ['get /api/v1/prescriptions'],
  prescriptionDetail: ['get /api/v1/prescriptions/{id}'],
  dispense: ['post /api/v1/prescriptions/{id}/dispense'],
  cancel: ['post /api/v1/prescriptions/{id}/cancel'],
  viewInventory: ['get /api/v1/inventory'],
  movements: ['get /api/v1/inventory/{drugId}/movements'],
  receive: ['post /api/v1/inventory/receive'],
  adjust: ['post /api/v1/inventory/adjust'],
  viewFormulary: ['get /api/v1/drugs'],
  categories: ['get /api/v1/drugs/categories'],
  createDrug: ['post /api/v1/drugs'],
  updateDrug: ['patch /api/v1/drugs/{id}'],
} as const;

/**
 * `operations` lists the pharmacy operations present in the loaded contract ("method path"). A step is offered only
 * when the account holds its code and its operation is in the contract, so a rollout that leaves one out hides that
 * step instead of failing after submission. Omitted (direct use), every operation is treated as present.
 */
export function PharmacyPage({ language, backTo, mode, status = 'PENDING', permissions, operations, step }: {
  language: Language; backTo: string; mode: PharmacyMode; status?: PrescriptionStatus; permissions: string[]; operations?: string[];
  step?: PharmacyStep;
}) {
  const text = copy[language];
  const has = (code: string) => permissions.includes(code);
  const offered = (step: keyof typeof PHARMACY_OPERATIONS) => !operations || PHARMACY_OPERATIONS[step].every((key) => operations.includes(key));
  const can = {
    viewPrescriptions: has(PHARMACY_PERMISSIONS.viewPrescriptions) && offered('viewPrescriptions'),
    prescriptionDetail: has(PHARMACY_PERMISSIONS.viewPrescriptions) && offered('prescriptionDetail'),
    dispense: has(PHARMACY_PERMISSIONS.dispense) && offered('dispense'),
    cancel: has(PHARMACY_PERMISSIONS.cancel) && offered('cancel'),
    viewInventory: has(PHARMACY_PERMISSIONS.viewInventory) && offered('viewInventory'),
    movements: has(PHARMACY_PERMISSIONS.viewInventory) && offered('movements'),
    receive: has(PHARMACY_PERMISSIONS.recordMovement) && offered('receive'),
    adjust: has(PHARMACY_PERMISSIONS.recordMovement) && offered('adjust'),
    viewFormulary: has(PHARMACY_PERMISSIONS.viewFormulary) && offered('viewFormulary'),
    categories: has(PHARMACY_PERMISSIONS.viewFormulary) && offered('categories'),
    createDrug: has(PHARMACY_PERMISSIONS.manageFormulary) && offered('createDrug'),
    updateDrug: has(PHARMACY_PERMISSIONS.manageFormulary) && offered('updateDrug'),
    readPatients: has('get'),
  };
  const [prescription, setPrescription] = useState<{ id: string; patientId: string } | null>(null);
  const [stockItem, setStockItem] = useState<StockItem | null>(null);
  // Write code without the matching read code: the by-ID form for the action that was opened (never dispensing).
  const byId: PharmacyStep | null = step === 'cancel' && can.cancel && !can.viewPrescriptions ? 'cancel'
    : step === 'receive' && can.receive && !can.viewInventory ? 'receive'
      : step === 'adjust' && can.adjust && !can.viewInventory ? 'adjust'
        : step === 'update' && can.updateDrug && !can.viewFormulary ? 'update'
          : null;
  const allowed = !byId && (mode === 'queue' ? can.viewPrescriptions : mode === 'stock' ? can.viewInventory : can.viewFormulary);

  return (
    <div className="portal-workspace patient-search-workspace patient-registration-workspace maternity-workspace clinical-workspace lab-workspace pharmacy-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.titles[mode]}</h1>
          <p>{text.intros[mode]}</p>
        </div>
      </header>

      <section className="patient-registration-panel admin-panel" aria-label={text.titles[mode]}>
        {byId && <WriteById text={text} language={language} step={byId} />}
        {!byId && !allowed && <Alert kind="error">{text.noAccess}</Alert>}
        {mode === 'queue' && allowed && <p className="patient-search-privacy maternity-privacy">{text.privacy}</p>}

        {mode === 'queue' && allowed && !prescription && (
          <PrescriptionQueue text={text} language={language} initialStatus={status}
            onOpen={can.prescriptionDetail ? (item) => setPrescription({ id: item.prescriptionId, patientId: item.patientId }) : undefined} />
        )}
        {mode === 'queue' && allowed && prescription && (
          <>
            <nav className="maternity-crumbs">
              <button type="button" className="text-button" onClick={() => setPrescription(null)}>← {text.queue}</button>
            </nav>
            <PrescriptionRecord key={prescription.id} text={text} language={language} prescriptionId={prescription.id} patientId={prescription.patientId}
              can={{ dispense: can.dispense, cancel: can.cancel, viewStock: can.viewInventory, readPatients: can.readPatients }} />
          </>
        )}

        {mode === 'stock' && allowed && !stockItem && (
          <StockList text={text} language={language} canReadCategories={can.categories} onOpen={setStockItem} />
        )}
        {mode === 'stock' && allowed && stockItem && (
          <>
            <nav className="maternity-crumbs">
              <button type="button" className="text-button" onClick={() => setStockItem(null)}>← {text.stockList}</button>
            </nav>
            <StockRecord key={stockItem.drugId} text={text} language={language} item={stockItem} canHistory={can.movements} canReceive={can.receive} canAdjust={can.adjust} />
          </>
        )}

        {mode === 'formulary' && allowed && (
          <Formulary text={text} language={language} canReadCategories={can.categories} canCreate={can.createDrug} canUpdate={can.updateDrug} />
        )}
      </section>
    </div>
  );
}
