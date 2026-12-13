import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

/*
 * Laboratory workspace (laboratory-service, module M4): the worklist, one request's lifecycle (specimen receipt,
 * processing, result entry with the SRS-ERR-06 out-of-range confirmation, validation and release, printable report,
 * cancellation) and the test catalogue (FR-LAB-01..06, INT-LAB-01..04, SM-LAB-01). laboratory-service enforces every
 * rule and permission; this screen only mirrors them.
 */

type Language = 'en' | 'fr';
export type LaboratoryMode = 'worklist' | 'catalogue';

/** Action codes signed into the identity token; laboratory-service enforces the same codes on every request. */
export const LABORATORY_PERMISSIONS = {
  view: 'VIEW_LAB_REQUESTS',
  status: 'UPDATE_LAB_STATUS',
  result: 'ENTER_RESULT',
  validate: 'VALIDATE_RESULT',
  report: 'PRINT_REPORT',
  viewCatalogue: 'VIEW_CATALOGUE',
  manageCatalogue: 'MANAGE_CATALOGUE',
} as const;

const STATUSES = ['REQUESTED', 'SPECIMEN_RECEIVED', 'IN_PROGRESS', 'RESULT_PENDING_VALIDATION', 'VALIDATED', 'AVAILABLE', 'CANCELLED'] as const;
const URGENCIES = ['STAT', 'URGENT', 'ROUTINE'] as const;
/** Statuses from which SM-LAB-01 allows cancellation (T7–T9). */
const CANCELLABLE = new Set(['REQUESTED', 'SPECIMEN_RECEIVED', 'IN_PROGRESS']);
/** Statuses in which a result may be entered or corrected (INT-LAB-03). */
const RESULT_OPEN = new Set(['SPECIMEN_RECEIVED', 'IN_PROGRESS', 'RESULT_PENDING_VALIDATION']);
const PAGE_SIZE = 20;
/** Same pattern laboratory-service applies to TestCreate.testCode. */
export const TEST_CODE = /^[A-Za-z0-9_-]{1,20}$/;

export type LabStatus = (typeof STATUSES)[number];
type Status = LabStatus;
type Urgency = (typeof URGENCIES)[number];

interface LabRequestSummary {
  labRequestId: string; encounterId: string; patientId: string; testId: string; testName: string; testCode?: string;
  urgency: Urgency | string; status: Status | string; requestedAt: string; specimenReceivedAt?: string | null; updatedAt?: string;
}
interface LabRequest extends LabRequestSummary {
  referenceRange?: { low?: number | null; high?: number | null; unit?: string | null } | null;
  specimenType?: string | null; specimenCollectedAt?: string | null;
  resultEnteredAt?: string | null; resultRevision?: number; validatedAt?: string | null; releasedAt?: string | null;
  cancelledAt?: string | null; cancellationReason?: string | null;
  clinicalNotes?: string | null; resultValue?: string | null; resultFileUrl?: string | null; resultNotes?: string | null;
  resultFlag?: string | null; outOfRangeAcknowledged?: boolean; validationNotes?: string | null;
}
interface OutOfRangeWarning {
  saved: false; warning: string; resultFlag?: string; refRangeLow?: number | null; refRangeHigh?: number | null;
  refRangeUnit?: string | null; message?: string;
}
interface Test {
  testId: string; testCode: string; testName: string; specimenType: string; turnaroundTimeMinutes?: number | null;
  referenceRangeLow?: number | null; referenceRangeHigh?: number | null; referenceRangeUnit?: string | null; isActive: boolean;
}
interface ApiFailure { status: number; code: string; message: string; fields: Record<string, string> }

const copy = {
  en: {
    eyebrow: 'Laboratory',
    titles: { worklist: 'Laboratory worklist', catalogue: 'Test catalogue' },
    intros: {
      worklist: 'Work through requests from specimen receipt to released result. STAT and urgent requests come first.',
      catalogue: 'Browse the tests doctors can order, with their specimen and reference range.',
    },
    back: 'Back to the laboratory',
    privacy: 'Lab requests and results are confidential clinical information. Open only what your current work requires.',
    noToken: 'Your access token is missing. Sign in again to continue.',
    requestFailed: (status: number) => `The laboratory service could not complete the request (HTTP ${status}).`,
    invalidResponse: 'The laboratory service returned an unexpected response.',
    forbidden: 'Your account is not allowed to perform this laboratory action.',
    unavailable: 'The laboratory service is unavailable. Nothing was saved; try again shortly.',
    notAllowedStep: 'This step is not allowed for the request’s current status. Reload the request and try again.',
    loading: 'Loading…',
    // worklist
    status: 'Status', urgency: 'Urgency', all: 'All', activeOnly: 'All except cancelled',
    test: 'Test', patient: 'Patient', requested: 'Requested', received: 'Specimen received', open: 'Open',
    noRequests: 'No lab request matches these filters.',
    page: (page: number, pages: number) => `Page ${page} of ${pages}`, previous: 'Previous', nextPage: 'Next',
    statusLabels: {
      REQUESTED: 'Requested', SPECIMEN_RECEIVED: 'Specimen received', IN_PROGRESS: 'In progress',
      RESULT_PENDING_VALIDATION: 'Awaiting validation', VALIDATED: 'Validated', AVAILABLE: 'Released', CANCELLED: 'Cancelled',
    } as Record<string, string>,
    urgencyLabels: { STAT: 'STAT', URGENT: 'Urgent', ROUTINE: 'Routine' } as Record<string, string>,
    // record
    worklist: 'Worklist', request: 'Lab request',
    specimen: 'Specimen', collected: 'Collected', range: 'Reference range', noRange: 'No numeric range',
    orderNotes: 'Doctor’s clinical notes', none: '—',
    result: 'Result', resultFile: 'Result file', labNotes: 'Lab notes', flag: 'Flag', enteredAt: 'Entered',
    validatedAt: 'Validated', releasedAt: 'Released', validationNotes: 'Interpreting notes',
    cancelledAt: 'Cancelled', cancellationReason: 'Cancellation reason',
    flags: { NORMAL: 'Normal', CRITICAL_LOW: 'Critically low', CRITICAL_HIGH: 'Critically high', NOT_APPLICABLE: 'Not applicable' } as Record<string, string>,
    nextStep: 'Next step',
    identityTitle: 'Patient identity', dateOfBirth: 'Date of birth', sex: 'Sex', recordNumber: 'Medical record number',
    patientId: 'Patient ID', years: (n: number) => `${n} y`,
    identityUnavailable: 'Patient details could not be loaded. Check the specimen against the patient ID and the request form.',
    identityCheck: 'I have checked the specimen label against this patient’s name and date of birth',
    identityNeeded: 'Confirm the patient identity check first.',
    identityCheckFallback: 'Patient details are unavailable: I have checked the specimen label against the patient ID and the request form',
    identityLoading: 'Wait for the patient identity to load before recording receipt.',
    resultChanged: 'The result was changed by someone else since you opened it. It has been reloaded: review it again before saving or releasing.',
    versionMismatchTitle: 'Result entry is paused',
    versionMismatch: 'The laboratory service is running a different version from this screen, so results cannot be saved or released safely right now. You can still read the request. Reload the page in a few minutes; if this persists, contact the system administrator.',
    // receive
    receiveTitle: 'Receive the specimen', receiveHint: 'The receipt time is recorded by the server when you save.',
    specimenType: 'Specimen type', specimenTypeHint: 'Leave empty to use the test’s specimen type.',
    collectedAt: 'Collected at (optional)', collectedFuture: 'The collection time cannot be in the future.',
    receive: 'Record specimen receipt', received201: 'Specimen receipt recorded.',
    // processing
    startTitle: 'Start processing', startHint: 'Optional: entering a result also starts processing.',
    start: 'Start processing', started: 'Processing started.',
    // result
    resultTitle: 'Enter the result', correctTitle: 'Correct the result before validation',
    correct: 'Correct the result', correctHint: 'Only needed if the entered result is wrong. Corrections are recorded.',
    resultValue: 'Result value', resultValueHint: 'Number with its unit, or the text result.',
    resultFileUrl: 'Result file link (http or https)', resultNotesLabel: 'Lab notes',
    valueOrFile: 'Enter a result value or a result file link.', badUrl: 'Enter an http or https link.',
    saveResult: 'Save result', resultSaved: 'Result saved. It now awaits validation.',
    outOfRangeTitle: 'This result is outside the reference range',
    outOfRangeRange: (low: string, high: string, unit: string) => `Reference range: ${low}–${high} ${unit}`.trim(),
    acknowledge: 'I have checked this value and confirm it',
    saveConfirmed: 'Save the confirmed result',
    notSaved: 'Nothing was saved yet.',
    // validate
    validateTitle: 'Validate and release',
    validateBody: 'Validation is final: the result is released to the requesting doctor and cannot be changed afterwards.',
    confirmValidate: 'I have reviewed this result and want to release it',
    validate: 'Validate and release', validated201: 'Result validated and released to the doctor.',
    // report
    reportTitle: 'Printable report', openReport: 'Open report', print: 'Print', closeReport: 'Close report',
    reportFrame: 'Lab result report',
    // cancel
    cancelTitle: 'Cancel this request', cancelBody: 'Cancellation is final. The reason is recorded.',
    reason: 'Reason', cancel: 'Cancel request', cancelled201: 'Lab request cancelled.',
    confirmCancelTitle: 'Cancel this lab request?', confirmCancelBody: 'Cancellation is final: the request cannot be reopened, and the doctor must order the test again if it is still needed.',
    confirmCancel: 'Confirm cancellation', keepRequest: 'Keep the request',
    required: 'Required',
    // catalogue
    search: 'Search by name or code', showInactive: 'Show withdrawn tests',
    code: 'Code', name: 'Name', tat: 'Turnaround', minutes: (n: number) => `${n} min`, active: 'Active', withdrawn: 'Withdrawn',
    noTests: 'No test matches this search.',
    addTest: 'Add a test', editTest: 'Edit test', saveTest: 'Save test', testSaved: 'Test saved.',
    deactivate: 'Withdraw', confirmDeactivate: 'Confirm withdrawal', reactivate: 'Reactivate',
    deactivated: 'Test withdrawn. It can no longer be ordered.', reactivated: 'Test reactivated.',
    cancelEdit: 'Cancel',
    fields: {
      testCode: 'Code', testName: 'Name', specimenType: 'Specimen type', turnaroundTimeMinutes: 'Turnaround (minutes)',
      referenceRangeLow: 'Range low', referenceRangeHigh: 'Range high', referenceRangeUnit: 'Range unit',
    } as Record<string, string>,
    badCode: 'Use 1–20 letters, digits, - or _.', wholePositive: 'Enter a whole number of at least 1.', number: 'Enter a number.',
    unitNeeded: 'Give the unit when a range bound is set.', lowBelowHigh: 'The low bound must be below the high bound.',
    rangeNote: 'Requests already received keep the range they arrived with.',
    saving: 'Saving…',
  },
  fr: {
    eyebrow: 'Laboratoire',
    titles: { worklist: 'Liste de travail du laboratoire', catalogue: 'Catalogue des analyses' },
    intros: {
      worklist: 'Traitez les demandes de la réception du prélèvement à la publication du résultat. Les demandes STAT et urgentes passent en premier.',
      catalogue: 'Parcourez les analyses prescriptibles, avec leur prélèvement et leur intervalle de référence.',
    },
    back: 'Retour au laboratoire',
    privacy: 'Les demandes et résultats d’analyse sont des informations cliniques confidentielles. N’ouvrez que ce dont votre travail a besoin.',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous pour continuer.',
    requestFailed: (status: number) => `Le service du laboratoire n’a pas pu traiter la demande (HTTP ${status}).`,
    invalidResponse: 'Le service du laboratoire a renvoyé une réponse inattendue.',
    forbidden: 'Votre compte n’est pas autorisé à effectuer cette action de laboratoire.',
    unavailable: 'Le service du laboratoire est indisponible. Rien n’a été enregistré ; réessayez sous peu.',
    notAllowedStep: 'Cette étape n’est pas permise pour le statut actuel de la demande. Rechargez la demande et réessayez.',
    loading: 'Chargement…',
    status: 'Statut', urgency: 'Urgence', all: 'Toutes', activeOnly: 'Toutes sauf annulées',
    test: 'Analyse', patient: 'Patient', requested: 'Demandée le', received: 'Prélèvement reçu', open: 'Ouvrir',
    noRequests: 'Aucune demande ne correspond à ces filtres.',
    page: (page: number, pages: number) => `Page ${page} sur ${pages}`, previous: 'Précédente', nextPage: 'Suivante',
    statusLabels: {
      REQUESTED: 'Demandée', SPECIMEN_RECEIVED: 'Prélèvement reçu', IN_PROGRESS: 'En cours',
      RESULT_PENDING_VALIDATION: 'À valider', VALIDATED: 'Validée', AVAILABLE: 'Publiée', CANCELLED: 'Annulée',
    } as Record<string, string>,
    urgencyLabels: { STAT: 'Immédiate', URGENT: 'Urgente', ROUTINE: 'Routine' } as Record<string, string>,
    worklist: 'Liste de travail', request: 'Demande d’analyse',
    specimen: 'Prélèvement', collected: 'Prélevé le', range: 'Intervalle de référence', noRange: 'Pas d’intervalle numérique',
    orderNotes: 'Renseignements cliniques du médecin', none: '—',
    result: 'Résultat', resultFile: 'Fichier de résultat', labNotes: 'Notes du laboratoire', flag: 'Indicateur', enteredAt: 'Saisi le',
    validatedAt: 'Validé le', releasedAt: 'Publié le', validationNotes: 'Notes d’interprétation',
    cancelledAt: 'Annulée le', cancellationReason: 'Motif d’annulation',
    flags: { NORMAL: 'Normal', CRITICAL_LOW: 'Critique bas', CRITICAL_HIGH: 'Critique haut', NOT_APPLICABLE: 'Sans objet' } as Record<string, string>,
    nextStep: 'Étape suivante',
    identityTitle: 'Identité du patient', dateOfBirth: 'Date de naissance', sex: 'Sexe', recordNumber: 'Numéro de dossier médical',
    patientId: 'Identifiant patient', years: (n: number) => `${n} ans`,
    identityUnavailable: 'Les informations du patient n’ont pas pu être chargées. Vérifiez le prélèvement avec l’identifiant patient et le bon de demande.',
    identityCheck: 'J’ai vérifié l’étiquette du prélèvement avec le nom et la date de naissance de ce patient',
    identityNeeded: 'Confirmez d’abord la vérification de l’identité du patient.',
    identityCheckFallback: 'Informations patient indisponibles : j’ai vérifié l’étiquette du prélèvement avec l’identifiant patient et le bon de demande',
    identityLoading: 'Attendez le chargement de l’identité du patient avant d’enregistrer la réception.',
    resultChanged: 'Le résultat a été modifié par quelqu’un d’autre depuis son ouverture. Il a été rechargé : relisez-le avant d’enregistrer ou de publier.',
    versionMismatchTitle: 'Saisie des résultats suspendue',
    versionMismatch: 'Le service de laboratoire ne fonctionne pas avec la même version que cet écran : les résultats ne peuvent pas être enregistrés ni publiés en toute sécurité pour le moment. Vous pouvez toujours consulter la demande. Rechargez la page dans quelques minutes ; si le problème persiste, contactez l’administrateur du système.',
    receiveTitle: 'Réceptionner le prélèvement', receiveHint: 'L’heure de réception est enregistrée par le serveur.',
    specimenType: 'Type de prélèvement', specimenTypeHint: 'Laissez vide pour utiliser le prélèvement de l’analyse.',
    collectedAt: 'Prélevé le (facultatif)', collectedFuture: 'L’heure de prélèvement ne peut pas être dans le futur.',
    receive: 'Enregistrer la réception', received201: 'Réception du prélèvement enregistrée.',
    startTitle: 'Démarrer le traitement', startHint: 'Facultatif : la saisie d’un résultat démarre aussi le traitement.',
    start: 'Démarrer le traitement', started: 'Traitement démarré.',
    resultTitle: 'Saisir le résultat', correctTitle: 'Corriger le résultat avant validation',
    correct: 'Corriger le résultat', correctHint: 'Seulement si le résultat saisi est erroné. Les corrections sont tracées.',
    resultValue: 'Valeur du résultat', resultValueHint: 'Nombre avec son unité, ou résultat textuel.',
    resultFileUrl: 'Lien du fichier de résultat (http ou https)', resultNotesLabel: 'Notes du laboratoire',
    valueOrFile: 'Saisissez une valeur ou un lien de fichier de résultat.', badUrl: 'Saisissez un lien http ou https.',
    saveResult: 'Enregistrer le résultat', resultSaved: 'Résultat enregistré. Il attend maintenant sa validation.',
    outOfRangeTitle: 'Ce résultat est hors de l’intervalle de référence',
    outOfRangeRange: (low: string, high: string, unit: string) => `Intervalle de référence : ${low}–${high} ${unit}`.trim(),
    acknowledge: 'J’ai vérifié cette valeur et je la confirme',
    saveConfirmed: 'Enregistrer le résultat confirmé',
    notSaved: 'Rien n’a encore été enregistré.',
    validateTitle: 'Valider et publier',
    validateBody: 'La validation est définitive : le résultat est publié pour le médecin prescripteur et ne peut plus être modifié.',
    confirmValidate: 'J’ai relu ce résultat et je souhaite le publier',
    validate: 'Valider et publier', validated201: 'Résultat validé et publié pour le médecin.',
    reportTitle: 'Rapport imprimable', openReport: 'Ouvrir le rapport', print: 'Imprimer', closeReport: 'Fermer le rapport',
    reportFrame: 'Rapport de résultat',
    cancelTitle: 'Annuler cette demande', cancelBody: 'L’annulation est définitive. Le motif est enregistré.',
    reason: 'Motif', cancel: 'Annuler la demande', cancelled201: 'Demande d’analyse annulée.',
    confirmCancelTitle: 'Annuler cette demande d’analyse ?', confirmCancelBody: 'L’annulation est définitive : la demande ne peut pas être rouverte, et le médecin doit prescrire de nouveau l’analyse si elle reste nécessaire.',
    confirmCancel: 'Confirmer l’annulation', keepRequest: 'Garder la demande',
    required: 'Obligatoire',
    search: 'Rechercher par nom ou code', showInactive: 'Afficher les analyses retirées',
    code: 'Code', name: 'Nom', tat: 'Délai', minutes: (n: number) => `${n} min`, active: 'Active', withdrawn: 'Retirée',
    noTests: 'Aucune analyse ne correspond.',
    addTest: 'Ajouter une analyse', editTest: 'Modifier l’analyse', saveTest: 'Enregistrer l’analyse', testSaved: 'Analyse enregistrée.',
    deactivate: 'Retirer', confirmDeactivate: 'Confirmer le retrait', reactivate: 'Réactiver',
    deactivated: 'Analyse retirée. Elle ne peut plus être prescrite.', reactivated: 'Analyse réactivée.',
    cancelEdit: 'Annuler',
    fields: {
      testCode: 'Code', testName: 'Nom', specimenType: 'Type de prélèvement', turnaroundTimeMinutes: 'Délai (minutes)',
      referenceRangeLow: 'Borne basse', referenceRangeHigh: 'Borne haute', referenceRangeUnit: 'Unité',
    } as Record<string, string>,
    badCode: 'Utilisez 1 à 20 lettres, chiffres, - ou _.', wholePositive: 'Saisissez un nombre entier d’au moins 1.', number: 'Saisissez un nombre.',
    unitNeeded: 'Indiquez l’unité quand une borne est fixée.', lowBelowHigh: 'La borne basse doit être inférieure à la borne haute.',
    rangeNote: 'Les demandes déjà reçues conservent l’intervalle de leur arrivée.',
    saving: 'Enregistrement…',
  },
};
type Copy = (typeof copy)['en'];

/* ───────────────────────── Helpers ───────────────────────── */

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

function nowLocal() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function formatRange(low: number | null | undefined, high: number | null | undefined, unit: string | null | undefined, text: Copy) {
  if (low == null && high == null) return text.noRange;
  return `${low ?? '…'}–${high ?? '…'} ${unit ?? ''}`.trim();
}

interface PatientIdentity { name: string; dateOfBirth?: string; gender?: string; medicalRecordNumber?: string }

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
  const message = rule === 'SM-LAB-01' ? text.notAllowedStep
    : typeof error.message === 'string' && error.message.trim() ? error.message : fallback;
  return { status, code, message, fields };
}

class LaboratoryRequestError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(failure.message);
  }
}

function authHeaders(text: Copy, language: Language, accept: string) {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) throw new LaboratoryRequestError({ status: 401, code: 'ERR_UNAUTHENTICATED', message: text.noToken, fields: {} });
  return { Accept: accept, 'Accept-Language': language, Authorization: `Bearer ${token}` } as Record<string, string>;
}

async function send(path: string, init: RequestInit, text: Copy): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new LaboratoryRequestError({ status: 0, code: 'ERR_NETWORK', message: text.unavailable, fields: {} });
  }
}

export async function callLabApi<T>(
  path: string,
  text: Copy,
  language: Language,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers = authHeaders(text, language, 'application/json');
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await send(path, {
    method: options.method ?? 'GET', headers, signal: options.signal,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }, text);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new LaboratoryRequestError(readFailure(payload, response.status, text));
  if (!isRecord(payload) || payload.status !== 'success' || !('data' in payload)) {
    throw new LaboratoryRequestError({ status: response.status, code: 'ERR_INVALID_RESPONSE', message: text.invalidResponse, fields: {} });
  }
  return payload.data as T;
}

/** The printable report is server-rendered HTML (FR-LAB-05); errors still use the JSON envelope. */
async function fetchReport(labRequestId: string, text: Copy, language: Language): Promise<string> {
  const headers = authHeaders(text, language, 'text/html, application/json');
  const response = await send(`/api/v1/lab-requests/${encodeURIComponent(labRequestId)}/report`, { headers }, text);
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new LaboratoryRequestError(readFailure(payload, response.status, text));
  }
  return response.text();
}

/** 409 ERR_CONFLICT: the result changed after it was displayed (reviewed-revision precondition). */
const isResultConflict = (failure: ApiFailure) => failure.status === 409 && failure.code === 'ERR_CONFLICT';

function failureOf(error: unknown, text: Copy): ApiFailure {
  if (error instanceof LaboratoryRequestError) return error.failure;
  return { status: 0, code: '', message: text.invalidResponse, fields: {} };
}

function itemsOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  return isRecord(data) && Array.isArray(data.items) ? data.items : [];
}

function totalOf(data: unknown, fallback: number): number {
  if (isRecord(data) && isRecord(data.pagination) && typeof data.pagination.total === 'number') return data.pagination.total;
  if (isRecord(data) && typeof data.total === 'number') return data.total;
  return fallback;
}

function patientName(item: Record<string, unknown>): string {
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

/** Resolves display names for the patients on one worklist page (one lookup per distinct patient, cached). */
function usePatientNames(ids: string[], canRead: boolean, text: Copy, language: Language) {
  const [names, setNames] = useState<Record<string, string>>({});
  const key = ids.join(',');
  useEffect(() => {
    if (!canRead) return undefined;
    const missing = [...new Set(ids)].filter((id) => !(id in names));
    if (!missing.length) return undefined;
    const controller = new AbortController();
    Promise.all(missing.map((id) => callLabApi<unknown>(`/api/v1/PatientServices/${encodeURIComponent(id)}`, text, language, { signal: controller.signal })
      .then((data) => [id, isRecord(data) ? patientName(data) : ''] as const)
      .catch(() => [id, ''] as const)))
      .then((pairs) => { if (!controller.signal.aborted) setNames((current) => ({ ...current, ...Object.fromEntries(pairs) })); });
    return () => controller.abort();
    // `names` is read only to skip ids already resolved; re-running on every name update would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canRead, text, language]);
  return names;
}

/** The patient on one request (PatientService allows LABORATORY to read it): identity shown before specimen receipt. */
function usePatientIdentity(patientId: string, canRead: boolean, text: Copy, language: Language) {
  const [identity, setIdentity] = useState<PatientIdentity | null | 'failed'>(null);
  useEffect(() => {
    if (!canRead) { setIdentity('failed'); return undefined; }
    const controller = new AbortController();
    setIdentity(null);
    callLabApi<unknown>(`/api/v1/PatientServices/${encodeURIComponent(patientId)}`, text, language, { signal: controller.signal })
      .then((data) => {
        const name = isRecord(data) ? patientName(data) : '';
        if (!isRecord(data) || !name) { setIdentity('failed'); return; }
        const field = (key: string) => (typeof data[key] === 'string' && data[key] ? data[key] as string : undefined);
        setIdentity({ name, dateOfBirth: field('dateOfBirth'), gender: field('gender'), medicalRecordNumber: field('medicalRecordNumber') });
      })
      .catch(() => { if (!controller.signal.aborted) setIdentity('failed'); });
    return () => controller.abort();
  }, [patientId, canRead, text, language]);
  return identity;
}

function IdentityPanel({ text, language, patientId, identity }: {
  text: Copy; language: Language; patientId: string; identity: PatientIdentity | null | 'failed';
}) {
  return (
    <section className="patient-registration-section lab-identity" aria-label={text.identityTitle}>
      <h2>{text.identityTitle}</h2>
      {identity === null && <p className="admin-loading" role="status">{text.loading}</p>}
      {identity === 'failed' && <Alert kind="warning">{text.identityUnavailable}</Alert>}
      <dl className="maternity-facts">
        {identity && identity !== 'failed' && (
          <>
            <div><dt>{text.patient}</dt><dd><strong>{identity.name}</strong></dd></div>
            <div><dt>{text.dateOfBirth}</dt><dd>{formatBirth(identity.dateOfBirth, text, language)}</dd></div>
            <div><dt>{text.sex}</dt><dd>{identity.gender ?? '—'}</dd></div>
            <div><dt>{text.recordNumber}</dt><dd>{identity.medicalRecordNumber ?? '—'}</dd></div>
          </>
        )}
        <div className={identity && identity !== 'failed' ? '' : 'maternity-facts-wide'}><dt>{text.patientId}</dt><dd><code>{patientId}</code></dd></div>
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
  // Waiting states are amber, not red: red is kept for cancellation (and STAT), so a normal queue does not read as errors.
  const tone = status === 'AVAILABLE' || status === 'VALIDATED' ? 'active' : status === 'CANCELLED' ? 'deactivated' : 'pending';
  return <span className={`status-pill status-${tone}`}>{text.statusLabels[status] ?? status}</span>;
}

function UrgencyPill({ text, urgency }: { text: Copy; urgency: string }) {
  const tone = urgency === 'STAT' ? ' status-deactivated' : urgency === 'URGENT' ? ' status-pending' : '';
  return <span className={`status-pill lab-urgency-${urgency.toLowerCase()}${tone}`}>{text.urgencyLabels[urgency] ?? urgency}</span>;
}

/* ───────────────────────── Worklist ───────────────────────── */

function Worklist({ text, language, canReadPatients, initialStatus, onOpen }: {
  text: Copy; language: Language; canReadPatients: boolean; initialStatus: '' | Status; onOpen: (request: LabRequestSummary) => void;
}) {
  const [status, setStatus] = useState<'' | Status>(initialStatus);
  const [urgency, setUrgency] = useState<'' | Urgency>('');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ items: LabRequestSummary[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (status) params.set('status', status);
    if (urgency) params.set('urgency', urgency);
    callLabApi<unknown>(`/api/v1/lab-requests?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((item): item is LabRequestSummary => isRecord(item) && typeof item.labRequestId === 'string');
        setState({ items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [status, urgency, page, text, language]);

  const ids = useMemo(() => (state?.items ?? []).map((item) => item.patientId), [state]);
  const names = usePatientNames(ids, canReadPatients, text, language);
  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;

  return (
    <section className="patient-registration-section" aria-label={text.titles.worklist}>
      <div className="clinical-filters">
        <label>
          <span>{text.status}</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}>
            <option value="">{text.activeOnly}</option>
            {STATUSES.map((value) => <option key={value} value={value}>{text.statusLabels[value]}</option>)}
          </select>
        </label>
        <label>
          <span>{text.urgency}</span>
          <select value={urgency} onChange={(event) => { setUrgency(event.target.value as typeof urgency); setPage(1); }}>
            <option value="">{text.all}</option>
            {URGENCIES.map((value) => <option key={value} value={value}>{text.urgencyLabels[value]}</option>)}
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
                <tr><th>{text.urgency}</th><th>{text.test}</th><th>{text.patient}</th><th>{text.status}</th><th>{text.requested}</th><th /></tr>
              </thead>
              <tbody>
                {state.items.map((request) => (
                  <tr key={request.labRequestId}>
                    <td><UrgencyPill text={text} urgency={request.urgency} /></td>
                    <td><strong>{request.testName}</strong>{request.testCode ? <small className="clinical-cell-note">{request.testCode}</small> : null}</td>
                    <td>{names[request.patientId] ? <strong>{names[request.patientId]}</strong> : <code>{request.patientId}</code>}</td>
                    <td><StatusPill text={text} status={request.status} /></td>
                    <td>{formatDateTime(request.requestedAt, language)}</td>
                    <td>
                      <button type="button" className="button button-secondary"
                        onClick={() => onOpen(request)}>{text.open}</button>
                    </td>
                  </tr>
                ))}
                {!state.items.length && <tr><td colSpan={6} className="admin-empty">{text.noRequests}</td></tr>}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav className="admin-pagination" aria-label={text.page(page, pages)}>
              <span>{text.page(page, pages)}</span>
              <button type="button" className="button button-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>{text.previous}</button>
              <button type="button" className="button button-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>{text.nextPage}</button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

/* ───────────────────────── Request record ───────────────────────── */

/**
 * `progress` (receive, start processing) needs UPDATE_LAB_STATUS with ENTER_RESULT: laboratory-service lets an ADMIN
 * holding UPDATE_LAB_STATUS only cancel (T7–T9), so status rights alone do not show the forward steps.
 */
interface Can { status: boolean; progress: boolean; result: boolean; validate: boolean; report: boolean }

function RequestRecord({ text, language, labRequestId, patientId, canReadPatients, can }: {
  text: Copy; language: Language; labRequestId: string; patientId: string; canReadPatients: boolean; can: Can;
}) {
  const identity = usePatientIdentity(patientId, canReadPatients, text, language);
  const [request, setRequest] = useState<LabRequest | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState('');
  const [correcting, setCorrecting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    callLabApi<LabRequest>(`/api/v1/lab-requests/${encodeURIComponent(labRequestId)}`, text, language, { signal: controller.signal })
      .then((data) => setRequest(data))
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [labRequestId, refresh, text, language]);

  function changed(message: string) {
    setCorrecting(false);
    setConflict('');
    setNotice(message);
    setRefresh((value) => value + 1);
  }

  /** Someone else changed the result: reload it and make the user review it afresh (forms reset by key). */
  function reloadAfterConflict() {
    setCorrecting(false);
    setNotice('');
    setConflict(text.resultChanged);
    setRefresh((value) => value + 1);
  }

  if (error && !request) return <section className="patient-registration-section"><Alert kind="error">{error}</Alert></section>;
  if (!request) return <section className="patient-registration-section"><p className="admin-loading" role="status">{text.loading}</p></section>;

  const range = request.referenceRange ?? {};
  const hasResult = Boolean(request.resultValue || request.resultFileUrl);
  const released = request.status === 'AVAILABLE' || request.status === 'VALIDATED';
  const revisionAware = typeof request.resultRevision === 'number';

  return (
    <>
      <section className="patient-registration-section">
        <dl className="maternity-facts">
          <div><dt>{text.test}</dt><dd>{request.testName}{request.testCode ? <small> · {request.testCode}</small> : null}</dd></div>
          <div><dt>{text.status}</dt><dd><StatusPill text={text} status={request.status} /></dd></div>
          <div><dt>{text.urgency}</dt><dd><UrgencyPill text={text} urgency={request.urgency} /></dd></div>
          <div><dt>{text.requested}</dt><dd>{formatDateTime(request.requestedAt, language)}</dd></div>
          <div><dt>{text.range}</dt><dd>{formatRange(range.low, range.high, range.unit, text)}</dd></div>
          <div><dt>{text.specimen}</dt><dd>{request.specimenType || text.none}</dd></div>
          <div><dt>{text.collected}</dt><dd>{formatDateTime(request.specimenCollectedAt, language)}</dd></div>
          <div><dt>{text.received}</dt><dd>{formatDateTime(request.specimenReceivedAt, language)}</dd></div>
          {request.clinicalNotes && <div className="maternity-facts-wide"><dt>{text.orderNotes}</dt><dd>{request.clinicalNotes}</dd></div>}
          {request.status === 'CANCELLED' && (
            <div className="maternity-facts-wide"><dt>{text.cancellationReason}</dt><dd>{request.cancellationReason || text.none} · {formatDateTime(request.cancelledAt, language)}</dd></div>
          )}
        </dl>
        {notice && <Alert kind="success">{notice}</Alert>}
        {conflict && <Alert kind="warning">{conflict}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}
      </section>

      <IdentityPanel text={text} language={language} patientId={request.patientId} identity={identity} />

      {hasResult && (
        <section className="patient-registration-section">
          <h2>{text.result}</h2>
          <dl className="maternity-facts">
            {request.resultValue && <div><dt>{text.result}</dt><dd><strong>{request.resultValue}</strong></dd></div>}
            {request.resultFlag && <div><dt>{text.flag}</dt><dd><span className={`status-pill status-${request.resultFlag.startsWith('CRITICAL') ? 'deactivated' : 'active'}`}>{text.flags[request.resultFlag] ?? request.resultFlag}</span></dd></div>}
            <div><dt>{text.enteredAt}</dt><dd>{formatDateTime(request.resultEnteredAt, language)}</dd></div>
            {request.resultFileUrl && (
              <div className="maternity-facts-wide"><dt>{text.resultFile}</dt><dd><a href={request.resultFileUrl} target="_blank" rel="noopener noreferrer">{request.resultFileUrl}</a></dd></div>
            )}
            {request.resultNotes && <div className="maternity-facts-wide"><dt>{text.labNotes}</dt><dd>{request.resultNotes}</dd></div>}
            {released && <div><dt>{text.validatedAt}</dt><dd>{formatDateTime(request.validatedAt, language)}</dd></div>}
            {released && <div><dt>{text.releasedAt}</dt><dd>{formatDateTime(request.releasedAt, language)}</dd></div>}
            {request.validationNotes && <div className="maternity-facts-wide"><dt>{text.validationNotes}</dt><dd>{request.validationNotes}</dd></div>}
          </dl>
        </section>
      )}

          {request.status === 'REQUESTED' && can.progress && <ReceiveForm text={text} language={language} request={request} identity={identity} onDone={changed} />}
      {request.status === 'SPECIMEN_RECEIVED' && can.progress && <StartProcessing text={text} language={language} request={request} onDone={changed} />}
      {/* Result entry, correction and release send the revision the user reviewed. A service that does not report
          resultRevision (an older version, e.g. after a backend-only rollback) would reject it, so those steps pause
          instead of saving without the check. */}
      {!revisionAware && RESULT_OPEN.has(request.status) && (can.result || can.validate) && (
        <section className="patient-registration-section clinical-status-block" role="status">
          <h2>{text.versionMismatchTitle}</h2>
          <p className="patient-search-hint">{text.versionMismatch}</p>
        </section>
      )}
      {revisionAware && request.status === 'RESULT_PENDING_VALIDATION' && can.validate && <ValidateForm key={request.resultRevision ?? 0} text={text} language={language} request={request} onDone={changed} onConflict={reloadAfterConflict} />}
      {revisionAware && RESULT_OPEN.has(request.status) && can.result && (request.status !== 'RESULT_PENDING_VALIDATION' || correcting) && (
        <ResultForm key={`${request.status}-${request.resultRevision ?? 0}`} text={text} language={language} request={request} onDone={changed} onConflict={reloadAfterConflict}
          onClose={request.status === 'RESULT_PENDING_VALIDATION' ? () => setCorrecting(false) : undefined} />
      )}
      {revisionAware && request.status === 'RESULT_PENDING_VALIDATION' && can.result && !correcting && (
        <section className="patient-registration-section clinical-status-block">
          <h2>{text.correctTitle}</h2>
          <p className="patient-search-hint">{text.correctHint}</p>
          <div className="patient-registration-actions clinical-actions-left">
            <button type="button" className="button button-secondary" onClick={() => setCorrecting(true)}>{text.correct}</button>
          </div>
        </section>
      )}
      {request.status === 'AVAILABLE' && can.report && <ReportPanel text={text} language={language} request={request} />}
      {CANCELLABLE.has(request.status) && can.status && (
        <CancelForm text={text} language={language} labRequestId={request.labRequestId} onDone={changed} />
      )}
    </>
  );
}

function ReceiveForm({ text, language, request, identity, onDone }: {
  text: Copy; language: Language; request: LabRequest; identity: PatientIdentity | null | 'failed'; onDone: (message: string) => void;
}) {
  // The attestation matches the check actually possible: name and date of birth when the patient loaded, otherwise the
  // documented fallback (patient ID and request form). Receipt waits while the identity is still loading.
  const fallback = identity === 'failed';
  const loadingIdentity = identity === null;
  const [specimenType, setSpecimenType] = useState('');
  const [collectedAt, setCollectedAt] = useState('');
  const [localError, setLocalError] = useState('');
  const [identityChecked, setIdentityChecked] = useState(false);
  const [identityError, setIdentityError] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Wrong-patient specimens are a known lab safety risk: receipt needs an explicit label check.
    if (loadingIdentity) { setIdentityError(text.identityLoading); return; }
    if (!identityChecked) { setIdentityError(text.identityNeeded); return; }
    setIdentityError('');
    const body: Record<string, unknown> = { status: 'SPECIMEN_RECEIVED' };
    if (specimenType.trim()) body.specimenType = specimenType.trim();
    if (collectedAt) {
      const when = new Date(collectedAt);
      if (Number.isNaN(when.valueOf()) || when.getTime() > Date.now()) { setLocalError(text.collectedFuture); return; }
      body.specimenCollectedAt = when.toISOString();
    }
    setLocalError('');
    setSaving(true);
    setFailure(null);
    try {
      await callLabApi(`/api/v1/lab-requests/${encodeURIComponent(request.labRequestId)}/status`, text, language, { method: 'PUT', body });
      onDone(text.received201);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          <p className="eyebrow">{text.nextStep}</p>
          <h2>{text.receiveTitle}</h2>
          <p className="patient-search-hint">{text.receiveHint}</p>
          <div className="identity-form-grid patient-registration-grid">
            <label>
              <span>{text.specimenType}</span>
              <input autoComplete="off" maxLength={100} placeholder={request.specimenType ?? ''} value={specimenType}
                onChange={(event) => setSpecimenType(event.target.value)} />
              <small className="clinical-counter">{text.specimenTypeHint}</small>
              <FieldError message={failure?.fields.specimenType} />
            </label>
            <label>
              <span>{text.collectedAt}</span>
              <input type="datetime-local" max={nowLocal()} value={collectedAt} aria-invalid={Boolean(localError)}
                onChange={(event) => setCollectedAt(event.target.value)} />
              <FieldError message={localError || failure?.fields.specimenCollectedAt} />
            </label>
          </div>
          <label className="maternity-check clinical-check lab-identity-check">
            <input type="checkbox" checked={identityChecked} disabled={loadingIdentity} aria-invalid={Boolean(identityError)}
              onChange={(event) => { setIdentityChecked(event.target.checked); setIdentityError(''); }} />
            <span>{fallback ? text.identityCheckFallback : text.identityCheck}</span>
          </label>
          <FieldError message={identityError || (loadingIdentity ? text.identityLoading : undefined)} />
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={loadingIdentity}>{saving ? text.saving : text.receive}</button>
        </div>
      </fieldset>
    </form>
  );
}

function StartProcessing({ text, language, request, onDone }: {
  text: Copy; language: Language; request: LabRequest; onDone: (message: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function start() {
    setSaving(true);
    setFailure(null);
    try {
      await callLabApi(`/api/v1/lab-requests/${encodeURIComponent(request.labRequestId)}/status`, text, language, { method: 'PUT', body: { status: 'IN_PROGRESS' } });
      onDone(text.started);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="patient-registration-section clinical-status-block">
      <h2>{text.startTitle}</h2>
      <p className="patient-search-hint">{text.startHint}</p>
      {failure && <Alert kind="error">{failure.message}</Alert>}
      <div className="patient-registration-actions clinical-actions-left">
        <button type="button" className="button button-secondary" disabled={saving} onClick={start}>{saving ? text.saving : text.start}</button>
      </div>
    </section>
  );
}

/**
 * INT-LAB-03 with SRS-ERR-06: an out-of-range numeric value comes back as `saved: false` with a warning and nothing is
 * stored; the technician confirms and resubmits with `outOfRangeAcknowledged: true`. Any edit withdraws the confirmation.
 */
function ResultForm({ text, language, request, onDone, onConflict, onClose }: {
  text: Copy; language: Language; request: LabRequest; onDone: (message: string) => void; onConflict: () => void; onClose?: () => void;
}) {
  const correcting = request.status === 'RESULT_PENDING_VALIDATION';
  const [form, setForm] = useState({
    resultValue: correcting ? request.resultValue ?? '' : '',
    resultFileUrl: correcting ? request.resultFileUrl ?? '' : '',
    resultNotes: correcting ? request.resultNotes ?? '' : '',
  });
  const [warning, setWarning] = useState<OutOfRangeWarning | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [localError, setLocalError] = useState<{ form?: string; url?: string }>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  function update(field: keyof typeof form, value: string) {
    setForm({ ...form, [field]: value });
    setWarning(null);
    setAcknowledged(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = form.resultValue.trim();
    const url = form.resultFileUrl.trim();
    const next: typeof localError = {};
    if (!value && !url) next.form = text.valueOrFile;
    if (url && !/^https?:\/\/\S+$/i.test(url)) next.url = text.badUrl;
    setLocalError(next);
    if (Object.keys(next).length) return;
    if (warning && !acknowledged) return;
    const body: Record<string, unknown> = {};
    if (value) body.resultValue = value;
    if (url) body.resultFileUrl = url;
    if (form.resultNotes.trim()) body.resultNotes = form.resultNotes.trim();
    if (warning && acknowledged) body.outOfRangeAcknowledged = true;
    // The service saves only over the revision this form was opened on, so a stale form never overwrites a newer result.
    body.expectedResultRevision = request.resultRevision ?? 0;
    setSaving(true);
    setFailure(null);
    try {
      const data = await callLabApi<unknown>(`/api/v1/lab-requests/${encodeURIComponent(request.labRequestId)}/result`, text, language, { method: 'PUT', body });
      if (isRecord(data) && data.saved === false) {
        setWarning(data as unknown as OutOfRangeWarning);
        setAcknowledged(false);
        return;
      }
      setWarning(null);
      onDone(text.resultSaved);
    } catch (error) {
      const failed = failureOf(error, text);
      if (isResultConflict(failed)) onConflict();
      else setFailure(failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          {!correcting && <p className="eyebrow">{text.nextStep}</p>}
          <h2>{correcting ? text.correctTitle : text.resultTitle}</h2>
          {localError.form && <Alert kind="error">{localError.form}</Alert>}
          <div className="identity-form-grid patient-registration-grid">
            <label>
              <span>{text.resultValue}</span>
              <input autoComplete="off" maxLength={2000} value={form.resultValue} aria-invalid={Boolean(localError.form || failure?.fields.resultValue)}
                onChange={(event) => update('resultValue', event.target.value)} />
              <small className="clinical-counter">{text.resultValueHint}</small>
              <FieldError message={failure?.fields.resultValue} />
            </label>
            <label>
              <span>{text.resultFileUrl}</span>
              <input type="url" autoComplete="off" maxLength={500} value={form.resultFileUrl} aria-invalid={Boolean(localError.url || failure?.fields.resultFileUrl)}
                onChange={(event) => update('resultFileUrl', event.target.value)} />
              <FieldError message={localError.url || failure?.fields.resultFileUrl} />
            </label>
          </div>
          <label className="maternity-wide">
            <span>{text.resultNotesLabel}</span>
            <textarea rows={2} maxLength={1000} value={form.resultNotes} onChange={(event) => update('resultNotes', event.target.value)} />
          </label>
          {warning && (
            <div className="lab-out-of-range">
              <Alert kind="warning">
                <strong>{text.outOfRangeTitle}</strong>
                {warning.resultFlag && <> · {text.flags[warning.resultFlag] ?? warning.resultFlag}</>}
                <br />
                {text.outOfRangeRange(String(warning.refRangeLow ?? '…'), String(warning.refRangeHigh ?? '…'), warning.refRangeUnit ?? '')}
                <br />
                {text.notSaved}
              </Alert>
              <label className="maternity-check clinical-check">
                <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
                <span>{text.acknowledge}</span>
              </label>
            </div>
          )}
        </section>
        <div className="patient-registration-actions">
          {onClose && <button type="button" className="button button-secondary" onClick={onClose}>{text.cancelEdit}</button>}
          <button type="submit" className="button button-primary" disabled={Boolean(warning) && !acknowledged}>
            {saving ? text.saving : warning ? text.saveConfirmed : text.saveResult}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function ValidateForm({ text, language, request, onDone, onConflict }: {
  text: Copy; language: Language; request: LabRequest; onDone: (message: string) => void; onConflict: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed) return;
    setSaving(true);
    setFailure(null);
    try {
      await callLabApi(`/api/v1/lab-requests/${encodeURIComponent(request.labRequestId)}/validate`, text, language, {
        // Reviewed-revision precondition: only the result shown above can be released.
        method: 'PUT', body: { ...(notes.trim() ? { validationNotes: notes.trim() } : {}), expectedResultRevision: request.resultRevision ?? 0 },
      });
      onDone(text.validated201);
    } catch (error) {
      const failed = failureOf(error, text);
      if (isResultConflict(failed)) onConflict();
      else setFailure(failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section clinical-status-block">
          <p className="eyebrow">{text.nextStep}</p>
          <h2>{text.validateTitle}</h2>
          <p>{text.validateBody}</p>
          <label className="maternity-wide">
            <span>{text.validationNotes}</span>
            <textarea rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <label className="maternity-check clinical-check">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>{text.confirmValidate}</span>
          </label>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={!confirmed}>{saving ? text.saving : text.validate}</button>
        </div>
      </fieldset>
    </form>
  );
}

/**
 * The report is shown in a sandboxed frame without script permission, so markup from the service cannot run code with
 * this page's origin (and its session token). Same-origin is kept only so the Print button can call the frame's print().
 */
function ReportPanel({ text, language, request }: { text: Copy; language: Language; request: LabRequest }) {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  async function open() {
    setLoading(true);
    setFailure(null);
    try {
      setHtml(await fetchReport(request.labRequestId, text, language));
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="patient-registration-section clinical-status-block">
      <h2>{text.reportTitle}</h2>
      {failure && <Alert kind="error">{failure.message}</Alert>}
      <div className="clinical-row-actions clinical-actions-left">
        {html === null ? (
          <button type="button" className="button button-primary" disabled={loading} onClick={open}>{loading ? text.loading : text.openReport}</button>
        ) : (
          <>
            <button type="button" className="button button-primary" onClick={() => frame.current?.contentWindow?.print()}>{text.print}</button>
            <button type="button" className="button button-secondary" onClick={() => setHtml(null)}>{text.closeReport}</button>
          </>
        )}
      </div>
      {html !== null && (
        <iframe ref={frame} className="lab-report-frame" title={text.reportFrame} sandbox="allow-same-origin allow-modals" srcDoc={html} />
      )}
    </section>
  );
}

function CancelForm({ text, language, labRequestId, onDone }: {
  text: Copy; language: Language; labRequestId: string; onDone: (message: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  /** First submit asks for confirmation (cancellation is terminal); only "Confirm cancellation" sends it. */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) { setError(text.required); return; }
    setError('');
    setConfirming(true);
  }

  async function confirm() {
    setSaving(true);
    setFailure(null);
    try {
      await callLabApi(`/api/v1/lab-requests/${encodeURIComponent(labRequestId)}/status`, text, language, {
        method: 'PUT', body: { status: 'CANCELLED', cancellationReason: reason.trim() },
      });
      onDone(text.cancelled201);
    } catch (submitError) {
      setConfirming(false);
      setFailure(failureOf(submitError, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form lab-cancel" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          <h2>{text.cancelTitle}</h2>
          <p className="patient-search-hint">{text.cancelBody}</p>
          <label className="maternity-wide">
            <span>{text.reason} · {text.required}</span>
            <textarea rows={2} maxLength={500} value={reason} readOnly={confirming} aria-invalid={Boolean(error || failure?.fields.cancellationReason)}
              onChange={(event) => setReason(event.target.value)} />
            <FieldError message={error || failure?.fields.cancellationReason} />
          </label>
          {confirming && (
            <div className="lab-out-of-range" role="alertdialog" aria-label={text.confirmCancelTitle}>
              <Alert kind="warning"><strong>{text.confirmCancelTitle}</strong><br />{text.confirmCancelBody}</Alert>
            </div>
          )}
        </section>
        <div className="patient-registration-actions">
          {confirming ? (
            <>
              <button type="button" className="button button-secondary" onClick={() => setConfirming(false)}>{text.keepRequest}</button>
              <button type="button" className="button button-danger-quiet" onClick={confirm}>{saving ? text.saving : text.confirmCancel}</button>
            </>
          ) : (
            <button type="submit" className="button button-danger-quiet">{text.cancel}</button>
          )}
        </div>
      </fieldset>
    </form>
  );
}

/* ───────────────────────── Test catalogue ───────────────────────── */

type TestDraft = Record<'testCode' | 'testName' | 'specimenType' | 'turnaroundTimeMinutes' | 'referenceRangeLow' | 'referenceRangeHigh' | 'referenceRangeUnit', string>;
const DRAFT_FIELDS: Array<keyof TestDraft> = ['testCode', 'testName', 'specimenType', 'turnaroundTimeMinutes', 'referenceRangeLow', 'referenceRangeHigh', 'referenceRangeUnit'];
const emptyDraft = (): TestDraft => ({ testCode: '', testName: '', specimenType: '', turnaroundTimeMinutes: '', referenceRangeLow: '', referenceRangeHigh: '', referenceRangeUnit: '' });
const draftOf = (test: Test): TestDraft => ({
  testCode: test.testCode, testName: test.testName, specimenType: test.specimenType,
  turnaroundTimeMinutes: test.turnaroundTimeMinutes == null ? '' : String(test.turnaroundTimeMinutes),
  referenceRangeLow: test.referenceRangeLow == null ? '' : String(test.referenceRangeLow),
  referenceRangeHigh: test.referenceRangeHigh == null ? '' : String(test.referenceRangeHigh),
  referenceRangeUnit: test.referenceRangeUnit ?? '',
});

/** Mirrors TestCreate: code pattern, required fields, whole-number turnaround, unit with any bound, low < high. */
export function validateTestDraft(draft: TestDraft, text: Copy) {
  const errors: Partial<Record<keyof TestDraft, string>> = {};
  const toNumber = (raw: string) => (raw.trim() === '' ? null : Number(raw.trim().replace(',', '.')));
  if (!TEST_CODE.test(draft.testCode.trim())) errors.testCode = text.badCode;
  if (!draft.testName.trim()) errors.testName = text.required;
  if (!draft.specimenType.trim()) errors.specimenType = text.required;
  const tat = toNumber(draft.turnaroundTimeMinutes);
  if (tat !== null && (!Number.isInteger(tat) || tat < 1)) errors.turnaroundTimeMinutes = text.wholePositive;
  const low = toNumber(draft.referenceRangeLow);
  const high = toNumber(draft.referenceRangeHigh);
  if (low !== null && !Number.isFinite(low)) errors.referenceRangeLow = text.number;
  if (high !== null && !Number.isFinite(high)) errors.referenceRangeHigh = text.number;
  if ((low !== null || high !== null) && !draft.referenceRangeUnit.trim()) errors.referenceRangeUnit = text.unitNeeded;
  if (low !== null && high !== null && Number.isFinite(low) && Number.isFinite(high) && low >= high) errors.referenceRangeHigh = text.lowBelowHigh;
  const body = {
    testCode: draft.testCode.trim(), testName: draft.testName.trim(), specimenType: draft.specimenType.trim(),
    turnaroundTimeMinutes: tat, referenceRangeLow: low, referenceRangeHigh: high,
    referenceRangeUnit: draft.referenceRangeUnit.trim() || null,
  };
  return { errors, body };
}

function TestForm({ text, language, test, onSaved, onCancel }: {
  text: Copy; language: Language; test: Test | null; onSaved: (message: string) => void; onCancel: () => void;
}) {
  const [draft, setDraft] = useState<TestDraft>(test ? draftOf(test) : emptyDraft());
  const [errors, setErrors] = useState<Partial<Record<keyof TestDraft, string>>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = validateTestDraft(draft, text);
    setErrors(checked.errors);
    if (Object.keys(checked.errors).length) return;
    setSaving(true);
    setFailure(null);
    try {
      if (test) {
        // Send only what changed (TestUpdate needs at least one property).
        const original = validateTestDraft(draftOf(test), text).body as Record<string, unknown>;
        const changes = Object.fromEntries(Object.entries(checked.body).filter(([key, value]) => original[key] !== value));
        if (Object.keys(changes).length) {
          await callLabApi(`/api/v1/test-catalogue/${encodeURIComponent(test.testId)}`, text, language, { method: 'PUT', body: changes });
        }
      } else {
        const body = Object.fromEntries(Object.entries(checked.body).filter(([, value]) => value !== null));
        await callLabApi('/api/v1/test-catalogue', text, language, { method: 'POST', body });
      }
      onSaved(text.testSaved);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          <h2>{test ? text.editTest : text.addTest}</h2>
          <div className="identity-form-grid patient-registration-grid clinical-grid-4">
            {DRAFT_FIELDS.map((field) => (
              <label key={field}>
                <span>{text.fields[field]}{['testCode', 'testName', 'specimenType'].includes(field) ? ` · ${text.required}` : ''}</span>
                <input autoComplete="off" inputMode={field.startsWith('referenceRange') && field !== 'referenceRangeUnit' || field === 'turnaroundTimeMinutes' ? 'decimal' : undefined}
                  value={draft[field]} aria-invalid={Boolean(errors[field] || failure?.fields[field])}
                  onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
                <FieldError message={errors[field] ?? failure?.fields[field]} />
              </label>
            ))}
          </div>
          {test && <p className="patient-search-hint">{text.rangeNote}</p>}
        </section>
        <div className="patient-registration-actions">
          <button type="button" className="button button-secondary" onClick={onCancel}>{text.cancelEdit}</button>
          <button type="submit" className="button button-primary">{saving ? text.saving : text.saveTest}</button>
        </div>
      </fieldset>
    </form>
  );
}

function Catalogue({ text, language, canManage }: { text: Copy; language: Language; canManage: boolean }) {
  const [query, setQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState<{ items: Test[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Test | 'new' | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const debounced = useDebounced(query.trim());

  useEffect(() => { setPage(1); }, [debounced, showInactive]);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (debounced) params.set('search', debounced);
    // Without the filter the service lists active tests only; "show withdrawn" lists the withdrawn ones.
    if (showInactive) params.set('isActive', 'false');
    callLabApi<unknown>(`/api/v1/test-catalogue?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((item): item is Test => isRecord(item) && typeof item.testId === 'string');
        setState({ items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [debounced, showInactive, page, refresh, text, language]);

  async function setActive(test: Test, active: boolean) {
    setBusy(true);
    setError('');
    try {
      if (active) await callLabApi(`/api/v1/test-catalogue/${encodeURIComponent(test.testId)}`, text, language, { method: 'PUT', body: { isActive: true } });
      else await callLabApi(`/api/v1/test-catalogue/${encodeURIComponent(test.testId)}/deactivate`, text, language, { method: 'PUT' });
      setConfirming(null);
      setNotice(active ? text.reactivated : text.deactivated);
      setRefresh((value) => value + 1);
    } catch (changeError) {
      setError(failureOf(changeError, text).message);
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <TestForm text={text} language={language} test={editing === 'new' ? null : editing}
        onCancel={() => setEditing(null)}
        onSaved={(message) => { setEditing(null); setNotice(message); setRefresh((value) => value + 1); }} />
    );
  }

  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;
  return (
    <section className="patient-registration-section" aria-label={text.titles.catalogue}>
      <div className="maternity-section-heading">
        <h2>{text.titles.catalogue}</h2>
        {canManage && <button type="button" className="button button-primary" onClick={() => { setNotice(''); setEditing('new'); }}>{text.addTest}</button>}
      </div>
      <div className="clinical-filters">
        <label>
          <span>{text.search}</span>
          <input type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label className="maternity-check">
          <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} />
          <span>{text.showInactive}</span>
        </label>
      </div>
      {notice && <Alert kind="success">{notice}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      {!state && !error && <p className="admin-loading" role="status">{text.loading}</p>}
      {state && (
        <>
          <div className="admin-table-scroll">
            <table className="admin-users-table">
              <thead>
                <tr><th>{text.code}</th><th>{text.name}</th><th>{text.specimen}</th><th>{text.range}</th><th>{text.tat}</th><th>{text.status}</th>{canManage && <th />}</tr>
              </thead>
              <tbody>
                {state.items.map((test) => (
                  <tr key={test.testId}>
                    <td><strong>{test.testCode}</strong></td>
                    <td>{test.testName}</td>
                    <td>{test.specimenType}</td>
                    <td>{formatRange(test.referenceRangeLow, test.referenceRangeHigh, test.referenceRangeUnit, text)}</td>
                    <td>{test.turnaroundTimeMinutes ? text.minutes(test.turnaroundTimeMinutes) : '—'}</td>
                    <td><span className={`status-pill status-${test.isActive ? 'active' : 'deactivated'}`}>{test.isActive ? text.active : text.withdrawn}</span></td>
                    {canManage && (
                      <td className="clinical-row-actions">
                        <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setNotice(''); setEditing(test); }}>{text.editTest}</button>
                        {test.isActive ? (
                          confirming === test.testId ? (
                            <>
                              <button type="button" className="button button-danger-quiet" disabled={busy} onClick={() => setActive(test, false)}>{text.confirmDeactivate}</button>
                              <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirming(null)}>{text.cancelEdit}</button>
                            </>
                          ) : (
                            <button type="button" className="button button-secondary" disabled={busy} onClick={() => setConfirming(test.testId)}>{text.deactivate}</button>
                          )
                        ) : (
                          <button type="button" className="button button-secondary" disabled={busy} onClick={() => setActive(test, true)}>{text.reactivate}</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {!state.items.length && <tr><td colSpan={canManage ? 7 : 6} className="admin-empty">{text.noTests}</td></tr>}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav className="admin-pagination" aria-label={text.page(page, pages)}>
              <span>{text.page(page, pages)}</span>
              <button type="button" className="button button-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>{text.previous}</button>
              <button type="button" className="button button-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>{text.nextPage}</button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export function LaboratoryPage({ language, backTo, mode, status = '', permissions }: {
  language: Language; backTo: string; mode: LaboratoryMode; status?: '' | Status; permissions: string[];
}) {
  const text = copy[language];
  const has = (code: string) => permissions.includes(code);
  const can = {
    view: has(LABORATORY_PERMISSIONS.view),
    status: has(LABORATORY_PERMISSIONS.status),
    result: has(LABORATORY_PERMISSIONS.result),
    validate: has(LABORATORY_PERMISSIONS.validate),
    report: has(LABORATORY_PERMISSIONS.report),
    viewCatalogue: has(LABORATORY_PERMISSIONS.viewCatalogue),
    manageCatalogue: has(LABORATORY_PERMISSIONS.manageCatalogue),
    readPatients: has('get'),
  };
  const [selected, setSelected] = useState<{ id: string; patientId: string } | null>(null);

  return (
    <div className="portal-workspace patient-search-workspace patient-registration-workspace maternity-workspace clinical-workspace lab-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{text.titles[mode]}</h1>
          <p>{text.intros[mode]}</p>
        </div>
      </header>

      <section className="patient-registration-panel admin-panel" aria-label={text.titles[mode]}>
        {mode === 'worklist' && <p className="patient-search-privacy maternity-privacy">{text.privacy}</p>}

        {mode === 'worklist' && can.view && !selected && (
          <Worklist text={text} language={language} canReadPatients={can.readPatients} initialStatus={status}
            onOpen={(request) => setSelected({ id: request.labRequestId, patientId: request.patientId })} />
        )}
        {mode === 'worklist' && can.view && selected && (
          <>
            <nav className="maternity-crumbs">
              <button type="button" className="text-button" onClick={() => setSelected(null)}>← {text.worklist}</button>
            </nav>
            <RequestRecord key={selected.id} text={text} language={language} labRequestId={selected.id} patientId={selected.patientId}
              canReadPatients={can.readPatients}
              can={{ status: can.status, progress: can.status && can.result, result: can.result, validate: can.validate, report: can.report }} />
          </>
        )}
        {mode === 'catalogue' && (can.viewCatalogue || can.manageCatalogue) && (
          <Catalogue text={text} language={language} canManage={can.manageCatalogue} />
        )}
      </section>
    </div>
  );
}
