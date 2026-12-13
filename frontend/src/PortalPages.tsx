import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { ApiOperationEntry, OpenApiDocument } from './types';
import { isProposedOperation } from './api';
import { getPortal, PHARMACY_WORK_PERMISSIONS, type PortalAction } from './portals';
import { PatientSearchPage } from './PatientSearch';
import { PatientDetailPage } from './PatientDetail';
import { PatientRegistrationPage } from './PatientRegistration';
import { MATERNITY_PERMISSIONS, MaternityPage, type MaternityMode } from './MaternityWorkspace';
import { PHARMACY_PERMISSIONS, PharmacyPage, type PharmacyMode, type PharmacyStep } from './PharmacyWorkspace';
import { CLINICAL_PERMISSIONS, ClinicalPage, type ClinicalMode, type ClinicalSection } from './ClinicalWorkspace';
import { LABORATORY_PERMISSIONS, LaboratoryPage, type LabStatus, type LaboratoryMode } from './LaboratoryWorkspace';
import { ActionWorkflowPage } from './ActionWorkflow';
import { ReportExportPage } from './ReportExport';
import { AppointmentWorkspacePage } from './AppointmentWorkspace';

type Language = 'en' | 'fr';
type GatewayState = 'checking' | 'online' | 'offline';
type ActionState = 'ready' | 'proposed' | 'unavailable';

const text = {
  en: {
    welcome: 'Santé Plus Polyclinic · Bamenda',
    headline: 'Care works better, together.',
    intro: 'One place for every care team. Choose your staff portal to continue.',
    portals: 'Choose a staff portal',
    portalHint: 'Workspaces are organized around people and their hospital roles—not individual services.',
    openPortal: 'Enter portal',
    roleNeedsApproval: 'Role approval needed',
    roleNeedsApprovalHint: 'This role is not yet defined in the approved access matrix.',
    available: 'Available actions',
    attention: 'Service status',
    connected: 'Gateway connected',
    disconnected: 'Gateway unavailable',
    checking: 'Checking connection…',
    chooseAnother: 'All staff portals',
    back: 'Back to dashboard',
    areas: 'Work areas',
    tasks: 'Workflows',
    actions: 'Actions',
    ready: 'Available',
    proposed: 'Needs confirmation',
    unavailable: 'Coming soon',
    openAction: 'Open workflow',
    notInContract: 'This workflow is not available yet.',
    proposedNote: 'This workflow runs for system testing while its final approval is confirmed.',
    gatewayNote: 'The clinic services could not be reached. Task guides are visible; live actions are unavailable.',
    permissionNote: 'Choosing a portal does not grant access. The signed-in account and backend permissions remain authoritative.',
    noAreas: 'No workflows are enabled for this portal yet.',
    notFound: 'Portal not found',
    day: 'Staff workspace',
    operationSummary: 'Operations in the contract',
    areaSummary: 'Work areas',
  },
  fr: {
    welcome: 'Polyclinique Santé Plus · Bamenda',
    headline: 'Les soins, ensemble et simplement.',
    intro: 'Un espace pour chaque équipe. Choisissez votre portail professionnel.',
    portals: 'Choisir un portail professionnel',
    portalHint: 'Les espaces suivent les rôles hospitaliers, pas les microservices.',
    openPortal: 'Entrer dans le portail',
    roleNeedsApproval: 'Rôle à approuver',
    roleNeedsApprovalHint: 'Ce rôle ne figure pas encore dans la matrice d’accès approuvée.',
    available: 'Actions disponibles',
    attention: 'État du service',
    connected: 'Passerelle connectée',
    disconnected: 'Passerelle indisponible',
    checking: 'Vérification de la connexion…',
    chooseAnother: 'Tous les portails',
    back: 'Retour au tableau de bord',
    areas: 'Espaces de travail',
    tasks: 'Flux de travail',
    actions: 'Actions',
    ready: 'Disponible',
    proposed: 'À confirmer',
    unavailable: 'À venir',
    openAction: 'Ouvrir le flux',
    notInContract: 'Ce flux n’est pas encore disponible.',
    proposedNote: 'Ce flux fonctionne pour les tests système pendant la confirmation de son approbation finale.',
    gatewayNote: 'Les services de la clinique sont injoignables. Les guides sont visibles; les actions en direct sont indisponibles.',
    permissionNote: 'Le choix d’un portail ne donne aucun accès. Le compte connecté et les autorisations du serveur font foi.',
    noAreas: 'Aucun flux n’est encore activé pour ce portail.',
    notFound: 'Portail introuvable',
    day: 'Espace professionnel',
    operationSummary: 'Opérations au contrat',
    areaSummary: 'Espaces de travail',
  },
} as const;

function actionState(
  action: PortalAction,
  operations: ApiOperationEntry[],
  contractAvailable: boolean,
): ActionState {
  if (!action.endpoint || !contractAvailable) return 'unavailable';
  const operation = operations.find((entry) =>
    entry.method === action.endpoint?.method && entry.path === action.endpoint.path);
  if (!operation) return 'unavailable';
  return isProposedOperation(operation.operation) ? 'proposed' : 'ready';
}

const MATERNITY_TABS: Record<string, MaternityMode> = {
  'maternity-records': 'records',
  'maternity-enrol': 'enrol',
  'maternity-visit': 'visit',
  'maternity-labour': 'labour',
};

/** Clinical actions open the clinical workspace: the encounter list, focused on the section the action names. */
const CLINICAL_TABS: Record<string, { mode: ClinicalMode; section?: ClinicalSection }> = {
  'encounter-open': { mode: 'open' },
  'encounter-list': { mode: 'encounters' },
  'encounter-detail': { mode: 'encounters' },
  'icd10-search': { mode: 'icd10' },
  'encounter-soap': { mode: 'encounters', section: 'soap' },
  'encounter-vitals': { mode: 'encounters', section: 'vitals' },
  triage: { mode: 'encounters', section: 'vitals' },
  'encounter-diagnosis': { mode: 'encounters', section: 'diagnoses' },
  'encounter-diagnosis-remove': { mode: 'encounters', section: 'diagnoses' },
  'encounter-prescription': { mode: 'encounters', section: 'prescriptions' },
  'lab-request': { mode: 'encounters', section: 'labs' },
  'encounter-referral': { mode: 'encounters', section: 'referrals' },
  'encounter-finalise': { mode: 'encounters', section: 'status' },
  // Admin unlock works by encounter ID and never opens the record (the Admin profile has no VIEW_ENCOUNTER).
  'encounter-unlock': { mode: 'unlock' },
};

/**
 * Laboratory actions open the laboratory workspace. Request actions open the worklist filtered on the status where
 * that step happens; every step is then taken on the request itself. Catalogue actions open the catalogue.
 */
const LAB_TABS: Record<string, { mode: LaboratoryMode; status?: LabStatus }> = {
  'lab-worklist': { mode: 'worklist' },
  'lab-request-detail': { mode: 'worklist' },
  'lab-request-status': { mode: 'worklist', status: 'REQUESTED' },
  'result-entry': { mode: 'worklist', status: 'IN_PROGRESS' },
  'result-validation': { mode: 'worklist', status: 'RESULT_PENDING_VALIDATION' },
  'result-report': { mode: 'worklist', status: 'AVAILABLE' },
  'test-catalogue': { mode: 'catalogue' },
  'test-detail': { mode: 'catalogue' },
  'test-deactivate': { mode: 'catalogue' },
};

/** Pharmacy portal actions served by the pharmacy workspace (the pharmacy report stays on the generic form). */
const PHARMACY_TABS: Record<string, PharmacyMode> = {
  'prescription-queue': 'queue',
  'prescription-detail': 'queue',
  dispense: 'queue',
  'prescription-cancel': 'queue',
  inventory: 'stock',
  'stock-receive': 'stock',
  'stock-adjust': 'stock',
  'stock-movements': 'stock',
  formulary: 'formulary',
  'drug-categories': 'formulary',
  'drug-detail': 'formulary',
  'drug-update': 'formulary',
};

/** Pharmacy writes that an account holding only the write code may still make, through a by-ID form (dispensing excluded). */
const PHARMACY_STEPS: Record<string, PharmacyStep> = {
  'prescription-cancel': 'cancel',
  'stock-receive': 'receive',
  'stock-adjust': 'adjust',
  'drug-update': 'update',
};

function requiredPermission(action: PortalAction): string | string[] | null {
  const endpoint = action.endpoint;
  if (!endpoint) return null;
  const { moduleId, method, path } = endpoint;
  if (moduleId === 'identity') return 'IDENTITY_LIST_USERS';
  if (moduleId === 'patients') {
    if (path.endsWith('/offline-registrations')) return 'offlineSync';
    if (path.includes('/photo')) return method === 'put' ? 'photoUpload' : 'photoDownload';
    if (path.includes('/barcode')) return 'barcode';
    if (path.includes('/history')) return 'history';
    if (path.endsWith('/deactivate')) return 'deactivate';
    if (path.includes('/PatientServices/{patientId}') && method === 'get') return 'get';
    if (method === 'post') return 'register';
    if (method === 'put' || method === 'patch') return 'update';
    return 'search';
  }
  if (moduleId === 'appointments') {
    if (path.includes('/history')) return 'VIEW_APPOINTMENT_HISTORY';
    if (path.includes('/no-show')) return 'MARK_NO_SHOW';
    if (path.includes('/checkin')) return 'CHECK_IN';
    if (path.includes('/queue') && path.endsWith('/call')) return 'CALL_NEXT';
    if (path.includes('/queue') && path.endsWith('/start')) return 'CALL_NEXT';
    if (path.includes('/queue') && path.endsWith('/cancel')) return 'CANCEL_QUEUE_ENTRY';
    if (path.includes('/cancel')) return 'CANCEL_APPOINTMENT';
    if (path.includes('/reschedule')) return 'MODIFY_APPOINTMENT';
    if (path.includes('/walk-in')) return 'ADD_WALK_IN';
    if (method === 'post') return 'BOOK_APPOINTMENT';
    if (path.includes('/queue')) return 'VIEW_QUEUE';
    if (path.includes('/schedule-config')) return method === 'get' ? 'READ_SCHEDULE_CONFIG' : 'CONFIGURE_SCHEDULE';
    if (method === 'put' || method === 'patch') return 'MODIFY_APPOINTMENT';
    return 'VIEW_CALENDAR';
  }
  if (moduleId === 'laboratory') {
    // Request steps are taken from the worklist, so each also needs VIEW_LAB_REQUESTS.
    const onRequest = (code: string) => [code, LABORATORY_PERMISSIONS.view];
    if (path.includes('/status')) return onRequest(LABORATORY_PERMISSIONS.status);
    if (path.includes('/validate')) return onRequest(LABORATORY_PERMISSIONS.validate);
    if (path.includes('/result')) return onRequest(LABORATORY_PERMISSIONS.result);
    if (path.includes('/report')) return onRequest(LABORATORY_PERMISSIONS.report);
    if (path.includes('catalogue')) return method === 'get' ? LABORATORY_PERMISSIONS.viewCatalogue : LABORATORY_PERMISSIONS.manageCatalogue;
    return LABORATORY_PERMISSIONS.view;
  }
  if (moduleId === 'pharmacy') {
    // Dispensing is done from the prescription (patient identity check), so it also needs the read code. Cancel and
    // stock movements need only their write code: without the read code the workspace offers a by-ID form.
    if (path.endsWith('/dispense')) return [PHARMACY_PERMISSIONS.dispense, PHARMACY_PERMISSIONS.viewPrescriptions];
    if (path.endsWith('/cancel') && path.includes('/prescriptions/')) return PHARMACY_PERMISSIONS.cancel;
    if (path.includes('/prescriptions')) return 'VIEW_PRESCRIPTIONS';
    if (path.endsWith('/receive') || path.endsWith('/adjust')) return PHARMACY_PERMISSIONS.recordMovement;
    if (path.includes('/inventory')) return 'VIEW_INVENTORY';
    if (path.startsWith('/api/v1/drugs')) return method === 'get' ? 'VIEW_FORMULARY' : 'MANAGE_FORMULARY';
    return 'VIEW_FORMULARY';
  }
  if (moduleId === 'billing') {
    if (path === '/api/v1/billing/tariffs') {
      return method === 'get' ? 'BILLING_VIEW_TARIFFS' : 'BILLING_CREATE_TARIFF';
    }
    if (path.includes('/tariffs/')) return 'BILLING_UPDATE_TARIFF';
    if (path.endsWith('/payments')) return 'BILLING_RECORD_PAYMENT';
    if (path.endsWith('/items')) return 'BILLING_ADD_INVOICE_ITEM';
    if (path === '/api/v1/billing/invoices') return 'BILLING_LIST_INVOICES';
    if (path.includes('/invoices/')) return 'BILLING_GET_INVOICE';
    return null;
  }
  if (moduleId === 'maternity') {
    // Same codes maternity-service enforces from the signed token (Reception and Admin profiles do not hold them).
    // Visit and labour screens start from the pregnancy list, so they also need VIEW_PREGNANCY; enrolment does not.
    if (path.includes('/labour-episodes') || path.includes('/delivery')) return [MATERNITY_PERMISSIONS.labour, MATERNITY_PERMISSIONS.view];
    if (path.includes('/visits') && method === 'post') return [MATERNITY_PERMISSIONS.visit, MATERNITY_PERMISSIONS.view];
    if (method === 'post') return MATERNITY_PERMISSIONS.enrol;
    return MATERNITY_PERMISSIONS.view;
  }
  if (moduleId === 'reporting') {
    if (path.includes('/clinical/attendance')) return 'REPORT_CLINICAL_ATTENDANCE';
    if (path.includes('/clinical/morbidity')) return 'REPORT_CLINICAL_MORBIDITY';
    if (path.includes('/financial')) return 'REPORT_FINANCIAL_REVENUE';
    if (path.includes('/lab-tat')) return 'REPORT_LAB_TAT';
    if (path.includes('/pharmacy')) return 'REPORT_PHARMACY';
    if (path.includes('/wait-times')) return 'REPORT_WAIT_TIMES';
    if (path.endsWith('/export')) return 'REPORT_EXPORT';
    return 'REPORT_DASHBOARD';
  }
  if (moduleId === 'clinical') {
    // Same codes clinical-service enforces from the signed token. Actions on one encounter start from the encounter
    // list, so they also need VIEW_ENCOUNTER; opening an encounter, the ICD-10 lookup and the Admin unlock (by ID) do not.
    const onEncounter = (code: string) => [code, CLINICAL_PERMISSIONS.view];
    if (path.includes('/icd10')) return CLINICAL_PERMISSIONS.icd10;
    if (path.includes('/soap')) return onEncounter(CLINICAL_PERMISSIONS.soap);
    if (path.includes('/vitals')) return onEncounter(CLINICAL_PERMISSIONS.vitals);
    if (path.includes('/diagnoses')) return onEncounter(CLINICAL_PERMISSIONS.diagnoses);
    if (path.includes('/prescriptions')) return onEncounter(CLINICAL_PERMISSIONS.prescribe);
    if (path.includes('/lab-requests')) return onEncounter(CLINICAL_PERMISSIONS.lab);
    if (path.includes('/referrals')) return onEncounter(CLINICAL_PERMISSIONS.referral);
    if (path.includes('/finalise')) return onEncounter(CLINICAL_PERMISSIONS.finalise);
    if (path.includes('/unlock')) return CLINICAL_PERMISSIONS.unlock;
    if (method === 'post') return CLINICAL_PERMISSIONS.create;
    return CLINICAL_PERMISSIONS.view;
  }
  return null;
}

function isActionAllowed(action: PortalAction, permissions: string[]) {
  if (!action.endpoint) return true;
  const required = requiredPermission(action);
  if (required === null) return false;
  return (Array.isArray(required) ? required : [required]).every((code) => permissions.includes(code));
}

export function PortalWorkspacePage({
  language,
  operations,
  contractAvailable,
  permissions,
  document: apiDocument,
  activeRole,
}: {
  language: Language;
  operations: ApiOperationEntry[];
  contractAvailable: boolean;
  permissions: string[];
  document?: OpenApiDocument | null;
  activeRole: string;
}) {
  const { portalId, areaId } = useParams();
  const [searchParams] = useSearchParams();
  const portal = getPortal(portalId);
  const copy = text[language];
  const area = portal?.areas.find((item) => item.id === areaId);

  if (!portal || portal.selectionDisabled || !area) {
    return <PortalNotFound language={language} />;
  }
  // The Pharmacy portal is for pharmacy work. A doctor's VIEW_FORMULARY is for the Prescribe screen only (OD-PHA-008),
  // so it does not open this portal's catalogue pages, even from a typed address. Pharmacy and Admin staff keep the
  // read-only catalogue when their other pharmacy codes were denied; each action is still filtered by permission.
  const role = (activeRole ?? '').trim().toUpperCase();
  const formularyStaff = permissions.includes('VIEW_FORMULARY') && (role === 'PHARMACY' || role === 'ADMIN');
  if (portal.id === 'pharmacy' && !formularyStaff && !PHARMACY_WORK_PERMISSIONS.some((code) => permissions.includes(code))) {
    return <PortalNotFound language={language} />;
  }

  const patientSearchAction = area.actions.find((item) => item.id === 'patient-search');
  const patientSearchAllowed = patientSearchAction !== undefined
    && isActionAllowed(patientSearchAction, permissions)
    && actionState(patientSearchAction, operations, contractAvailable) !== 'unavailable';
  const patientDetailAvailable = contractAvailable
    && operations.some((entry) => entry.method === 'get' && entry.path === '/api/v1/PatientServices/{patientId}');
  const canDownloadPatientPhoto = permissions.includes('photoDownload')
    && operations.some((entry) => entry.method === 'get' && entry.path === '/api/v1/PatientServices/{patientId}/photo');
  const canUploadPatientPhoto = permissions.includes('photoUpload')
    && operations.some((entry) => entry.method === 'put' && entry.path === '/api/v1/PatientServices/{patientId}/photo');
  const canGeneratePatientBarcode = permissions.includes('barcode')
    && operations.some((entry) => entry.method === 'get' && entry.path === '/api/v1/PatientServices/{patientId}/barcode');
  if (searchParams.get('tab') === 'patient-detail') {
    const patientId = searchParams.get('patientId')?.trim();
    if (!patientId || !patientSearchAllowed || !patientDetailAvailable || !permissions.includes('get')) {
      return <PortalNotFound language={language} />;
    }
    return (
      <PatientDetailPage
        language={language}
        patientId={patientId}
        backTo={`/portals/${portal.id}/work/${area.id}?tab=patient-search`}
        canDownloadPhoto={canDownloadPatientPhoto}
        canUploadPhoto={canUploadPatientPhoto}
        canGenerateBarcode={canGeneratePatientBarcode}
      />
    );
  }
  if (searchParams.get('tab') === 'patient-search') {
    if (!patientSearchAllowed) return <PortalNotFound language={language} />;
    return (
      <PatientSearchPage
        language={language}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  const patientCreateAction = area.actions.find((item) => item.id === 'patient-create');
  const patientRegistrationAllowed = patientCreateAction !== undefined
    && isActionAllowed(patientCreateAction, permissions)
    && actionState(patientCreateAction, operations, contractAvailable) !== 'unavailable';
  if (searchParams.get('tab') === 'patient-register') {
    if (!patientRegistrationAllowed) return <PortalNotFound language={language} />;
    return (
      <PatientRegistrationPage
        language={language}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  const maternityTab = searchParams.get('tab');
  if (maternityTab && MATERNITY_TABS[maternityTab]) {
    const maternityAction = area.actions.find((item) => item.id === maternityTab);
    const allowed = maternityAction !== undefined
      && isActionAllowed(maternityAction, permissions)
      && actionState(maternityAction, operations, contractAvailable) !== 'unavailable';
    if (!allowed) return <PortalNotFound language={language} />;
    return (
      <MaternityPage
        key={maternityTab}
        language={language}
        mode={MATERNITY_TABS[maternityTab]}
        permissions={permissions}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  const clinicalTab = searchParams.get('tab');
  if (clinicalTab && CLINICAL_TABS[clinicalTab]) {
    const clinicalAction = area.actions.find((item) => item.id === clinicalTab);
    const allowed = clinicalAction !== undefined
      && isActionAllowed(clinicalAction, permissions)
      && actionState(clinicalAction, operations, contractAvailable) !== 'unavailable';
    if (!allowed) return <PortalNotFound language={language} />;
    return (
      <ClinicalPage
        key={clinicalTab}
        language={language}
        mode={CLINICAL_TABS[clinicalTab].mode}
        section={CLINICAL_TABS[clinicalTab].section}
        permissions={permissions}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  const labTab = searchParams.get('tab');
  if (labTab && LAB_TABS[labTab]) {
    const labAction = area.actions.find((item) => item.id === labTab);
    const allowed = labAction !== undefined
      && isActionAllowed(labAction, permissions)
      && actionState(labAction, operations, contractAvailable) !== 'unavailable';
    if (!allowed) return <PortalNotFound language={language} />;
    return (
      <LaboratoryPage
        key={labTab}
        language={language}
        mode={LAB_TABS[labTab].mode}
        status={LAB_TABS[labTab].status}
        permissions={permissions}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  const pharmacyTab = searchParams.get('tab');
  if (portal.id === 'pharmacy' && pharmacyTab && PHARMACY_TABS[pharmacyTab]) {
    const pharmacyAction = area.actions.find((item) => item.id === pharmacyTab);
    const allowed = pharmacyAction !== undefined
      && isActionAllowed(pharmacyAction, permissions)
      && actionState(pharmacyAction, operations, contractAvailable) !== 'unavailable';
    if (!allowed) return <PortalNotFound language={language} />;
    return (
      <PharmacyPage
        key={pharmacyTab}
        language={language}
        mode={PHARMACY_TABS[pharmacyTab]}
        permissions={permissions}
        operations={contractAvailable ? operations.map((entry) => `${entry.method} ${entry.path}`) : []}
        step={PHARMACY_STEPS[pharmacyTab]}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  const workflowActionId = searchParams.get('tab') === 'workflow' ? searchParams.get('action') : null;
  // Laboratory actions always use the laboratory workspace, which sends the reviewed-revision precondition and the
  // identity, release and cancellation confirmations. The generic form would fill those preconditions with example
  // values and skip the confirmations, so a typed ?tab=workflow address is sent to the workspace instead.
  // Pharmacy actions likewise use their workspace: it carries the patient-identity check before dispensing and the
  // cancellation and withdrawal confirmations that the generic form would skip.
  if (workflowActionId && (LAB_TABS[workflowActionId] || (portal.id === 'pharmacy' && PHARMACY_TABS[workflowActionId]))) {
    return <Navigate replace to={`/portals/${portal.id}/work/${area.id}?tab=${encodeURIComponent(workflowActionId)}`} />;
  }
  if (workflowActionId) {
    const workflowAction = area.actions.find((item) => item.id === workflowActionId);
    const workflowOperation = workflowAction?.endpoint && operations.find((entry) =>
      entry.method === workflowAction.endpoint?.method && entry.path === workflowAction.endpoint.path);
    const workflowState = workflowAction ? actionState(workflowAction, operations, contractAvailable) : 'unavailable';
    if (!workflowAction || !workflowOperation || !isActionAllowed(workflowAction, permissions) || workflowState === 'unavailable') {
      return <PortalNotFound language={language} />;
    }
    if (workflowAction.id === 'report-export') {
      return (
        <ReportExportPage
          language={language}
          permissions={permissions}
          backTo={`/portals/${portal.id}/work/${area.id}`}
        />
      );
    }
    if (workflowAction.id === 'appointments' || workflowAction.id === 'queue') {
      return (
        <AppointmentWorkspacePage
          language={language}
          mode={workflowAction.id === 'appointments' ? 'calendar' : 'queue'}
          isDoctor={activeRole.trim().toUpperCase() === 'DOCTOR'}
          isCashier={activeRole.trim().toUpperCase() === 'CASHIER'}
          backTo={`/portals/${portal.id}/work/${area.id}`}
        />
      );
    }
    return (
      <ActionWorkflowPage
        language={language}
        action={workflowAction}
        operation={workflowOperation}
        document={apiDocument ?? null}
        backTo={`/portals/${portal.id}/work/${area.id}`}
      />
    );
  }

  return (
    <div className="portal-workspace page-enter">
      <Link to="/" className="portal-back-link">← {copy.back}</Link>
      <div className="portal-section-heading workspace-heading">
        <div>
          <p className="eyebrow">{copy.tasks}</p>
          <h1>{area.title[language]}</h1>
          <p>{area.description[language]}</p>
        </div>
      </div>

      {!contractAvailable && (
        <div className="attention-banner attention-banner-danger" role="status">
          <span className="attention-symbol" aria-hidden="true">!</span>
          <p>{copy.gatewayNote}</p>
        </div>
      )}

      <section className="portal-action-grid" aria-label={copy.actions}>
        {area.actions.filter((item) => isActionAllowed(item, permissions)).map((item) => {
          const status = actionState(item, operations, contractAvailable);
          const operation = item.endpoint && operations.find((entry) =>
            entry.method === item.endpoint?.method && entry.path === item.endpoint.path);
          const destination = item.id === 'patient-search'
            ? `/portals/${portal.id}/work/${area.id}?tab=patient-search`
            : item.id === 'patient-create'
              ? `/portals/${portal.id}/work/${area.id}?tab=patient-register`
              : item.id === 'billing-workspace'
                ? '/billing'
              : MATERNITY_TABS[item.id] || CLINICAL_TABS[item.id] || LAB_TABS[item.id] || (portal.id === 'pharmacy' && PHARMACY_TABS[item.id])
              ? `/portals/${portal.id}/work/${area.id}?tab=${item.id}`
              : operation
              ? `/portals/${portal.id}/work/${area.id}?tab=workflow&action=${encodeURIComponent(item.id)}`
              : undefined;
          const statusText = status === 'ready' ? copy.ready : status === 'proposed' ? copy.proposed : copy.unavailable;

          return (
            <article key={item.id} className={`portal-action-card action-${status}`}>
              <div className="action-card-heading">
                <span className={`action-state-dot state-${status}`} />
                <span className={`action-status attention-${status === 'ready' ? 'success' : status === 'proposed' ? 'warning' : 'danger'}`}>{statusText}</span>
              </div>
              <h2>{item.title[language]}</h2>
              <p>{item.description[language]}</p>
              {status === 'proposed' && <p className="action-note">{copy.proposedNote}</p>}
              {status === 'unavailable' && (
                <p className="action-note">{item.comingSoon?.[language] ?? copy.notInContract}</p>
              )}
              {destination && status !== 'unavailable' ? (
                <Link className="button button-primary action-open" to={destination}>
                  {copy.openAction}<span aria-hidden="true">→</span>
                </Link>
              ) : (
                <span className="action-disabled-label">{status === 'proposed' ? copy.proposed : copy.unavailable}</span>
              )}
            </article>
          );
        })}
      </section>

      <p className="portal-permission-note">{copy.permissionNote}</p>
    </div>
  );
}

function PortalNotFound({ language }: { language: Language }) {
  const copy = text[language];
  return (
    <div className="portal-not-found page-enter">
      <p className="eyebrow">ClinicCare</p>
      <h1>{copy.notFound}</h1>
      <Link className="button button-primary" to="/">{copy.chooseAnother}</Link>
    </div>
  );
}

function PortalGlyph({ name }: { name: string }) {
  const content: Record<string, ReactNode> = {
    identity: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></>,
    clinical: <><path d="M12 3v18M3 12h18" /><circle cx="12" cy="12" r="9" /></>,
    patient: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1" /></>,
    laboratory: <><path d="M9 3h6M10 3v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8" /></>,
    pharmacy: <><path d="M10 3H6a3 3 0 0 0-3 3v4h7zM14 3h4a3 3 0 0 1 3 3v4h-7zM10 21H6a3 3 0 0 1-3-3v-4h7zM14 21h4a3 3 0 0 0 3-3v-4h-7z" /></>,
    billing: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h8M8 15h4" /></>,
    reporting: <><path d="M4 19V5M4 19h17M7 15l4-4 3 2 6-7" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    maternity: <><circle cx="12" cy="8" r="4" /><path d="M5 21c0-5 3-8 7-8s7 3 7 8M12 14v4M10 16h4" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {content[name] ?? content.identity}
    </svg>
  );
}
