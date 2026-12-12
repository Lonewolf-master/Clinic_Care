import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ACCESS_TOKEN_KEY, API_BASE_URL } from './api';

/*
 * Clinical / EMR workspace (clinical-service, module M3): encounter list, opening an encounter, and the encounter record
 * with SOAP notes, vital signs, ICD-10 diagnoses, prescriptions, lab requests, referrals, finalise and admin unlock
 * (FR-CLN-01..09, INT-CLN-01..04). clinical-service enforces every rule and permission; this screen only mirrors them.
 */

type Language = 'en' | 'fr';
export type ClinicalMode = 'encounters' | 'open' | 'icd10' | 'unlock';
export type ClinicalSection = 'soap' | 'vitals' | 'diagnoses' | 'prescriptions' | 'labs' | 'referrals' | 'status';

/** Action codes signed into the identity token; clinical-service enforces the same codes on every request. */
export const CLINICAL_PERMISSIONS = {
  view: 'VIEW_ENCOUNTER',
  create: 'CREATE_ENCOUNTER',
  soap: 'WRITE_SOAP',
  vitals: 'RECORD_VITALS',
  diagnoses: 'MANAGE_DIAGNOSES',
  icd10: 'SEARCH_ICD10',
  prescribe: 'CREATE_PRESCRIPTION',
  lab: 'CREATE_LAB_REQUEST',
  referral: 'CREATE_REFERRAL',
  finalise: 'FINALISE_ENCOUNTER',
  unlock: 'UNLOCK_ENCOUNTER',
} as const;

const ENCOUNTER_TYPES = ['OPD', 'ANC', 'EMERGENCY', 'FOLLOW_UP', 'PROCEDURE'] as const;
const LAB_URGENCIES = ['ROUTINE', 'URGENT', 'STAT'] as const;
const REFERRAL_URGENCIES = ['ROUTINE', 'URGENT', 'EMERGENCY'] as const;
const SOAP_FIELDS = ['soapSubjective', 'soapObjective', 'soapAssessment', 'soapPlan'] as const;
const VITAL_FIELDS = [
  { key: 'temperature', min: 25, max: 45, integer: false },
  { key: 'bpSystolic', min: 40, max: 300, integer: true },
  { key: 'bpDiastolic', min: 20, max: 200, integer: true },
  { key: 'pulseRate', min: 20, max: 300, integer: true },
  { key: 'respiratoryRate', min: 4, max: 80, integer: true },
  { key: 'o2Saturation', min: 50, max: 100, integer: false },
  { key: 'weightKg', min: 0.3, max: 500, integer: false },
  { key: 'heightCm', min: 20, max: 260, integer: false },
] as const;
const SOAP_MAX = 4000;
const PAGE_SIZE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Same pattern clinical-service applies to DiagnosisInput.icd10Code. */
export const ICD10_CODE = /^[A-Za-z][0-9][0-9A-Za-z](\.[0-9A-Za-z]{1,4})?$/;
/** Finalising needs at least one ICD-10-format code in the assessment (BR-CLN-01); the service decides. */
export const ASSESSMENT_CODE = /\b[A-Za-z][0-9][0-9A-Za-z](\.[0-9A-Za-z]{1,4})?\b/;

type SoapField = (typeof SOAP_FIELDS)[number];
type VitalKey = (typeof VITAL_FIELDS)[number]['key'];
type EncounterType = (typeof ENCOUNTER_TYPES)[number];

interface Patient { patientId: string; name: string; clinicId?: string }
interface EncounterSummary {
  encounterId: string; patientId: string; doctorId: string; appointmentId?: string | null;
  encounterType: string; status: 'OPEN' | 'FINALIZED' | string; startedAt: string; finalizedAt?: string | null; updatedAt?: string;
}
type Soap = Partial<Record<SoapField, string | null>> & { updatedAt?: string | null };
type VitalSigns = Partial<Record<VitalKey, number | null>> & { vitalSignsId: string; bmi?: number | null; recordedAt: string };
interface Diagnosis { diagnosisId: string; icd10Code: string; icd10Description: string; isPrimary: boolean; recordedAt: string }
interface PrescriptionItem { drugId: string; drugName: string; dosage: string; frequency: string; duration: string; route: string; notes?: string | null }
interface Prescription { prescriptionId: string; prescribedAt: string; status: string; items: PrescriptionItem[] }
interface LabRequest {
  labRequestId: string; testId: string; testName: string; urgency: string; clinicalNotes?: string | null;
  status: string; requestedAt: string; resultAvailableAt?: string | null;
}
interface Referral { referralId: string; referredTo: string; reason: string; urgency: string; notes?: string | null; createdAt: string }
interface Encounter extends EncounterSummary {
  soap?: Soap | null; finalizedBy?: string | null; unlockedAt?: string | null;
  vitalSigns?: VitalSigns[]; diagnoses?: Diagnosis[]; prescriptions?: Prescription[]; labRequests?: LabRequest[]; referrals?: Referral[];
}
interface Icd10Entry { code: string; description: string }
interface PickOption { id: string; label: string; hint?: string }
interface ApiFailure { status: number; code: string; reason: string; message: string; fields: Record<string, string> }

const copy = {
  en: {
    eyebrow: 'Clinical management',
    titles: { encounters: 'Encounters', open: 'Open an encounter', icd10: 'Search ICD-10', unlock: 'Unlock a finalised encounter' },
    intros: {
      encounters: 'Find an encounter, then review or update its notes, vital signs, diagnoses and orders.',
      open: 'Find the registered patient, then start a consultation encounter.',
      icd10: 'Look up an ICD-10 code by code or by words in its title.',
      unlock: 'Reopen a finalised encounter for correction by its ID. The clinical record is not opened.',
    },
    back: 'Back to clinical management',
    privacy: 'Encounters hold confidential clinical information. Open only the records your current care requires.',
    noToken: 'Your access token is missing. Sign in again to continue.',
    requestFailed: (status: number) => `The clinical service could not complete the request (HTTP ${status}).`,
    invalidResponse: 'The clinical service returned an unexpected response.',
    forbidden: 'Your account is not allowed to perform this clinical action.',
    unavailable: 'The service is unavailable. Nothing was saved; try again shortly.',
    reasons: {
      PATIENT_NOT_ACTIVE: 'This patient is not active in the patient registry, so no encounter can be opened.',
      ENCOUNTER_FINALIZED: 'This encounter is finalised. It cannot change until an administrator unlocks it.',
      ASSESSMENT_MISSING_DIAGNOSIS: 'The assessment must contain at least one ICD-10 code (for example J18.9) before the encounter can be finalised.',
      UNKNOWN_LAB_TEST: 'This test is not in the laboratory catalogue.',
      LAB_TEST_INACTIVE: 'This test has been withdrawn from the laboratory catalogue.',
    } as Record<string, string>,
    loading: 'Loading…',
    // patient
    patientStep: 'Patient',
    searchLabel: 'Find the patient',
    searchPlaceholder: 'Name, ClinicCare ID, phone number or date of birth',
    search: 'Search', searching: 'Searching…',
    noMatches: 'No patient records matched this search.',
    resultsFor: (query: string, total: number) => `${total} record(s) for “${query}”`,
    select: 'Select',
    idLabel: 'Or enter the patient ID', useId: 'Use this ID', invalidId: 'Enter a valid ID (UUID).',
    selected: 'Selected patient', change: 'Change patient', clear: 'Show all patients',
    // list
    filterPatient: 'Patient', allPatients: 'All patients', choosePatient: 'Filter by patient',
    status: 'Status', allStatuses: 'All', type: 'Type', started: 'Started', patient: 'Patient',
    openEncounter: 'Open', newEncounter: 'Open a new encounter',
    noEncounters: 'No encounters match these filters.',
    page: (page: number, pages: number) => `Page ${page} of ${pages}`,
    previous: 'Previous', nextPage: 'Next',
    statusLabels: { OPEN: 'Open', FINALIZED: 'Finalised' } as Record<string, string>,
    typeLabels: { OPD: 'Outpatient', ANC: 'Antenatal', EMERGENCY: 'Emergency', FOLLOW_UP: 'Follow-up', PROCEDURE: 'Procedure' } as Record<string, string>,
    // open
    encounterType: 'Encounter type', appointmentId: 'Appointment ID (optional)',
    appointmentHint: 'Link the appointment this consultation belongs to. One encounter per appointment.',
    start: 'Start encounter', starting: 'Starting…', required: 'Required',
    // detail
    allEncounters: 'All encounters', encounter: 'Encounter',
    finalisedOn: 'Finalised', unlockedOn: 'Last unlocked', readOnly: 'This encounter is finalised and read-only.',
    sections: {
      soap: 'Notes (SOAP)', vitals: 'Vital signs', diagnoses: 'Diagnoses', prescriptions: 'Prescriptions',
      labs: 'Lab requests', referrals: 'Referrals', status: 'Finalise',
    } as Record<ClinicalSection, string>,
    unlockSection: 'Unlock',
    // soap
    soap: {
      soapSubjective: 'Subjective', soapObjective: 'Objective', soapAssessment: 'Assessment', soapPlan: 'Plan',
    } as Record<SoapField, string>,
    soapHint: 'Each section holds up to 4,000 characters. Clearing a section removes its text.',
    assessmentHint: 'Include at least one ICD-10 code in the assessment before finalising.',
    insertCodes: 'Insert diagnosis codes',
    saveNotes: 'Save notes', saving: 'Saving…', notesSaved: 'Notes saved.', noChanges: 'There are no changes to save.',
    lastSaved: 'Last saved', characters: (used: number) => `${used} / ${SOAP_MAX}`,
    tooLong: 'This section is longer than 4,000 characters.',
    // vitals
    vital: {
      temperature: 'Temperature (°C)', bpSystolic: 'Systolic BP (mmHg)', bpDiastolic: 'Diastolic BP (mmHg)',
      pulseRate: 'Pulse (bpm)', respiratoryRate: 'Respiratory rate (/min)', o2Saturation: 'SpO₂ (%)',
      weightKg: 'Weight (kg)', heightCm: 'Height (cm)',
    } as Record<VitalKey, string>,
    bmi: 'BMI', recorded: 'Recorded', noVitals: 'No vital signs recorded yet.',
    recordVitals: 'Record vital signs', vitalsSaved: 'Vital signs recorded.',
    atLeastOneVital: 'Enter at least one measurement.',
    range: (min: number, max: number) => `Enter a value from ${min} to ${max}.`,
    wholeNumber: 'Enter a whole number.',
    bpBoth: 'Enter both systolic and diastolic blood pressure.',
    bpOrder: 'Systolic must be higher than diastolic.',
    // diagnoses
    code: 'Code', description: 'Description', primary: 'Primary',
    noDiagnoses: 'No diagnosis recorded yet.',
    remove: 'Remove', confirmRemove: 'Confirm removal', cancel: 'Cancel', removed: 'Diagnosis removed.',
    addDiagnosis: 'Add a diagnosis', icdSearch: 'Search ICD-10 by code or title', icdPlaceholder: 'e.g. J18 or pneumonia',
    noIcd: 'No ICD-10 entry matched. You can still enter a code and its description.',
    use: 'Use', icdCode: 'ICD-10 code', icdDescription: 'Description',
    icdDescriptionHint: 'Required when the code is not in the clinic’s ICD-10 list.',
    makePrimary: 'Make this the primary diagnosis', addDiagnosisButton: 'Add diagnosis', diagnosisAdded: 'Diagnosis added.',
    invalidCode: 'Enter an ICD-10 code such as J18.9.',
    // prescriptions
    drug: 'Drug', drugId: 'Formulary drug ID', drugName: 'Drug name', dosage: 'Dosage', frequency: 'Frequency',
    duration: 'Duration', route: 'Route', notes: 'Notes', items: 'Items', prescribed: 'Prescribed',
    noPrescriptions: 'No prescription yet.',
    newPrescription: 'New prescription', addItem: 'Add another drug', removeItem: 'Remove this drug',
    findDrug: 'Find a drug in the formulary', drugPlaceholder: 'Generic or brand name',
    noDrugs: 'No drug matched.',
    formularyLocked: 'Your account cannot browse the pharmacy formulary, so enter the formulary drug ID and name as the pharmacy gives them.',
    prescribe: 'Create prescription', prescribed201: 'Prescription saved and queued for the pharmacy.',
    recordStatus: 'Clinical record status', dispensingNote: 'This is the status stored in the clinical record when the prescription was written. Dispensing is tracked by the pharmacy and is not shown here.',
    prescriptionFinal: 'Prescriptions cannot be edited once created; a correction is a new prescription.',
    duplicateDrug: 'Each drug can appear only once in a prescription.',
    prescriptionStatus: { PENDING: 'Pending', DISPENSED: 'Dispensed', PARTIALLY_DISPENSED: 'Partly dispensed', CANCELLED: 'Cancelled' } as Record<string, string>,
    // labs
    test: 'Test', urgency: 'Urgency', clinicalNotes: 'Clinical notes', requested: 'Requested', result: 'Result',
    resultAvailable: 'Available', resultPending: 'Pending',
    noLabs: 'No lab test requested yet.',
    newLab: 'Request a laboratory test', findTest: 'Find a test in the catalogue', testPlaceholder: 'Test name or code',
    noTests: 'No active test matched.', testId: 'Laboratory test ID',
    catalogueLocked: 'Your account cannot browse the laboratory catalogue, so enter the test ID.',
    chosen: 'Chosen', requestLab: 'Request test', labSaved: 'Lab request saved and queued for the laboratory. The result shows Pending until the laboratory validates it.',
    urgencyLabels: { ROUTINE: 'Routine', URGENT: 'Urgent', STAT: 'STAT', EMERGENCY: 'Emergency' } as Record<string, string>,
    // referrals
    referredTo: 'Referred to (facility or specialist)', reason: 'Reason', noReferrals: 'No referral yet.',
    newReferral: 'Refer the patient', refer: 'Create referral', referralSaved: 'Referral recorded.',
    // finalise / unlock
    finaliseTitle: 'Finalise the encounter',
    finaliseBody: 'Finalising closes the record. Nothing on it can change afterwards unless an administrator unlocks it.',
    finaliseCheck: 'The assessment contains an ICD-10 code.',
    finaliseMissing: 'The saved assessment has no ICD-10 code yet. Add one in the notes first.',
    confirmFinalise: 'I have reviewed this encounter and want to finalise it',
    finalise: 'Finalise encounter', finalising: 'Finalising…', finalised: 'Encounter finalised.',
    unlockTitle: 'Unlock the finalised encounter',
    unlockBody: 'Unlocking reopens the record for corrections. The reason is recorded in the audit log.',
    unlockReason: 'Reason for unlocking', unlock: 'Unlock encounter', unlocked: 'Encounter unlocked.',
    alreadyFinal: 'This encounter is already finalised.',
    notFinal: 'This encounter is open.',
    // icd10 page
    icdResults: (query: string, total: number) => `${total} match(es) for “${query}”`,
    encounterId: 'Encounter ID', unlockByIdHint: 'Ask the clinician for the encounter ID. Only a finalised encounter can be unlocked.',
    createdElsewhere: (name: string) => `An encounter was opened for ${name} while you moved on. It is saved; open it when you are ready.`,
    openIt: 'Open that encounter', dismiss: 'Dismiss',
  },
  fr: {
    eyebrow: 'Gestion clinique',
    titles: { encounters: 'Rencontres', open: 'Ouvrir une rencontre', icd10: 'Rechercher dans la CIM-10', unlock: 'Déverrouiller une rencontre clôturée' },
    intros: {
      encounters: 'Trouvez une rencontre, puis consultez ou complétez ses notes, constantes, diagnostics et prescriptions.',
      open: 'Recherchez le patient enregistré, puis démarrez une rencontre de consultation.',
      icd10: 'Recherchez un code CIM-10 par code ou par mots de son libellé.',
      unlock: 'Rouvrez une rencontre clôturée pour correction à partir de son identifiant. Le dossier clinique n’est pas ouvert.',
    },
    back: 'Retour à la gestion clinique',
    privacy: 'Les rencontres contiennent des informations cliniques confidentielles. N’ouvrez que les dossiers nécessaires aux soins en cours.',
    noToken: 'Votre jeton d’accès est absent. Reconnectez-vous pour continuer.',
    requestFailed: (status: number) => `Le service clinique n’a pas pu traiter la demande (HTTP ${status}).`,
    invalidResponse: 'Le service clinique a renvoyé une réponse inattendue.',
    forbidden: 'Votre compte n’est pas autorisé à effectuer cette action clinique.',
    unavailable: 'Le service est indisponible. Rien n’a été enregistré ; réessayez sous peu.',
    reasons: {
      PATIENT_NOT_ACTIVE: 'Ce patient n’est pas actif dans le registre des patients ; aucune rencontre ne peut être ouverte.',
      ENCOUNTER_FINALIZED: 'Cette rencontre est clôturée. Elle ne peut changer qu’après déverrouillage par un administrateur.',
      ASSESSMENT_MISSING_DIAGNOSIS: 'L’évaluation doit contenir au moins un code CIM-10 (par exemple J18.9) avant la clôture.',
      UNKNOWN_LAB_TEST: 'Cette analyse ne figure pas au catalogue du laboratoire.',
      LAB_TEST_INACTIVE: 'Cette analyse a été retirée du catalogue du laboratoire.',
    } as Record<string, string>,
    loading: 'Chargement…',
    patientStep: 'Patient',
    searchLabel: 'Rechercher le patient',
    searchPlaceholder: 'Nom, identifiant ClinicCare, téléphone ou date de naissance',
    search: 'Rechercher', searching: 'Recherche…',
    noMatches: 'Aucun dossier patient ne correspond à cette recherche.',
    resultsFor: (query: string, total: number) => `${total} dossier(s) pour « ${query} »`,
    select: 'Choisir',
    idLabel: 'Ou saisissez l’identifiant du patient', useId: 'Utiliser cet identifiant', invalidId: 'Saisissez un identifiant valide (UUID).',
    selected: 'Patient choisi', change: 'Changer de patient', clear: 'Afficher tous les patients',
    filterPatient: 'Patient', allPatients: 'Tous les patients', choosePatient: 'Filtrer par patient',
    status: 'Statut', allStatuses: 'Tous', type: 'Type', started: 'Début', patient: 'Patient',
    openEncounter: 'Ouvrir', newEncounter: 'Ouvrir une nouvelle rencontre',
    noEncounters: 'Aucune rencontre ne correspond à ces filtres.',
    page: (page: number, pages: number) => `Page ${page} sur ${pages}`,
    previous: 'Précédente', nextPage: 'Suivante',
    statusLabels: { OPEN: 'Ouverte', FINALIZED: 'Clôturée' } as Record<string, string>,
    typeLabels: { OPD: 'Consultation externe', ANC: 'Prénatale', EMERGENCY: 'Urgence', FOLLOW_UP: 'Suivi', PROCEDURE: 'Acte' } as Record<string, string>,
    encounterType: 'Type de rencontre', appointmentId: 'Identifiant du rendez-vous (facultatif)',
    appointmentHint: 'Reliez le rendez-vous de cette consultation. Une seule rencontre par rendez-vous.',
    start: 'Démarrer la rencontre', starting: 'Démarrage…', required: 'Obligatoire',
    allEncounters: 'Toutes les rencontres', encounter: 'Rencontre',
    finalisedOn: 'Clôturée', unlockedOn: 'Dernier déverrouillage', readOnly: 'Cette rencontre est clôturée et en lecture seule.',
    sections: {
      soap: 'Notes (SOAP)', vitals: 'Constantes', diagnoses: 'Diagnostics', prescriptions: 'Prescriptions',
      labs: 'Analyses', referrals: 'Orientations', status: 'Clôture',
    } as Record<ClinicalSection, string>,
    unlockSection: 'Déverrouillage',
    soap: {
      soapSubjective: 'Subjectif', soapObjective: 'Objectif', soapAssessment: 'Évaluation', soapPlan: 'Plan',
    } as Record<SoapField, string>,
    soapHint: 'Chaque section contient jusqu’à 4 000 caractères. Vider une section supprime son texte.',
    assessmentHint: 'Indiquez au moins un code CIM-10 dans l’évaluation avant la clôture.',
    insertCodes: 'Insérer les codes des diagnostics',
    saveNotes: 'Enregistrer les notes', saving: 'Enregistrement…', notesSaved: 'Notes enregistrées.', noChanges: 'Aucune modification à enregistrer.',
    lastSaved: 'Dernier enregistrement', characters: (used: number) => `${used} / ${SOAP_MAX}`,
    tooLong: 'Cette section dépasse 4 000 caractères.',
    vital: {
      temperature: 'Température (°C)', bpSystolic: 'TA systolique (mmHg)', bpDiastolic: 'TA diastolique (mmHg)',
      pulseRate: 'Pouls (bpm)', respiratoryRate: 'Fréquence respiratoire (/min)', o2Saturation: 'SpO₂ (%)',
      weightKg: 'Poids (kg)', heightCm: 'Taille (cm)',
    } as Record<VitalKey, string>,
    bmi: 'IMC', recorded: 'Saisi le', noVitals: 'Aucune constante saisie.',
    recordVitals: 'Consigner les constantes', vitalsSaved: 'Constantes consignées.',
    atLeastOneVital: 'Saisissez au moins une mesure.',
    range: (min: number, max: number) => `Saisissez une valeur entre ${min} et ${max}.`,
    wholeNumber: 'Saisissez un nombre entier.',
    bpBoth: 'Saisissez la tension systolique et diastolique.',
    bpOrder: 'La systolique doit être supérieure à la diastolique.',
    code: 'Code', description: 'Libellé', primary: 'Principal',
    noDiagnoses: 'Aucun diagnostic saisi.',
    remove: 'Retirer', confirmRemove: 'Confirmer le retrait', cancel: 'Annuler', removed: 'Diagnostic retiré.',
    addDiagnosis: 'Ajouter un diagnostic', icdSearch: 'Rechercher dans la CIM-10 par code ou libellé', icdPlaceholder: 'ex. J18 ou pneumonie',
    noIcd: 'Aucune entrée CIM-10 trouvée. Vous pouvez saisir un code et son libellé.',
    use: 'Utiliser', icdCode: 'Code CIM-10', icdDescription: 'Libellé',
    icdDescriptionHint: 'Obligatoire si le code ne figure pas dans la liste CIM-10 de la clinique.',
    makePrimary: 'En faire le diagnostic principal', addDiagnosisButton: 'Ajouter le diagnostic', diagnosisAdded: 'Diagnostic ajouté.',
    invalidCode: 'Saisissez un code CIM-10 tel que J18.9.',
    drug: 'Médicament', drugId: 'Identifiant formulaire du médicament', drugName: 'Nom du médicament', dosage: 'Posologie',
    frequency: 'Fréquence', duration: 'Durée', route: 'Voie', notes: 'Remarques', items: 'Lignes', prescribed: 'Prescrit le',
    noPrescriptions: 'Aucune prescription.',
    newPrescription: 'Nouvelle prescription', addItem: 'Ajouter un médicament', removeItem: 'Retirer ce médicament',
    findDrug: 'Rechercher un médicament au formulaire', drugPlaceholder: 'Nom générique ou commercial',
    noDrugs: 'Aucun médicament trouvé.',
    formularyLocked: 'Votre compte ne peut pas consulter le formulaire de la pharmacie ; saisissez l’identifiant et le nom fournis par la pharmacie.',
    prescribe: 'Créer la prescription', prescribed201: 'Prescription enregistrée et mise en file pour la pharmacie.',
    recordStatus: 'Statut du dossier clinique', dispensingNote: 'Il s’agit du statut enregistré dans le dossier clinique lors de la prescription. La délivrance est suivie par la pharmacie et n’apparaît pas ici.',
    prescriptionFinal: 'Une prescription ne peut plus être modifiée ; une correction est une nouvelle prescription.',
    duplicateDrug: 'Chaque médicament ne peut figurer qu’une fois par prescription.',
    prescriptionStatus: { PENDING: 'En attente', DISPENSED: 'Délivrée', PARTIALLY_DISPENSED: 'Partiellement délivrée', CANCELLED: 'Annulée' } as Record<string, string>,
    test: 'Analyse', urgency: 'Urgence', clinicalNotes: 'Renseignements cliniques', requested: 'Demandée le', result: 'Résultat',
    resultAvailable: 'Disponible', resultPending: 'En attente',
    noLabs: 'Aucune analyse demandée.',
    newLab: 'Demander une analyse', findTest: 'Rechercher une analyse au catalogue', testPlaceholder: 'Nom ou code de l’analyse',
    noTests: 'Aucune analyse active trouvée.', testId: 'Identifiant de l’analyse',
    catalogueLocked: 'Votre compte ne peut pas consulter le catalogue du laboratoire ; saisissez l’identifiant de l’analyse.',
    chosen: 'Choisie', requestLab: 'Demander l’analyse', labSaved: 'Demande d’analyse enregistrée et mise en file pour le laboratoire. Le résultat reste En attente jusqu’à sa validation.',
    urgencyLabels: { ROUTINE: 'Routine', URGENT: 'Urgente', STAT: 'Immédiate', EMERGENCY: 'Urgence vitale' } as Record<string, string>,
    referredTo: 'Orienté vers (établissement ou spécialiste)', reason: 'Motif', noReferrals: 'Aucune orientation.',
    newReferral: 'Orienter le patient', refer: 'Créer l’orientation', referralSaved: 'Orientation enregistrée.',
    finaliseTitle: 'Clôturer la rencontre',
    finaliseBody: 'La clôture ferme le dossier. Plus rien ne peut changer ensuite sauf déverrouillage par un administrateur.',
    finaliseCheck: 'L’évaluation contient un code CIM-10.',
    finaliseMissing: 'L’évaluation enregistrée ne contient pas encore de code CIM-10. Ajoutez-en un dans les notes.',
    confirmFinalise: 'J’ai relu cette rencontre et je souhaite la clôturer',
    finalise: 'Clôturer la rencontre', finalising: 'Clôture…', finalised: 'Rencontre clôturée.',
    unlockTitle: 'Déverrouiller la rencontre clôturée',
    unlockBody: 'Le déverrouillage rouvre le dossier pour correction. Le motif est consigné dans le journal d’audit.',
    unlockReason: 'Motif du déverrouillage', unlock: 'Déverrouiller la rencontre', unlocked: 'Rencontre déverrouillée.',
    alreadyFinal: 'Cette rencontre est déjà clôturée.',
    notFinal: 'Cette rencontre est ouverte.',
    icdResults: (query: string, total: number) => `${total} résultat(s) pour « ${query} »`,
    encounterId: 'Identifiant de la rencontre', unlockByIdHint: 'Demandez l’identifiant de la rencontre au clinicien. Seule une rencontre clôturée peut être déverrouillée.',
    createdElsewhere: (name: string) => `Une rencontre a été ouverte pour ${name} pendant que vous passiez à autre chose. Elle est enregistrée ; ouvrez-la quand vous le souhaitez.`,
    openIt: 'Ouvrir cette rencontre', dismiss: 'Fermer',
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

function readFailure(payload: unknown, status: number, text: Copy): ApiFailure {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : {};
  const fields: Record<string, string> = {};
  if (Array.isArray(error.fields)) {
    for (const field of error.fields) {
      if (isRecord(field) && typeof field.field === 'string' && typeof field.message === 'string') {
        fields[field.field.replace(/^items\.\d+\./, '')] = field.message;
      }
    }
  }
  const code = typeof error.code === 'string' ? error.code : '';
  const reason = isRecord(error.details) && typeof error.details.reason === 'string' ? error.details.reason : '';
  const fallback = status === 403 ? text.forbidden
    : status === 502 || status === 503 || status === 504 ? text.unavailable
      : text.requestFailed(status);
  const message = text.reasons[reason]
    ?? (typeof error.message === 'string' && error.message.trim() ? error.message : fallback);
  return { status, code, reason, message, fields };
}

class ClinicalRequestError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(failure.message);
  }
}

export async function callClinicalApi<T>(
  path: string,
  text: Copy,
  language: Language,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) throw new ClinicalRequestError({ status: 401, code: 'ERR_UNAUTHENTICATED', reason: '', message: text.noToken, fields: {} });
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': language,
    Authorization: `Bearer ${token}`,
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ClinicalRequestError({ status: 0, code: 'ERR_NETWORK', reason: '', message: text.unavailable, fields: {} });
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ClinicalRequestError(readFailure(payload, response.status, text));
  if (!isRecord(payload) || payload.status !== 'success' || !('data' in payload)) {
    throw new ClinicalRequestError({ status: response.status, code: 'ERR_INVALID_RESPONSE', reason: '', message: text.invalidResponse, fields: {} });
  }
  return payload.data as T;
}

function failureOf(error: unknown, text: Copy): ApiFailure {
  if (error instanceof ClinicalRequestError) return error.failure;
  return { status: 0, code: '', reason: '', message: text.invalidResponse, fields: {} };
}

/** `{ items: [...] }` (clinical, laboratory, pharmacy, patients) or a bare array. */
function itemsOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  return isRecord(data) && Array.isArray(data.items) ? data.items : [];
}

function totalOf(data: unknown, fallback: number): number {
  if (!isRecord(data)) return fallback;
  if (typeof data.total === 'number') return data.total;
  if (isRecord(data.pagination) && typeof data.pagination.total === 'number') return data.pagination.total;
  return fallback;
}

function patientName(item: Record<string, unknown>): string {
  if (typeof item.name === 'string' && item.name) return item.name;
  return [item.firstName, item.lastName].filter((part): part is string => typeof part === 'string' && part.length > 0).join(' ');
}

/** Debounced value for type-ahead lookups, so a search is not sent on every keystroke. */
function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/* ───────────────────────── Small components ───────────────────────── */

function Alert({ kind, children }: { kind: 'error' | 'success' | 'warning'; children: ReactNode }) {
  if (kind === 'warning') {
    return (
      <div className="attention-banner attention-banner-warning maternity-banner" role="status">
        <span className="attention-symbol" aria-hidden="true">!</span>
        <p>{children}</p>
      </div>
    );
  }
  return <p className={`identity-alert identity-alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</p>;
}

function FieldError({ message }: { message?: string }) {
  return message ? <small className="patient-field-error">{message}</small> : null;
}

function StatusPill({ text, status }: { text: Copy; status: string }) {
  const tone = status === 'OPEN' ? 'active' : 'inactive';
  return <span className={`status-pill status-${tone}`}>{text.statusLabels[status] ?? status}</span>;
}

/* ───────────────────────── Patient lookup ───────────────────────── */

function PatientPicker({ text, language, canSearch, onSelect }: {
  text: Copy; language: Language; canSearch: boolean; onSelect: (patient: Patient) => void;
}) {
  const [query, setQuery] = useState('');
  const [manualId, setManualId] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [results, setResults] = useState<{ query: string; total: number; items: Patient[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!submitted) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ q: submitted, page: '1', pageSize: '10' });
    callClinicalApi<unknown>(`/api/v1/PatientServices?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter(isRecord).flatMap((item) => (typeof item.patientId === 'string'
          ? [{ patientId: item.patientId, name: patientName(item) || item.patientId, clinicId: typeof item.clinicId === 'string' ? item.clinicId : undefined }]
          : []));
        setResults({ query: submitted, total: totalOf(data, items.length), items });
      })
      .catch((searchError) => { if (!controller.signal.aborted) setError(failureOf(searchError, text).message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [submitted, text, language]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    setResults(null);
    setSubmitted(query.trim());
  }

  function useManualId(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = manualId.trim();
    if (!UUID.test(id)) { setError(text.invalidId); return; }
    setError('');
    onSelect({ patientId: id, name: id });
  }

  return (
    <section className="patient-registration-section maternity-step" aria-label={text.patientStep}>
      <h2>{text.patientStep}</h2>
      {error && <Alert kind="error">{error}</Alert>}
      {canSearch && (
        <form className="patient-search-form maternity-inline-form" onSubmit={search}>
          <label htmlFor="clinical-patient-query">
            <span>{text.searchLabel}</span>
            <input id="clinical-patient-query" autoComplete="off" placeholder={text.searchPlaceholder}
              value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <button type="submit" className="button button-primary" disabled={loading || !query.trim()}>
            {loading ? text.searching : text.search}
          </button>
        </form>
      )}
      {results && (
        <>
          <p className="patient-search-hint" role="status">{text.resultsFor(results.query, results.total)}</p>
          <ul className="maternity-patient-results">
            {results.items.map((patient) => (
              <li key={patient.patientId}>
                <span>
                  <strong>{patient.name}</strong>
                  <small>{patient.clinicId ? `${patient.clinicId} · ` : ''}<code>{patient.patientId}</code></small>
                </span>
                <button type="button" className="button button-secondary" onClick={() => onSelect(patient)}>{text.select}</button>
              </li>
            ))}
            {!results.items.length && <li className="admin-empty">{text.noMatches}</li>}
          </ul>
        </>
      )}
      <form className="patient-search-form maternity-inline-form" onSubmit={useManualId}>
        <label htmlFor="clinical-patient-id">
          <span>{text.idLabel}</span>
          <input id="clinical-patient-id" autoComplete="off" placeholder="00000000-0000-4000-8000-000000000000"
            value={manualId} onChange={(event) => setManualId(event.target.value)} />
        </label>
        <button type="submit" className="button button-secondary" disabled={!manualId.trim()}>{text.useId}</button>
      </form>
    </section>
  );
}

function SelectedPatient({ text, patient, actionLabel, onChange }: {
  text: Copy; patient: Patient; actionLabel: string; onChange: () => void;
}) {
  return (
    <section className="patient-registration-section maternity-selected">
      <span>
        <small>{text.selected}</small>
        <strong>{patient.name}</strong>
        {patient.clinicId && <span>{patient.clinicId}</span>}
      </span>
      <button type="button" className="button button-secondary" onClick={onChange}>{actionLabel}</button>
    </section>
  );
}

/** Resolves display names for the patients on one page of encounters (one lookup per distinct patient, cached). */
function usePatientNames(ids: string[], canRead: boolean, text: Copy, language: Language) {
  const [names, setNames] = useState<Record<string, string>>({});
  const key = ids.join(',');
  useEffect(() => {
    if (!canRead) return undefined;
    const missing = [...new Set(ids)].filter((id) => !(id in names));
    if (!missing.length) return undefined;
    const controller = new AbortController();
    Promise.all(missing.map((id) => callClinicalApi<unknown>(`/api/v1/PatientServices/${encodeURIComponent(id)}`, text, language, { signal: controller.signal })
      .then((data) => [id, isRecord(data) ? patientName(data) : ''] as const)
      .catch(() => [id, ''] as const)))
      .then((pairs) => { if (!controller.signal.aborted) setNames((current) => ({ ...current, ...Object.fromEntries(pairs) })); });
    return () => controller.abort();
    // `names` is read only to skip ids already resolved; re-running on every name update would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canRead, text, language]);
  return names;
}

/* ───────────────────────── Encounter list ───────────────────────── */

function EncounterList({ text, language, canSearchPatients, canReadPatients, canCreate, onOpen, onCreate }: {
  text: Copy; language: Language; canSearchPatients: boolean; canReadPatients: boolean; canCreate: boolean;
  onOpen: (encounter: EncounterSummary, patient: Patient | null) => void; onCreate: () => void;
}) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [status, setStatus] = useState<'' | 'OPEN' | 'FINALIZED'>('');
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ items: EncounterSummary[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (patient) params.set('patientId', patient.patientId);
    if (status) params.set('status', status);
    callClinicalApi<unknown>(`/api/v1/encounters?${params}`, text, language, { signal: controller.signal })
      .then((data) => {
        const items = itemsOf(data).filter((item): item is EncounterSummary => isRecord(item) && typeof item.encounterId === 'string');
        setState({ items, total: totalOf(data, items.length) });
      })
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [patient, status, page, text, language]);

  const ids = useMemo(() => (patient ? [] : (state?.items ?? []).map((item) => item.patientId)), [patient, state]);
  const names = usePatientNames(ids, canReadPatients, text, language);
  const pages = state ? Math.max(1, Math.ceil(state.total / PAGE_SIZE)) : 1;
  const nameOf = (id: string) => (patient && patient.patientId === id ? patient.name : names[id]) || id;

  if (choosing) {
    return (
      <PatientPicker text={text} language={language} canSearch={canSearchPatients}
        onSelect={(selected) => { setPatient(selected); setChoosing(false); setPage(1); }} />
    );
  }

  return (
    <section className="patient-registration-section" aria-label={text.titles.encounters}>
      <div className="maternity-section-heading">
        <h2>{text.titles.encounters}</h2>
        {canCreate && <button type="button" className="button button-primary" onClick={onCreate}>{text.newEncounter}</button>}
      </div>
      <div className="clinical-filters">
        <div className="clinical-filter-patient">
          <span>{text.filterPatient}</span>
          {patient ? (
            <span className="clinical-filter-chip">
              <strong>{patient.name}</strong>
              <button type="button" className="text-button" onClick={() => { setPatient(null); setPage(1); }}>{text.clear}</button>
            </span>
          ) : (
            <button type="button" className="button button-secondary" onClick={() => setChoosing(true)}>{text.choosePatient}</button>
          )}
        </div>
        <label>
          <span>{text.status}</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}>
            <option value="">{text.allStatuses}</option>
            <option value="OPEN">{text.statusLabels.OPEN}</option>
            <option value="FINALIZED">{text.statusLabels.FINALIZED}</option>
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
                <tr><th>{text.started}</th><th>{text.patient}</th><th>{text.type}</th><th>{text.status}</th><th /></tr>
              </thead>
              <tbody>
                {state.items.map((encounter) => (
                  <tr key={encounter.encounterId}>
                    <td>{formatDateTime(encounter.startedAt, language)}</td>
                    <td><strong>{nameOf(encounter.patientId)}</strong></td>
                    <td>{text.typeLabels[encounter.encounterType] ?? encounter.encounterType}</td>
                    <td><StatusPill text={text} status={encounter.status} /></td>
                    <td>
                      <button type="button" className="button button-secondary"
                        onClick={() => onOpen(encounter, { patientId: encounter.patientId, name: nameOf(encounter.patientId) })}>
                        {text.openEncounter}
                      </button>
                    </td>
                  </tr>
                ))}
                {!state.items.length && <tr><td colSpan={5} className="admin-empty">{text.noEncounters}</td></tr>}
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

/* ───────────────────────── Open an encounter ───────────────────────── */

/**
 * `onCreated` opens the new record; `onCreatedAfterLeaving` only announces it. Which one runs depends on whether this
 * form instance is still on screen when the request completes: leaving it (another patient, the list, or a new form
 * for the same patient) unmounts it, so a late completion can never take over the form the clinician moved on to.
 */
function OpenEncounterForm({ text, language, patient, onCreated, onCreatedAfterLeaving }: {
  text: Copy; language: Language; patient: Patient;
  onCreated: (encounter: EncounterSummary, forPatient: Patient) => void;
  onCreatedAfterLeaving: (encounter: EncounterSummary, forPatient: Patient) => void;
}) {
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => { onScreen.current = false; };
  }, []);
  const [encounterType, setEncounterType] = useState<EncounterType>('OPD');
  const [appointmentId, setAppointmentId] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [localError, setLocalError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const appointment = appointmentId.trim();
    if (appointment && !UUID.test(appointment)) { setLocalError(text.invalidId); return; }
    setLocalError('');
    setSaving(true);
    setFailure(null);
    try {
      const created = await callClinicalApi<EncounterSummary>('/api/v1/encounters', text, language, {
        method: 'POST',
        body: { patientId: patient.patientId, encounterType, appointmentId: appointment || null },
      });
      if (onScreen.current) onCreated(created, patient);
      else onCreatedAfterLeaving(created, patient);
    } catch (error) {
      if (onScreen.current) setFailure(failureOf(error, text));
    } finally {
      if (onScreen.current) setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          <h2>{text.titles.open}</h2>
          <div className="identity-form-grid patient-registration-grid">
            <label>
              <span>{text.encounterType} · {text.required}</span>
              <select value={encounterType} onChange={(event) => setEncounterType(event.target.value as EncounterType)}>
                {ENCOUNTER_TYPES.map((type) => <option key={type} value={type}>{text.typeLabels[type]}</option>)}
              </select>
              <FieldError message={failure?.fields.encounterType} />
            </label>
            <label>
              <span>{text.appointmentId}</span>
              <input autoComplete="off" value={appointmentId} aria-invalid={Boolean(localError || failure?.fields.appointmentId)}
                onChange={(event) => setAppointmentId(event.target.value)} />
              <FieldError message={localError || failure?.fields.appointmentId} />
            </label>
          </div>
          <p className="patient-search-hint">{text.appointmentHint}</p>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary">{saving ? text.starting : text.start}</button>
        </div>
      </fieldset>
    </form>
  );
}

/* ───────────────────────── Encounter record ───────────────────────── */

interface Can {
  soap: boolean; vitals: boolean; diagnoses: boolean; icd10: boolean; prescribe: boolean; lab: boolean;
  referral: boolean; finalise: boolean; unlock: boolean; formulary: boolean; catalogue: boolean;
}

function EncounterRecord({ text, language, encounterId, patient, can, initialSection }: {
  text: Copy; language: Language; encounterId: string; patient: Patient | null; can: Can; initialSection: ClinicalSection;
}) {
  const [encounter, setEncounter] = useState<Encounter | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [section, setSection] = useState<ClinicalSection>(initialSection);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    callClinicalApi<Encounter>(`/api/v1/encounters/${encodeURIComponent(encounterId)}`, text, language, { signal: controller.signal })
      .then((data) => setEncounter(data))
      .catch((loadError) => { if (!controller.signal.aborted) setError(failureOf(loadError, text).message); });
    return () => controller.abort();
  }, [encounterId, refresh, text, language]);

  function changed(message: string) {
    setNotice(message);
    setRefresh((value) => value + 1);
  }

  if (error && !encounter) return <section className="patient-registration-section"><Alert kind="error">{error}</Alert></section>;
  if (!encounter) return <section className="patient-registration-section"><p className="admin-loading" role="status">{text.loading}</p></section>;

  const open = encounter.status === 'OPEN';
  const statusLabel = can.unlock && !can.finalise ? text.unlockSection : text.sections.status;
  const sections: ClinicalSection[] = ['soap', 'vitals', 'diagnoses', 'prescriptions', 'labs', 'referrals', 'status'];
  const counts: Partial<Record<ClinicalSection, number>> = {
    vitals: encounter.vitalSigns?.length ?? 0,
    diagnoses: encounter.diagnoses?.length ?? 0,
    prescriptions: encounter.prescriptions?.length ?? 0,
    labs: encounter.labRequests?.length ?? 0,
    referrals: encounter.referrals?.length ?? 0,
  };

  return (
    <>
      <section className="patient-registration-section">
        <dl className="maternity-facts">
          <div><dt>{text.patient}</dt><dd>{patient?.name ?? encounter.patientId}</dd></div>
          <div><dt>{text.type}</dt><dd>{text.typeLabels[encounter.encounterType] ?? encounter.encounterType}</dd></div>
          <div><dt>{text.status}</dt><dd><StatusPill text={text} status={encounter.status} /></dd></div>
          <div><dt>{text.started}</dt><dd>{formatDateTime(encounter.startedAt, language)}</dd></div>
          {encounter.finalizedAt && <div><dt>{text.finalisedOn}</dt><dd>{formatDateTime(encounter.finalizedAt, language)}</dd></div>}
          {encounter.unlockedAt && <div><dt>{text.unlockedOn}</dt><dd>{formatDateTime(encounter.unlockedAt, language)}</dd></div>}
        </dl>
        {!open && <Alert kind="warning">{text.readOnly}</Alert>}
        {notice && <Alert kind="success">{notice}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}
      </section>

      <nav className="clinical-tabs" role="tablist" aria-label={text.encounter}>
        {sections.map((item) => (
          <button key={item} type="button" role="tab" aria-selected={section === item}
            className={`clinical-tab${section === item ? ' clinical-tab-active' : ''}`}
            onClick={() => { setSection(item); setNotice(''); }}>
            {item === 'status' ? statusLabel : text.sections[item]}
            {counts[item] ? <span className="clinical-tab-count">{counts[item]}</span> : null}
          </button>
        ))}
      </nav>

      <div role="tabpanel">
        {section === 'soap' && (
          <SoapPanel text={text} language={language} encounter={encounter} editable={open && can.soap} onSaved={() => changed(text.notesSaved)} />
        )}
        {section === 'vitals' && (
          <VitalsPanel text={text} language={language} encounter={encounter} editable={open && can.vitals} onSaved={() => changed(text.vitalsSaved)} />
        )}
        {section === 'diagnoses' && (
          <DiagnosesPanel text={text} language={language} encounter={encounter} editable={open && can.diagnoses}
            canSearch={can.icd10} onChanged={changed} />
        )}
        {section === 'prescriptions' && (
          <PrescriptionsPanel text={text} language={language} encounter={encounter} editable={open && can.prescribe}
            canBrowse={can.formulary} onSaved={() => changed(text.prescribed201)} />
        )}
        {section === 'labs' && (
          <LabsPanel text={text} language={language} encounter={encounter} editable={open && can.lab}
            canBrowse={can.catalogue} onSaved={() => changed(text.labSaved)} />
        )}
        {section === 'referrals' && (
          <ReferralsPanel text={text} language={language} encounter={encounter} editable={open && can.referral}
            onSaved={() => changed(text.referralSaved)} />
        )}
        {section === 'status' && (
          <StatusPanel text={text} language={language} encounter={encounter} can={can} onChanged={changed} />
        )}
      </div>
    </>
  );
}

/* ───────────────────────── SOAP ───────────────────────── */

function SoapPanel({ text, language, encounter, editable, onSaved }: {
  text: Copy; language: Language; encounter: Encounter; editable: boolean; onSaved: () => void;
}) {
  const stored = useMemo(() => Object.fromEntries(SOAP_FIELDS.map((field) => [field, encounter.soap?.[field] ?? ''])) as Record<SoapField, string>,
    [encounter.soap]);
  const [draft, setDraft] = useState(stored);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [info, setInfo] = useState('');

  useEffect(() => { setDraft(stored); }, [stored]);

  const changedFields = SOAP_FIELDS.filter((field) => draft[field] !== stored[field]);
  const tooLong = SOAP_FIELDS.some((field) => draft[field].length > SOAP_MAX);
  const codes = (encounter.diagnoses ?? []).map((diagnosis) => `${diagnosis.icd10Code} ${diagnosis.icd10Description}`);

  function insertCodes() {
    const missing = codes.filter((line) => !draft.soapAssessment.includes(line.split(' ')[0]));
    if (!missing.length) return;
    const joined = [draft.soapAssessment.trim(), ...missing].filter(Boolean).join('\n');
    setDraft({ ...draft, soapAssessment: joined });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changedFields.length) { setInfo(text.noChanges); return; }
    if (tooLong) return;
    setSaving(true);
    setFailure(null);
    setInfo('');
    const body = Object.fromEntries(changedFields.map((field) => [field, draft[field].trim() ? draft[field] : null]));
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/soap`, text, language, { method: 'PUT', body });
      onSaved();
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  if (!editable) {
    return (
      <section className="patient-registration-section">
        <h2>{text.sections.soap}</h2>
        <dl className="clinical-soap-read">
          {SOAP_FIELDS.map((field) => (
            <div key={field}><dt>{text.soap[field]}</dt><dd>{stored[field] || '—'}</dd></div>
          ))}
        </dl>
      </section>
    );
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          <h2>{text.sections.soap}</h2>
          <p className="patient-search-hint">{text.soapHint}</p>
          {SOAP_FIELDS.map((field) => (
            <div key={field} className="maternity-wide">
              <label htmlFor={`clinical-${field}`}><span>{text.soap[field]}</span></label>
              <textarea id={`clinical-${field}`} rows={field === 'soapAssessment' || field === 'soapPlan' ? 4 : 3} value={draft[field]}
                aria-invalid={draft[field].length > SOAP_MAX || Boolean(failure?.fields[field])}
                onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
              <small className={draft[field].length > SOAP_MAX ? 'patient-field-error' : 'clinical-counter'}>
                {draft[field].length > SOAP_MAX ? text.tooLong : text.characters(draft[field].length)}
              </small>
              <FieldError message={failure?.fields[field]} />
              {field === 'soapAssessment' && (
                <span className="clinical-inline-hint">
                  {text.assessmentHint}
                  {codes.length > 0 && <button type="button" className="text-button" onClick={insertCodes}>{text.insertCodes}</button>}
                </span>
              )}
            </div>
          ))}
          {encounter.soap?.updatedAt && <p className="patient-search-hint">{text.lastSaved}: {formatDateTime(encounter.soap.updatedAt, language)}</p>}
          {info && <Alert kind="warning">{info}</Alert>}
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary" disabled={tooLong}>{saving ? text.saving : text.saveNotes}</button>
        </div>
      </fieldset>
    </form>
  );
}

/* ───────────────────────── Vital signs ───────────────────────── */

export function validateVitals(values: Record<VitalKey, string>, text: Copy): { body: Partial<Record<VitalKey, number>>; errors: Partial<Record<VitalKey | 'form', string>> } {
  const body: Partial<Record<VitalKey, number>> = {};
  const errors: Partial<Record<VitalKey | 'form', string>> = {};
  for (const field of VITAL_FIELDS) {
    const raw = values[field.key].trim().replace(',', '.');
    if (!raw) continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) errors[field.key] = text.range(field.min, field.max);
    else if (field.integer && !Number.isInteger(value)) errors[field.key] = text.wholeNumber;
    else if (value < field.min || value > field.max) errors[field.key] = text.range(field.min, field.max);
    else body[field.key] = value;
  }
  const hasSystolic = values.bpSystolic.trim() !== '';
  const hasDiastolic = values.bpDiastolic.trim() !== '';
  if (hasSystolic !== hasDiastolic) errors[hasSystolic ? 'bpDiastolic' : 'bpSystolic'] = text.bpBoth;
  else if (body.bpSystolic !== undefined && body.bpDiastolic !== undefined && body.bpSystolic <= body.bpDiastolic) errors.bpSystolic = text.bpOrder;
  if (!Object.keys(body).length && !Object.keys(errors).length) errors.form = text.atLeastOneVital;
  return { body, errors };
}

const emptyVitals = () => Object.fromEntries(VITAL_FIELDS.map((field) => [field.key, ''])) as Record<VitalKey, string>;

function VitalsPanel({ text, language, encounter, editable, onSaved }: {
  text: Copy; language: Language; encounter: Encounter; editable: boolean; onSaved: () => void;
}) {
  const [values, setValues] = useState(emptyVitals);
  const [errors, setErrors] = useState<Partial<Record<VitalKey | 'form', string>>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const rows = encounter.vitalSigns ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const checked = validateVitals(values, text);
    setErrors(checked.errors);
    if (Object.keys(checked.errors).length) return;
    setSaving(true);
    setFailure(null);
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/vitals`, text, language, { method: 'POST', body: checked.body });
      setValues(emptyVitals());
      onSaved();
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  const show = (value: number | null | undefined) => (value === null || value === undefined ? '—' : String(value));
  return (
    <>
      <section className="patient-registration-section">
        <h2>{text.sections.vitals}</h2>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead>
              <tr>
                <th>{text.recorded}</th><th>{text.vital.temperature}</th><th>BP</th><th>{text.vital.pulseRate}</th>
                <th>{text.vital.respiratoryRate}</th><th>{text.vital.o2Saturation}</th><th>{text.vital.weightKg}</th>
                <th>{text.vital.heightCm}</th><th>{text.bmi}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.vitalSignsId}>
                  <td>{formatDateTime(row.recordedAt, language)}</td>
                  <td>{show(row.temperature)}</td>
                  <td>{row.bpSystolic != null && row.bpDiastolic != null ? `${row.bpSystolic}/${row.bpDiastolic}` : '—'}</td>
                  <td>{show(row.pulseRate)}</td><td>{show(row.respiratoryRate)}</td><td>{show(row.o2Saturation)}</td>
                  <td>{show(row.weightKg)}</td><td>{show(row.heightCm)}</td>
                  <td>{row.bmi == null ? '—' : row.bmi.toFixed(1)}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={9} className="admin-empty">{text.noVitals}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {editable && (
        <form className="patient-registration-form" onSubmit={submit} noValidate>
          {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
          <fieldset className="maternity-fieldset" disabled={saving}>
            <section className="patient-registration-section">
              <h2>{text.recordVitals}</h2>
              {errors.form && <Alert kind="error">{errors.form}</Alert>}
              <div className="identity-form-grid patient-registration-grid clinical-grid-4">
                {VITAL_FIELDS.map((field) => (
                  <label key={field.key}>
                    <span>{text.vital[field.key]}</span>
                    <input inputMode="decimal" value={values[field.key]} aria-invalid={Boolean(errors[field.key] || failure?.fields[field.key])}
                      onChange={(event) => setValues({ ...values, [field.key]: event.target.value })} />
                    <FieldError message={errors[field.key] ?? failure?.fields[field.key]} />
                  </label>
                ))}
              </div>
            </section>
            <div className="patient-registration-actions">
              <button type="submit" className="button button-primary">{saving ? text.saving : text.recordVitals}</button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}

/* ───────────────────────── Diagnoses ───────────────────────── */

function useIcd10Search(query: string, enabled: boolean, text: Copy, language: Language) {
  const debounced = useDebounced(query.trim());
  const [state, setState] = useState<{ query: string; items: Icd10Entry[] } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled || !debounced) { setState(null); return undefined; }
    const controller = new AbortController();
    setError('');
    const params = new URLSearchParams({ q: debounced, limit: '10' });
    callClinicalApi<unknown>(`/api/v1/icd10/search?${params}`, text, language, { signal: controller.signal })
      .then((data) => setState({
        query: debounced,
        items: itemsOf(data).filter((item): item is Icd10Entry => isRecord(item) && typeof item.code === 'string' && typeof item.description === 'string'),
      }))
      .catch((searchError) => { if (!controller.signal.aborted) setError(failureOf(searchError, text).message); });
    return () => controller.abort();
  }, [debounced, enabled, text, language]);
  return { state, error, pending: enabled && query.trim() !== '' && (!state || state.query !== query.trim()) };
}

function DiagnosesPanel({ text, language, encounter, editable, canSearch, onChanged }: {
  text: Copy; language: Language; encounter: Encounter; editable: boolean; canSearch: boolean; onChanged: (message: string) => void;
}) {
  const rows = encounter.diagnoses ?? [];
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [query, setQuery] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isPrimary, setIsPrimary] = useState(rows.length === 0);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [codeError, setCodeError] = useState('');
  const search = useIcd10Search(query, editable && canSearch, text, language);

  useEffect(() => { setIsPrimary(rows.length === 0); }, [rows.length]);

  async function remove(diagnosisId: string) {
    setRemoving(true);
    setFailure(null);
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/diagnoses/${encodeURIComponent(diagnosisId)}`, text, language, { method: 'DELETE' });
      setConfirming(null);
      onChanged(text.removed);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setRemoving(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!ICD10_CODE.test(trimmed)) { setCodeError(text.invalidCode); return; }
    setCodeError('');
    setSaving(true);
    setFailure(null);
    const body: Record<string, unknown> = { icd10Code: trimmed, isPrimary };
    if (description.trim()) body.icd10Description = description.trim();
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/diagnoses`, text, language, { method: 'POST', body });
      setQuery('');
      setCode('');
      setDescription('');
      onChanged(text.diagnosisAdded);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="patient-registration-section">
        <h2>{text.sections.diagnoses}</h2>
        {failure && !saving && confirming && <Alert kind="error">{failure.message}</Alert>}
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{text.code}</th><th>{text.description}</th><th>{text.primary}</th><th>{text.recorded}</th>{editable && <th />}</tr></thead>
            <tbody>
              {rows.map((diagnosis) => (
                <tr key={diagnosis.diagnosisId}>
                  <td><strong>{diagnosis.icd10Code}</strong></td>
                  <td>{diagnosis.icd10Description}</td>
                  <td>{diagnosis.isPrimary ? <span className="status-pill status-active">{text.primary}</span> : ''}</td>
                  <td>{formatDateTime(diagnosis.recordedAt, language)}</td>
                  {editable && (
                    <td className="clinical-row-actions">
                      {confirming === diagnosis.diagnosisId ? (
                        <>
                          <button type="button" className="button button-danger-quiet" disabled={removing} onClick={() => remove(diagnosis.diagnosisId)}>{text.confirmRemove}</button>
                          <button type="button" className="button button-secondary" disabled={removing} onClick={() => setConfirming(null)}>{text.cancel}</button>
                        </>
                      ) : (
                        <button type="button" className="button button-secondary" onClick={() => { setConfirming(diagnosis.diagnosisId); setFailure(null); }}>{text.remove}</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={editable ? 5 : 4} className="admin-empty">{text.noDiagnoses}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {editable && (
        <form className="patient-registration-form" onSubmit={add} noValidate>
          {failure && !confirming && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
          <fieldset className="maternity-fieldset" disabled={saving}>
            <section className="patient-registration-section">
              <h2>{text.addDiagnosis}</h2>
              {canSearch && (
                <>
                  <label className="maternity-wide">
                    <span>{text.icdSearch}</span>
                    <input autoComplete="off" placeholder={text.icdPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} />
                  </label>
                  {search.error && <Alert kind="error">{search.error}</Alert>}
                  {search.pending && <p className="admin-loading" role="status">{text.searching}</p>}
                  {search.state && !search.pending && (
                    <ul className="maternity-patient-results clinical-pick-list">
                      {search.state.items.map((entry) => (
                        <li key={entry.code}>
                          <span><strong>{entry.code}</strong><small>{entry.description}</small></span>
                          <button type="button" className="button button-secondary"
                            onClick={() => { setCode(entry.code); setDescription(entry.description); setCodeError(''); }}>{text.use}</button>
                        </li>
                      ))}
                      {!search.state.items.length && <li className="admin-empty">{text.noIcd}</li>}
                    </ul>
                  )}
                </>
              )}
              <div className="identity-form-grid patient-registration-grid">
                <label>
                  <span>{text.icdCode} · {text.required}</span>
                  <input autoComplete="off" placeholder="J18.9" value={code} aria-invalid={Boolean(codeError || failure?.fields.icd10Code)}
                    onChange={(event) => setCode(event.target.value)} />
                  <FieldError message={codeError || failure?.fields.icd10Code} />
                </label>
                <label>
                  <span>{text.icdDescription}</span>
                  <input autoComplete="off" maxLength={255} value={description} aria-invalid={Boolean(failure?.fields.icd10Description)}
                    onChange={(event) => setDescription(event.target.value)} />
                  <small className="clinical-counter">{text.icdDescriptionHint}</small>
                  <FieldError message={failure?.fields.icd10Description} />
                </label>
              </div>
              <label className="maternity-check clinical-check">
                <input type="checkbox" checked={isPrimary} onChange={(event) => setIsPrimary(event.target.checked)} />
                <span>{text.makePrimary}</span>
              </label>
            </section>
            <div className="patient-registration-actions">
              <button type="submit" className="button button-primary" disabled={!code.trim()}>{saving ? text.saving : text.addDiagnosisButton}</button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}

/* ───────────────────────── Catalogue pickers (formulary, lab tests) ───────────────────────── */

function useCatalogueSearch(path: string, query: string, enabled: boolean, toOption: (item: Record<string, unknown>) => PickOption | null,
  text: Copy, language: Language) {
  const debounced = useDebounced(query.trim());
  const [state, setState] = useState<{ query: string; items: PickOption[] } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled || !debounced) { setState(null); return undefined; }
    const controller = new AbortController();
    setError('');
    const params = new URLSearchParams({ search: debounced, isActive: 'true', page: '1', pageSize: '10' });
    callClinicalApi<unknown>(`${path}?${params}`, text, language, { signal: controller.signal })
      .then((data) => setState({ query: debounced, items: itemsOf(data).filter(isRecord).map(toOption).filter((item): item is PickOption => item !== null) }))
      .catch((searchError) => { if (!controller.signal.aborted) setError(failureOf(searchError, text).message); });
    return () => controller.abort();
    // `toOption` is a pure mapper defined per call site; it does not change what is fetched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, debounced, enabled, text, language]);
  return { state, error, pending: enabled && query.trim() !== '' && (!state || state.query !== query.trim()) };
}

function CataloguePicker({ label, placeholder, empty, query, onQuery, search, useLabel, onPick }: {
  label: string; placeholder: string; empty: string; query: string; onQuery: (value: string) => void;
  search: ReturnType<typeof useCatalogueSearch>; useLabel: string; onPick: (option: PickOption) => void;
}) {
  return (
    <>
      <label className="maternity-wide">
        <span>{label}</span>
        <input autoComplete="off" placeholder={placeholder} value={query} onChange={(event) => onQuery(event.target.value)} />
      </label>
      {search.error && <Alert kind="error">{search.error}</Alert>}
      {search.state && !search.pending && (
        <ul className="maternity-patient-results clinical-pick-list">
          {search.state.items.map((option) => (
            <li key={option.id}>
              <span><strong>{option.label}</strong>{option.hint && <small>{option.hint}</small>}</span>
              <button type="button" className="button button-secondary" onClick={() => onPick(option)}>{useLabel}</button>
            </li>
          ))}
          {!search.state.items.length && <li className="admin-empty">{empty}</li>}
        </ul>
      )}
    </>
  );
}

const drugOption = (item: Record<string, unknown>): PickOption | null => (typeof item.drugId === 'string' && typeof item.drugName === 'string'
  ? { id: item.drugId, label: item.drugName, hint: [item.brandName, item.dosageForms, item.unit].filter((part) => typeof part === 'string' && part).join(' · ') }
  : null);
const testOption = (item: Record<string, unknown>): PickOption | null => (typeof item.testId === 'string' && typeof item.testName === 'string'
  ? { id: item.testId, label: item.testName, hint: [item.testCode, item.specimenType].filter((part) => typeof part === 'string' && part).join(' · ') }
  : null);

/* ───────────────────────── Prescriptions ───────────────────────── */

type ItemDraft = Record<keyof PrescriptionItem, string>;
const emptyItem = (): ItemDraft => ({ drugId: '', drugName: '', dosage: '', frequency: '', duration: '', route: '', notes: '' });
const ITEM_TEXT_FIELDS = ['drugName', 'dosage', 'frequency', 'duration', 'route'] as const;

function PrescriptionsPanel({ text, language, encounter, editable, canBrowse, onSaved }: {
  text: Copy; language: Language; encounter: Encounter; editable: boolean; canBrowse: boolean; onSaved: () => void;
}) {
  const rows = encounter.prescriptions ?? [];
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);
  const [queries, setQueries] = useState<string[]>(['']);
  const [active, setActive] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const search = useCatalogueSearch('/api/v1/drugs', queries[active] ?? '', editable && canBrowse, drugOption, text, language);

  function update(index: number, field: keyof PrescriptionItem, value: string) {
    setItems(items.map((item, position) => (position === index ? { ...item, [field]: value } : item)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    const seen = new Set<string>();
    items.forEach((item, index) => {
      if (!UUID.test(item.drugId.trim())) next[`${index}.drugId`] = text.invalidId;
      else if (seen.has(item.drugId.trim().toLowerCase())) next[`${index}.drugId`] = text.duplicateDrug;
      seen.add(item.drugId.trim().toLowerCase());
      for (const field of ITEM_TEXT_FIELDS) if (!item[field].trim()) next[`${index}.${field}`] = text.required;
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setFailure(null);
    const body = {
      items: items.map((item) => ({
        drugId: item.drugId.trim(), drugName: item.drugName.trim(), dosage: item.dosage.trim(), frequency: item.frequency.trim(),
        duration: item.duration.trim(), route: item.route.trim(), notes: item.notes.trim() || null,
      })),
    };
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/prescriptions`, text, language, { method: 'POST', body });
      setItems([emptyItem()]);
      setQueries(['']);
      setActive(0);
      onSaved();
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="patient-registration-section">
        <h2>{text.sections.prescriptions}</h2>
        {!rows.length && <p className="admin-empty">{text.noPrescriptions}</p>}
        {rows.length > 0 && <p className="patient-search-hint">{text.dispensingNote}</p>}
        {rows.map((prescription) => (
          <article key={prescription.prescriptionId} className="clinical-order">
            <header>
              <span>{text.prescribed}: {formatDateTime(prescription.prescribedAt, language)}</span>
              <span className="clinical-record-status">
                <small>{text.recordStatus}</small>
                <span className="status-pill status-inactive">{text.prescriptionStatus[prescription.status] ?? prescription.status}</span>
              </span>
            </header>
            <ul>
              {prescription.items.map((item) => (
                <li key={item.drugId}>
                  <strong>{item.drugName}</strong> — {item.dosage}, {item.frequency}, {item.duration}, {item.route}
                  {item.notes ? <small> · {item.notes}</small> : null}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
      {editable && (
        <form className="patient-registration-form" onSubmit={submit} noValidate>
          {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
          <fieldset className="maternity-fieldset" disabled={saving}>
            <section className="patient-registration-section">
              <h2>{text.newPrescription}</h2>
              <p className="patient-search-hint">{text.prescriptionFinal}</p>
              {!canBrowse && <Alert kind="warning">{text.formularyLocked}</Alert>}
              {items.map((item, index) => (
                <fieldset key={index} className="clinical-item" onFocus={() => setActive(index)}>
                  <legend>{text.drug} {index + 1}</legend>
                  {canBrowse && (
                    <CataloguePicker label={text.findDrug} placeholder={text.drugPlaceholder} empty={text.noDrugs}
                      query={queries[index] ?? ''} search={active === index ? search : { state: null, error: '', pending: false }}
                      onQuery={(value) => { setActive(index); setQueries(queries.map((current, position) => (position === index ? value : current))); }}
                      useLabel={text.use}
                      onPick={(option) => {
                        setItems(items.map((current, position) => (position === index ? { ...current, drugId: option.id, drugName: option.label } : current)));
                        setQueries(queries.map((current, position) => (position === index ? '' : current)));
                      }} />
                  )}
                  <div className="identity-form-grid patient-registration-grid">
                    <label>
                      <span>{text.drugId} · {text.required}</span>
                      <input autoComplete="off" value={item.drugId} aria-invalid={Boolean(errors[`${index}.drugId`])}
                        onChange={(event) => update(index, 'drugId', event.target.value)} />
                      <FieldError message={errors[`${index}.drugId`]} />
                    </label>
                    {ITEM_TEXT_FIELDS.map((field) => (
                      <label key={field}>
                        <span>{text[field]} · {text.required}</span>
                        <input autoComplete="off" maxLength={field === 'route' ? 100 : 200} value={item[field]}
                          aria-invalid={Boolean(errors[`${index}.${field}`] || failure?.fields[field])}
                          onChange={(event) => update(index, field, event.target.value)} />
                        <FieldError message={errors[`${index}.${field}`]} />
                      </label>
                    ))}
                  </div>
                  <label className="maternity-wide">
                    <span>{text.notes}</span>
                    <textarea rows={2} maxLength={1000} value={item.notes} onChange={(event) => update(index, 'notes', event.target.value)} />
                  </label>
                  {items.length > 1 && (
                    <button type="button" className="text-button" onClick={() => {
                      setItems(items.filter((_, position) => position !== index));
                      setQueries(queries.filter((_, position) => position !== index));
                      setActive(0);
                    }}>{text.removeItem}</button>
                  )}
                </fieldset>
              ))}
              {items.length < 50 && (
                <button type="button" className="button button-secondary" onClick={() => {
                  setItems([...items, emptyItem()]);
                  setQueries([...queries, '']);
                  setActive(items.length);
                }}>{text.addItem}</button>
              )}
            </section>
            <div className="patient-registration-actions">
              <button type="submit" className="button button-primary">{saving ? text.saving : text.prescribe}</button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}

/* ───────────────────────── Lab requests ───────────────────────── */

function LabsPanel({ text, language, encounter, editable, canBrowse, onSaved }: {
  text: Copy; language: Language; encounter: Encounter; editable: boolean; canBrowse: boolean; onSaved: () => void;
}) {
  const rows = encounter.labRequests ?? [];
  const [query, setQuery] = useState('');
  const [test, setTest] = useState<PickOption | null>(null);
  const [testId, setTestId] = useState('');
  const [urgency, setUrgency] = useState<(typeof LAB_URGENCIES)[number]>('ROUTINE');
  const [notes, setNotes] = useState('');
  const [idError, setIdError] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const search = useCatalogueSearch('/api/v1/test-catalogue', query, editable && canBrowse, testOption, text, language);
  const chosenId = canBrowse ? test?.id ?? '' : testId.trim();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!UUID.test(chosenId)) { setIdError(text.invalidId); return; }
    setIdError('');
    setSaving(true);
    setFailure(null);
    const body: Record<string, unknown> = { testId: chosenId, urgency };
    if (test) body.testName = test.label;
    if (notes.trim()) body.clinicalNotes = notes.trim();
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/lab-requests`, text, language, { method: 'POST', body });
      setTest(null);
      setTestId('');
      setQuery('');
      setNotes('');
      setUrgency('ROUTINE');
      onSaved();
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="patient-registration-section">
        <h2>{text.sections.labs}</h2>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{text.test}</th><th>{text.urgency}</th><th>{text.requested}</th><th>{text.result}</th><th>{text.clinicalNotes}</th></tr></thead>
            <tbody>
              {rows.map((request) => (
                <tr key={request.labRequestId}>
                  <td><strong>{request.testName}</strong></td>
                  <td>{text.urgencyLabels[request.urgency] ?? request.urgency}</td>
                  <td>{formatDateTime(request.requestedAt, language)}</td>
                  <td>{request.status === 'AVAILABLE'
                    ? <span className="status-pill status-active" title={formatDateTime(request.resultAvailableAt, language)}>{text.resultAvailable}</span>
                    : <span className="status-pill status-inactive">{text.resultPending}</span>}</td>
                  <td>{request.clinicalNotes || '—'}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="admin-empty">{text.noLabs}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {editable && (
        <form className="patient-registration-form" onSubmit={submit} noValidate>
          {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
          <fieldset className="maternity-fieldset" disabled={saving}>
            <section className="patient-registration-section">
              <h2>{text.newLab}</h2>
              {canBrowse ? (
                <>
                  <CataloguePicker label={text.findTest} placeholder={text.testPlaceholder} empty={text.noTests}
                    query={query} onQuery={setQuery} search={search} useLabel={text.select}
                    onPick={(option) => { setTest(option); setQuery(''); setIdError(''); }} />
                  {test && <p className="clinical-chosen"><small>{text.chosen}</small> <strong>{test.label}</strong>{test.hint ? ` · ${test.hint}` : ''}</p>}
                  <FieldError message={idError} />
                </>
              ) : (
                <>
                  <Alert kind="warning">{text.catalogueLocked}</Alert>
                  <label className="maternity-wide">
                    <span>{text.testId} · {text.required}</span>
                    <input autoComplete="off" value={testId} aria-invalid={Boolean(idError)} onChange={(event) => setTestId(event.target.value)} />
                    <FieldError message={idError} />
                  </label>
                </>
              )}
              <div className="identity-form-grid patient-registration-grid">
                <label>
                  <span>{text.urgency}</span>
                  <select value={urgency} onChange={(event) => setUrgency(event.target.value as typeof urgency)}>
                    {LAB_URGENCIES.map((value) => <option key={value} value={value}>{text.urgencyLabels[value]}</option>)}
                  </select>
                </label>
              </div>
              <label className="maternity-wide">
                <span>{text.clinicalNotes}</span>
                <textarea rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </label>
            </section>
            <div className="patient-registration-actions">
              <button type="submit" className="button button-primary" disabled={!chosenId}>{saving ? text.saving : text.requestLab}</button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}

/* ───────────────────────── Referrals ───────────────────────── */

function ReferralsPanel({ text, language, encounter, editable, onSaved }: {
  text: Copy; language: Language; encounter: Encounter; editable: boolean; onSaved: () => void;
}) {
  const rows = encounter.referrals ?? [];
  const [form, setForm] = useState({ referredTo: '', reason: '', urgency: 'ROUTINE' as (typeof REFERRAL_URGENCIES)[number], notes: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!form.referredTo.trim()) next.referredTo = text.required;
    if (!form.reason.trim()) next.reason = text.required;
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setFailure(null);
    const body: Record<string, unknown> = { referredTo: form.referredTo.trim(), reason: form.reason.trim(), urgency: form.urgency };
    if (form.notes.trim()) body.notes = form.notes.trim();
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/referrals`, text, language, { method: 'POST', body });
      setForm({ referredTo: '', reason: '', urgency: 'ROUTINE', notes: '' });
      onSaved();
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="patient-registration-section">
        <h2>{text.sections.referrals}</h2>
        <div className="admin-table-scroll">
          <table className="admin-users-table">
            <thead><tr><th>{text.referredTo}</th><th>{text.reason}</th><th>{text.urgency}</th><th>{text.recorded}</th></tr></thead>
            <tbody>
              {rows.map((referral) => (
                <tr key={referral.referralId}>
                  <td><strong>{referral.referredTo}</strong></td>
                  <td>{referral.reason}{referral.notes ? <small className="clinical-cell-note">{referral.notes}</small> : null}</td>
                  <td>{text.urgencyLabels[referral.urgency] ?? referral.urgency}</td>
                  <td>{formatDateTime(referral.createdAt, language)}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={4} className="admin-empty">{text.noReferrals}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {editable && (
        <form className="patient-registration-form" onSubmit={submit} noValidate>
          {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
          <fieldset className="maternity-fieldset" disabled={saving}>
            <section className="patient-registration-section">
              <h2>{text.newReferral}</h2>
              <div className="identity-form-grid patient-registration-grid">
                <label>
                  <span>{text.referredTo} · {text.required}</span>
                  <input autoComplete="off" maxLength={255} value={form.referredTo} aria-invalid={Boolean(errors.referredTo || failure?.fields.referredTo)}
                    onChange={(event) => setForm({ ...form, referredTo: event.target.value })} />
                  <FieldError message={errors.referredTo ?? failure?.fields.referredTo} />
                </label>
                <label>
                  <span>{text.urgency}</span>
                  <select value={form.urgency} onChange={(event) => setForm({ ...form, urgency: event.target.value as typeof form.urgency })}>
                    {REFERRAL_URGENCIES.map((value) => <option key={value} value={value}>{text.urgencyLabels[value]}</option>)}
                  </select>
                </label>
              </div>
              <label className="maternity-wide">
                <span>{text.reason} · {text.required}</span>
                <textarea rows={3} maxLength={2000} value={form.reason} aria-invalid={Boolean(errors.reason || failure?.fields.reason)}
                  onChange={(event) => setForm({ ...form, reason: event.target.value })} />
                <FieldError message={errors.reason ?? failure?.fields.reason} />
              </label>
              <label className="maternity-wide">
                <span>{text.notes}</span>
                <textarea rows={2} maxLength={2000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
              </label>
            </section>
            <div className="patient-registration-actions">
              <button type="submit" className="button button-primary">{saving ? text.saving : text.refer}</button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}

/* ───────────────────────── Finalise / unlock ───────────────────────── */

function StatusPanel({ text, language, encounter, can, onChanged }: {
  text: Copy; language: Language; encounter: Encounter; can: Can; onChanged: (message: string) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const open = encounter.status === 'OPEN';
  const hasCode = ASSESSMENT_CODE.test(encounter.soap?.soapAssessment ?? '');

  async function finalise() {
    setSaving(true);
    setFailure(null);
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/finalise`, text, language, { method: 'POST', body: {} });
      setConfirmed(false);
      onChanged(text.finalised);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) { setReasonError(text.required); return; }
    setReasonError('');
    setSaving(true);
    setFailure(null);
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(encounter.encounterId)}/unlock`, text, language, { method: 'POST', body: { unlockReason: reason.trim() } });
      setReason('');
      onChanged(text.unlocked);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="patient-registration-section">
      {failure && <Alert kind="error">{failure.message}</Alert>}
      {can.finalise && open && (
        <div className="clinical-status-block">
          <h2>{text.finaliseTitle}</h2>
          <p>{text.finaliseBody}</p>
          {hasCode
            ? <p className="clinical-check-ok">✓ {text.finaliseCheck}</p>
            : <Alert kind="warning">{text.finaliseMissing}</Alert>}
          <label className="maternity-check clinical-check">
            <input type="checkbox" checked={confirmed} disabled={saving} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>{text.confirmFinalise}</span>
          </label>
          <div className="patient-registration-actions clinical-actions-left">
            <button type="button" className="button button-primary" disabled={!confirmed || saving} onClick={finalise}>
              {saving ? text.finalising : text.finalise}
            </button>
          </div>
        </div>
      )}
      {can.unlock && !open && (
        <form className="clinical-status-block" onSubmit={unlock} noValidate>
          <h2>{text.unlockTitle}</h2>
          <p>{text.unlockBody}</p>
          <label className="maternity-wide">
            <span>{text.unlockReason} · {text.required}</span>
            <textarea rows={3} maxLength={1000} value={reason} disabled={saving} aria-invalid={Boolean(reasonError)}
              onChange={(event) => setReason(event.target.value)} />
            <FieldError message={reasonError || failure?.fields.unlockReason} />
          </label>
          <div className="patient-registration-actions clinical-actions-left">
            <button type="submit" className="button button-primary" disabled={saving}>{saving ? text.saving : text.unlock}</button>
          </div>
        </form>
      )}
      {!(can.finalise && open) && !(can.unlock && !open) && (
        <p className="patient-search-hint">{open ? text.notFinal : text.alreadyFinal}</p>
      )}
    </section>
  );
}

/* ───────────────────────── Unlock by ID (Admin) ───────────────────────── */

/**
 * The default Admin profile holds UNLOCK_ENCOUNTER without VIEW_ENCOUNTER (OD-CLN-008): an administrator corrects the
 * lock by encounter ID and an audited reason, without reading the clinical record. Nothing here loads the encounter.
 */
function UnlockById({ text, language }: { text: Copy; language: Language }) {
  const [encounterId, setEncounterId] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ encounterId?: string; reason?: string }>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = encounterId.trim();
    const next: typeof errors = {};
    if (!UUID.test(id)) next.encounterId = text.invalidId;
    if (!reason.trim()) next.reason = text.required;
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    setFailure(null);
    setDone(false);
    try {
      await callClinicalApi(`/api/v1/encounters/${encodeURIComponent(id)}/unlock`, text, language, { method: 'POST', body: { unlockReason: reason.trim() } });
      setEncounterId('');
      setReason('');
      setDone(true);
    } catch (error) {
      setFailure(failureOf(error, text));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="patient-registration-form" onSubmit={submit} noValidate>
      {failure && <div className="maternity-form-alert"><Alert kind="error">{failure.message}</Alert></div>}
      {done && <div className="maternity-form-alert"><Alert kind="success">{text.unlocked}</Alert></div>}
      <fieldset className="maternity-fieldset" disabled={saving}>
        <section className="patient-registration-section">
          <h2>{text.unlockTitle}</h2>
          <p className="patient-search-hint">{text.unlockBody} {text.unlockByIdHint}</p>
          <div className="identity-form-grid patient-registration-grid">
            <label>
              <span>{text.encounterId} · {text.required}</span>
              <input autoComplete="off" placeholder="00000000-0000-4000-8000-000000000000" value={encounterId}
                aria-invalid={Boolean(errors.encounterId)} onChange={(event) => setEncounterId(event.target.value)} />
              <FieldError message={errors.encounterId} />
            </label>
          </div>
          <label className="maternity-wide">
            <span>{text.unlockReason} · {text.required}</span>
            <textarea rows={3} maxLength={1000} value={reason} aria-invalid={Boolean(errors.reason || failure?.fields.unlockReason)}
              onChange={(event) => setReason(event.target.value)} />
            <FieldError message={errors.reason ?? failure?.fields.unlockReason} />
          </label>
        </section>
        <div className="patient-registration-actions">
          <button type="submit" className="button button-primary">{saving ? text.saving : text.unlock}</button>
        </div>
      </fieldset>
    </form>
  );
}

/* ───────────────────────── ICD-10 lookup page ───────────────────────── */

function Icd10Lookup({ text, language }: { text: Copy; language: Language }) {
  const [query, setQuery] = useState('');
  const search = useIcd10Search(query, true, text, language);
  return (
    <section className="patient-registration-section">
      <label className="maternity-wide">
        <span>{text.icdSearch}</span>
        <input autoComplete="off" placeholder={text.icdPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {search.error && <Alert kind="error">{search.error}</Alert>}
      {search.pending && <p className="admin-loading" role="status">{text.searching}</p>}
      {search.state && !search.pending && (
        <>
          <p className="patient-search-hint" role="status">{text.icdResults(search.state.query, search.state.items.length)}</p>
          <div className="admin-table-scroll">
            <table className="admin-users-table">
              <thead><tr><th>{text.code}</th><th>{text.description}</th></tr></thead>
              <tbody>
                {search.state.items.map((entry) => (
                  <tr key={entry.code}><td><strong>{entry.code}</strong></td><td>{entry.description}</td></tr>
                ))}
                {!search.state.items.length && <tr><td colSpan={2} className="admin-empty">{text.noIcd}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export function ClinicalPage({ language, backTo, mode, section = 'soap', permissions }: {
  language: Language; backTo: string; mode: ClinicalMode; section?: ClinicalSection; permissions: string[];
}) {
  const text = copy[language];
  const has = (code: string) => permissions.includes(code);
  const can: Can & { view: boolean; create: boolean; searchPatients: boolean; readPatients: boolean } = {
    view: has(CLINICAL_PERMISSIONS.view),
    create: has(CLINICAL_PERMISSIONS.create),
    soap: has(CLINICAL_PERMISSIONS.soap),
    vitals: has(CLINICAL_PERMISSIONS.vitals),
    diagnoses: has(CLINICAL_PERMISSIONS.diagnoses),
    icd10: has(CLINICAL_PERMISSIONS.icd10),
    prescribe: has(CLINICAL_PERMISSIONS.prescribe),
    lab: has(CLINICAL_PERMISSIONS.lab),
    referral: has(CLINICAL_PERMISSIONS.referral),
    finalise: has(CLINICAL_PERMISSIONS.finalise),
    unlock: has(CLINICAL_PERMISSIONS.unlock),
    formulary: has('VIEW_FORMULARY'),
    catalogue: has('VIEW_CATALOGUE'),
    searchPatients: has('search'),
    readPatients: has('get'),
  };
  const [view, setView] = useState<'list' | 'open' | 'record'>(mode === 'open' ? 'open' : 'list');
  const [patient, setPatient] = useState<Patient | null>(null);
  const [encounterId, setEncounterId] = useState<string | null>(null);
  const [recordSection, setRecordSection] = useState<ClinicalSection>(section);
  const [createdElsewhere, setCreatedElsewhere] = useState<{ encounterId: string; patient: Patient } | null>(null);
  const pageKind = mode === 'icd10' || mode === 'unlock' ? mode : view === 'open' ? 'open' : 'encounters';
  const title = text.titles[pageKind];
  const intro = text.intros[pageKind];
  const workspace = mode === 'encounters' || mode === 'open';

  /** The form that sent the request is still on screen: show the new record (or announce it without read access). */
  function created(encounter: EncounterSummary, forPatient: Patient) {
    if (can.view) openRecord(encounter.encounterId, forPatient, 'soap');
    else announce(encounter, forPatient);
  }

  /** The clinician left that form: keep whatever they moved on to and only announce the encounter that now exists. */
  function announce(encounter: EncounterSummary, forPatient: Patient) {
    setCreatedElsewhere({ encounterId: encounter.encounterId, patient: forPatient });
  }

  function openRecord(id: string, selected: Patient | null, initial: ClinicalSection) {
    setCreatedElsewhere(null);
    setEncounterId(id);
    setPatient(selected);
    setRecordSection(initial);
    setView('record');
  }

  return (
    <div className="portal-workspace patient-search-workspace patient-registration-workspace maternity-workspace clinical-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading patient-search-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
      </header>

      <section className="patient-registration-panel admin-panel" aria-label={title}>
        {workspace && <p className="patient-search-privacy maternity-privacy">{text.privacy}</p>}

        {mode === 'icd10' && <Icd10Lookup text={text} language={language} />}
        {mode === 'unlock' && can.unlock && <UnlockById text={text} language={language} />}

        {workspace && createdElsewhere && view !== 'record' && (
          <section className="patient-registration-section clinical-created-elsewhere">
            <Alert kind="success">{text.createdElsewhere(createdElsewhere.patient.name)}</Alert>
            <div className="clinical-row-actions clinical-actions-left">
              {can.view && (
                <button type="button" className="button button-primary"
                  onClick={() => openRecord(createdElsewhere.encounterId, createdElsewhere.patient, 'soap')}>{text.openIt}</button>
              )}
              <button type="button" className="button button-secondary" onClick={() => setCreatedElsewhere(null)}>{text.dismiss}</button>
            </div>
          </section>
        )}

        {workspace && view === 'list' && can.view && (
          <EncounterList text={text} language={language} canSearchPatients={can.searchPatients} canReadPatients={can.readPatients}
            canCreate={can.create} onOpen={(encounter, selected) => openRecord(encounter.encounterId, selected, section)}
            onCreate={() => { setPatient(null); setView('open'); }} />
        )}

        {workspace && view === 'open' && can.create && (
          <>
            {can.view && (
              <nav className="maternity-crumbs">
                <button type="button" className="text-button" onClick={() => setView('list')}>← {text.allEncounters}</button>
              </nav>
            )}
            {!patient ? (
              <PatientPicker text={text} language={language} canSearch={can.searchPatients} onSelect={setPatient} />
            ) : (
              <>
                <SelectedPatient text={text} patient={patient} actionLabel={text.change} onChange={() => setPatient(null)} />
                <OpenEncounterForm text={text} language={language} patient={patient}
                  onCreated={created} onCreatedAfterLeaving={announce} />
              </>
            )}
          </>
        )}

        {workspace && view === 'record' && encounterId && can.view && (
          <>
            <nav className="maternity-crumbs">
              <button type="button" className="text-button" onClick={() => { setEncounterId(null); setView('list'); }}>← {text.allEncounters}</button>
            </nav>
            <EncounterRecord key={encounterId} text={text} language={language} encounterId={encounterId} patient={patient}
              can={can} initialSection={recordSection} />
          </>
        )}
      </section>
    </div>
  );
}
