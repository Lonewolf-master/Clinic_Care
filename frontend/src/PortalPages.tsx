import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { ApiOperationEntry, OpenApiDocument } from './types';
import { isProposedOperation } from './api';
import { getPortal, type PortalAction } from './portals';
import { PatientSearchPage } from './PatientSearch';
import { PatientRegistrationPage } from './PatientRegistration';
import { MATERNITY_PERMISSIONS, MaternityPage, type MaternityMode } from './MaternityWorkspace';
import { ActionWorkflowPage } from './ActionWorkflow';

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
    connectionNote: 'The service checks below reflect the live API contract. Your signed-in account still controls access.',
    chooseAnother: 'All staff portals',
    back: 'Back to dashboard',
    areas: 'Work areas',
    tasks: 'Workflows',
    actions: 'Actions',
    ready: 'Available',
    proposed: 'Needs confirmation',
    unavailable: 'Coming soon',
    openAction: 'Open workflow',
    endpoint: 'API operation',
    notInContract: 'This workflow is not part of the current Gateway contract.',
    proposedNote: 'The contract marks this operation as proposed. Verify implementation and permissions before use.',
    gatewayNote: 'The Gateway contract could not be loaded. Portal guides are visible; live API actions are unavailable.',
    permissionNote: 'Choosing a portal does not grant access. The signed-in account and backend permissions remain authoritative.',
    apiDocs: 'API documentation',
    noAreas: 'No workflows are enabled for this portal yet.',
    notFound: 'Portal not found',
    day: 'Staff workspace',
    onlineSummary: 'Live API available',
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
    connectionNote: 'Les états reflètent le contrat API actif. Votre compte connecté détermine toujours vos accès.',
    chooseAnother: 'Tous les portails',
    back: 'Retour au tableau de bord',
    areas: 'Espaces de travail',
    tasks: 'Flux de travail',
    actions: 'Actions',
    ready: 'Disponible',
    proposed: 'À confirmer',
    unavailable: 'À venir',
    openAction: 'Ouvrir le flux',
    endpoint: 'Opération API',
    notInContract: 'Ce flux ne figure pas dans le contrat actuel de la passerelle.',
    proposedNote: 'Le contrat marque cette opération comme proposée. Vérifiez son implémentation et ses autorisations.',
    gatewayNote: 'Le contrat de la passerelle n’a pas pu être chargé. Les guides sont visibles, les actions API sont indisponibles.',
    permissionNote: 'Le choix d’un portail ne donne aucun accès. Le compte connecté et les autorisations du serveur font foi.',
    apiDocs: 'Documentation API',
    noAreas: 'Aucun flux n’est encore activé pour ce portail.',
    notFound: 'Portail introuvable',
    day: 'Espace professionnel',
    onlineSummary: 'API en direct',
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

function requiredPermission(action: PortalAction): string | string[] | null {
  const endpoint = action.endpoint;
  if (!endpoint) return null;
  const { moduleId, method, path } = endpoint;
  if (moduleId === 'identity') return 'IDENTITY_LIST_USERS';
  if (moduleId === 'patients') {
    if (path.includes('/history')) return 'history';
    if (method === 'post') return 'register';
    if (method === 'put' || method === 'patch') return 'update';
    return 'search';
  }
  if (moduleId === 'appointments') {
    if (path.includes('/checkin')) return 'CHECK_IN';
    if (path.includes('/cancel')) return 'CANCEL_APPOINTMENT';
    if (path.includes('/reschedule')) return 'MODIFY_APPOINTMENT';
    if (path.includes('/walk-in')) return 'ADD_WALK_IN';
    if (path.includes('/queue')) return 'VIEW_QUEUE';
    if (method === 'post') return 'BOOK_APPOINTMENT';
    if (method === 'put' || method === 'patch') return 'MODIFY_APPOINTMENT';
    return 'VIEW_CALENDAR';
  }
  if (moduleId === 'laboratory') {
    if (path.includes('/validate')) return 'VALIDATE_RESULT';
    if (path.includes('/result')) return 'ENTER_RESULT';
    if (path.includes('/report')) return 'PRINT_REPORT';
    if (path.includes('catalogue')) return 'VIEW_CATALOGUE';
    return 'VIEW_LAB_REQUESTS';
  }
  if (moduleId === 'pharmacy') {
    if (path.includes('/prescriptions')) return 'VIEW_PRESCRIPTIONS';
    if (path.includes('/inventory')) return 'VIEW_INVENTORY';
    if (path.includes('/stock')) return 'RECORD_STOCK_MOVEMENT';
    if (method === 'post') return 'DISPENSE';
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
    if (path.includes('/financial')) return 'REPORT_FINANCIAL_REVENUE';
    if (path.includes('/lab-tat')) return 'REPORT_LAB_TAT';
    if (path.includes('/pharmacy')) return 'REPORT_PHARMACY';
    if (path.includes('/wait-times')) return 'REPORT_WAIT_TIMES';
    return 'REPORT_DASHBOARD';
  }
  if (moduleId === 'clinical') {
    if (path.includes('/soap')) return 'WRITE_SOAP';
    if (path.includes('/vitals')) return 'RECORD_VITALS';
    if (path.includes('/diagnoses')) return 'MANAGE_DIAGNOSES';
    if (path.includes('/prescriptions')) return 'CREATE_PRESCRIPTION';
    if (path.includes('/lab-requests')) return 'CREATE_LAB_REQUEST';
    if (path.includes('/referrals')) return 'CREATE_REFERRAL';
    if (path.includes('/finalise')) return 'FINALISE_ENCOUNTER';
    if (path.includes('/unlock')) return 'UNLOCK_ENCOUNTER';
    if (method === 'post') return 'CREATE_ENCOUNTER';
    return 'VIEW_ENCOUNTER';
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
}: {
  language: Language;
  operations: ApiOperationEntry[];
  contractAvailable: boolean;
  permissions: string[];
  document?: OpenApiDocument | null;
}) {
  const { portalId, areaId } = useParams();
  const [searchParams] = useSearchParams();
  const portal = getPortal(portalId);
  const copy = text[language];
  const area = portal?.areas.find((item) => item.id === areaId);

  if (!portal || portal.selectionDisabled || !area) {
    return <PortalNotFound language={language} />;
  }

  const patientSearchAction = area.actions.find((item) => item.id === 'patient-search');
  const patientSearchAllowed = patientSearchAction !== undefined
    && isActionAllowed(patientSearchAction, permissions)
    && actionState(patientSearchAction, operations, contractAvailable) !== 'unavailable';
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

  const workflowActionId = searchParams.get('tab') === 'workflow' ? searchParams.get('action') : null;
  if (workflowActionId) {
    const workflowAction = area.actions.find((item) => item.id === workflowActionId);
    const workflowOperation = workflowAction?.endpoint && operations.find((entry) =>
      entry.method === workflowAction.endpoint?.method && entry.path === workflowAction.endpoint.path);
    const workflowState = workflowAction ? actionState(workflowAction, operations, contractAvailable) : 'unavailable';
    if (!workflowAction || !workflowOperation || !isActionAllowed(workflowAction, permissions) || workflowState === 'unavailable') {
      return <PortalNotFound language={language} />;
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
              : MATERNITY_TABS[item.id]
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
              {item.endpoint && (
                <code className="portal-endpoint">
                  {item.endpoint.method.toUpperCase()} {item.endpoint.path}
                </code>
              )}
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
