import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useSearchParams,
  useParams,
} from 'react-router-dom';
import {
  ACCESS_TOKEN_KEY,
  API_BASE_URL,
  API_DOCS_URL,
  MODULES,
  buildRequestUrl,
  checkGateway,
  fetchOpenApi,
  getOperationMediaType,
  getOperationSchema,
  hasBearerAuth,
  isProposedOperation,
  listOperations,
  makeExample,
} from './api';
import type {
  ApiOperationEntry,
  HttpMethod,
  ModuleDefinition,
  OpenApiDocument,
  OpenApiOperation,
  OpenApiParameter,
} from './types';
import {
  PortalWorkspacePage,
} from './PortalPages';
import { BillingWorkspacePage } from './BillingWorkspace';
import { BILLING_ENTRY_PERMISSIONS } from './billingApi';
import {
  AdminWorkspace,

  IdentityEntry,
  REFRESH_TOKEN_STORAGE_KEY,
  clearIdentitySession,
  identityRequest,
  saveIdentityTokens,
  type IdentityUser,
} from './IdentityPortal';
import { DashboardHome } from './DashboardHome';
import { NotificationsPage, ProfilePage, ComingSoonPage, SecurityPage, BackupPage } from './UniversalPages';

type Language = 'en' | 'fr';
type GatewayState = 'checking' | 'online' | 'offline';
type OperationFilter = 'all' | 'read' | 'write';

const translations = {
  en: {
    mainNavigation: 'Main navigation',
    staffPortals: 'Staff portal',
    apiTools: 'API tools',
    developerToolsNote: 'Integration tools — staff workspaces are organized by role.',
    overview: 'Overview',
    modules: 'Modules',
    ready: 'API gateway',
    connected: 'Connected',
    disconnected: 'Disconnected',
    checking: 'Checking…',
    apiAccess: 'API access',
    tokenSaved: 'Token saved for this tab',
    tokenMissing: 'No access token',
    hubEyebrow: 'Clinic operations',
    hubTitle: 'A clearer view of care.',
    hubDescription: 'Choose a workspace to continue. Each module is connected to the live API contract.',
    availableModules: 'Available modules',
    apiOperations: 'API operations',
    gatewayStatus: 'Gateway status',
    liveContract: 'Live API contract',
    browseModules: 'Browse modules',
    openModule: 'Open workspace',
    comingSoon: 'Not available in Gateway',
    comingSoonHint: 'This service is not registered in the current unified API.',
    module: 'Module',
    workspace: 'Workspace',
    allOperations: 'All operations',
    readOperations: 'Read',
    writeOperations: 'Changes',
    searchOperations: 'Search operations…',
    noResults: 'No operations match your search.',
    selectOperation: 'Select an operation',
    selectOperationHint: 'Choose an API operation to review its contract and make a request.',
    request: 'Request',
    response: 'Response',
    parameters: 'Parameters',
    requestBody: 'Request body',
    required: 'Required',
    optional: 'Optional',
    bearerTitle: 'Authorization',
    bearerHint: 'This operation requires a bearer token. Add an access token using API access.',
    proposedNotice: 'This operation is marked Proposed in the API contract. Confirm backend availability before relying on it.',
    sensitiveNotice: 'API responses may contain patient information. Use only with authorized access.',
    sendRequest: 'Send request',
    reviewRequest: 'Review request',
    confirmSend: 'Confirm & send',
    cancel: 'Cancel',
    sending: 'Sending…',
    requestFailed: 'Request failed',
    responseEmpty: 'The server returned an empty response.',
    gatewayUnavailable: 'Could not load the Gateway API contract.',
    tryAgain: 'Try again',
    backToHub: 'Back to hub',
    apiToken: 'API access token',
    tokenDescription: 'Paste an access token issued by the identity service. It stays in this browser tab and is sent only to API requests.',
    tokenLabel: 'Bearer token',
    tokenPlaceholder: 'Paste access token…',
    saveToken: 'Save token',
    clearToken: 'Clear token',
    close: 'Close',
    language: 'Language',
    notifications: 'Notifications',
    help: 'Help',
    myProfile: 'User settings',
    signOut: 'Sign out',
    footer: 'ClinicCare · Care coordination',
    docs: 'Swagger documentation',
    allServices: 'All services',
    search: 'Search',
    operations: 'operations',
    readOnly: 'Read',
    changesData: 'Changes data',
    gatewayHelp: 'Start the API Gateway and check that /docs/all.json is reachable.',
    roleSwitchFailed: 'Could not change your active work area. Your access has not changed.',
  },
  fr: {
    mainNavigation: 'Navigation principale',
    staffPortals: 'Espace du personnel',
    apiTools: 'Outils API',
    developerToolsNote: 'Outils d’intégration — les espaces sont organisés par rôle.',
    overview: 'Aperçu',
    modules: 'Modules',
    ready: 'Passerelle API',
    connected: 'Connectée',
    disconnected: 'Déconnectée',
    checking: 'Vérification…',
    apiAccess: 'Accès API',
    tokenSaved: 'Jeton enregistré pour cet onglet',
    tokenMissing: 'Aucun jeton d’accès',
    hubEyebrow: 'Opérations de la clinique',
    hubTitle: 'Une vision plus claire des soins.',
    hubDescription: 'Choisissez un espace de travail. Chaque module est lié au contrat API actuel.',
    availableModules: 'Modules disponibles',
    apiOperations: 'Opérations API',
    gatewayStatus: 'État de la passerelle',
    liveContract: 'Contrat API actif',
    browseModules: 'Parcourir les modules',
    openModule: 'Ouvrir l’espace',
    comingSoon: 'Non disponible dans la passerelle',
    comingSoonHint: 'Ce service n’est pas enregistré dans l’API unifiée actuelle.',
    module: 'Module',
    workspace: 'Espace de travail',
    allOperations: 'Toutes les opérations',
    readOperations: 'Lecture',
    writeOperations: 'Modifications',
    searchOperations: 'Rechercher des opérations…',
    noResults: 'Aucune opération ne correspond à la recherche.',
    selectOperation: 'Sélectionner une opération',
    selectOperationHint: 'Choisissez une opération API pour consulter son contrat et effectuer une requête.',
    request: 'Requête',
    response: 'Réponse',
    parameters: 'Paramètres',
    requestBody: 'Corps de la requête',
    required: 'Obligatoire',
    optional: 'Facultatif',
    bearerTitle: 'Autorisation',
    bearerHint: 'Cette opération requiert un jeton Bearer. Ajoutez-le via Accès API.',
    proposedNotice: 'Cette opération est indiquée comme proposée dans le contrat API. Vérifiez sa disponibilité côté serveur.',
    sensitiveNotice: 'Les réponses peuvent contenir des renseignements sur les patients. Accès autorisé uniquement.',
    sendRequest: 'Envoyer la requête',
    reviewRequest: 'Vérifier la requête',
    confirmSend: 'Confirmer et envoyer',
    cancel: 'Annuler',
    sending: 'Envoi…',
    requestFailed: 'Échec de la requête',
    responseEmpty: 'Le serveur a renvoyé une réponse vide.',
    gatewayUnavailable: 'Impossible de charger le contrat API de la passerelle.',
    tryAgain: 'Réessayer',
    backToHub: 'Retour au hub',
    apiToken: 'Jeton d’accès API',
    tokenDescription: 'Collez un jeton émis par le service d’identité. Il reste dans cet onglet et est envoyé uniquement aux requêtes API.',
    tokenLabel: 'Jeton Bearer',
    tokenPlaceholder: 'Collez le jeton d’accès…',
    saveToken: 'Enregistrer',
    clearToken: 'Effacer le jeton',
    close: 'Fermer',
    language: 'Langue',
    notifications: 'Notifications',
    help: 'Aide',
    myProfile: 'Paramètres utilisateur',
    signOut: 'Déconnexion',
    footer: 'ClinicCare · Coordination des soins',
    docs: 'Documentation Swagger',
    allServices: 'Tous les services',
    search: 'Recherche',
    operations: 'opérations',
    readOnly: 'Lecture',
    changesData: 'Modifie les données',
    gatewayHelp: 'Démarrez la passerelle API et vérifiez que /docs/all.json est accessible.',
    roleSwitchFailed: 'Impossible de changer votre espace actif. Vos autorisations restent inchangées.',
  },
} as const;

const EMPTY_PARAMETERS: OpenApiParameter[] = [];

function useCopy(language: Language) {
  return translations[language];
}

function Icon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    patient: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.5v1" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" /></>,
    pharmacy: <><path d="M10 3H6a3 3 0 0 0-3 3v4h7zM14 3h4a3 3 0 0 1 3 3v4h-7zM10 21H6a3 3 0 0 1-3-3v-4h7zM14 21h4a3 3 0 0 0 3-3v-4h-7zM12 7v10M7 12h10" /></>,
    billing: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h8M8 15h3M15 15h1M8 18h3" /></>,
    reporting: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
    notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    identity: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2M19 8h3M20.5 6.5v3" /></>,
    clinical: <><path d="M12 3v18M3 12h18" /><circle cx="12" cy="12" r="9" /></>,
    laboratory: <><path d="M9 3h6M10 3v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8" /></>,
    maternity: <><circle cx="12" cy="8" r="4" /><path d="M5 21c0-5 3-8 7-8s7 3 7 8M12 14v4M10 16h4" /></>,
    sync: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
    eye: <><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></>,
    'eye-off': <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></>,
    arrowUp: <><path d="M12 19V5M6 11l6-6 6 6" /></>,
    external: <><path d="M14 3h7v7M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    alert: <><path d="M10.3 3.9 2.5 18a2 2 0 0 0 1.8 3h15.4a2 2 0 0 0 1.8-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
  };
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] ?? paths.clinical}
    </svg>
  );
}

function getDisplayDate(language: Language) {
  return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function getMethodStyle(method: HttpMethod) {
  return `method method-${method}`;
}

function isWriteOperation(method: HttpMethod) {
  return method !== 'get';
}

function AppShell({
  operationCount,
  gatewayState,
  language,
  setLanguage,
  retrySpec,
  identityUser,
  onLogout,
  children,
}: {
  operationCount: number;
  gatewayState: GatewayState;
  language: Language;
  setLanguage: (language: Language) => void;
  retrySpec: () => void;
  identityUser: IdentityUser;
  onLogout: () => void;
  children: ReactNode;
}) {
  const copy = useCopy(language);
  const location = useLocation();
  const isDeveloperPage = location.pathname.startsWith('/developer/api');
  const isAdmin = identityUser.profiles.includes('ADMIN');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifCount, setNotifCount] = useState(0);

  useEffect(() => {
    const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    fetch(`${API_BASE_URL}/api/v1/notifications?page=1&pageSize=5`, {
      headers: { Authorization: `Bearer ${accessToken ?? ''}` },
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((payload: { data?: unknown[] }) => {
        setNotifCount(Array.isArray(payload.data) ? payload.data.length : 0);
      })
      .catch(() => setNotifCount(0));
  }, []);

  const roleLabels: Record<string, Record<Language, string>> = {
    ADMIN: { en: 'Administrator', fr: 'Administrateur' },
    DOCTOR: { en: 'Doctor', fr: 'Médecin' },
    NURSE: { en: 'Nurse', fr: 'Infirmier·ère' },
    RECEPTION: { en: 'Reception', fr: 'Accueil' },
    CASHIER: { en: 'Cashier', fr: 'Caissier·ère' },
    LABORATORY: { en: 'Laboratory staff', fr: 'Laborantin·e' },
    PHARMACY: { en: 'Pharmacy', fr: 'Pharmacie' },
    MANAGEMENT: { en: 'Management', fr: 'Direction' },
  };
  const roleLabel = identityUser.profiles
    .map((profile) => roleLabels[profile]?.[language])
    .find(Boolean) ?? identityUser.role;
  const initials = identityUser.fullName
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div className="app-shell app-shell-portals">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="portal-topbar">
        <Link className="brand" to="/" aria-label="ClinicCare home">
          <span className="brand-mark"><span /></span>
          <span className="brand-copy">
            <strong>ClinicCare</strong>
            <small>HOSPITAL MANAGEMENT SYSTEM</small>
          </span>
        </Link>
        <nav className="portal-header-nav" aria-label={copy.mainNavigation}>
          {isAdmin && (
            <>
              <NavLink to="/admin" className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}>Administration</NavLink>
              <NavLink to="/developer/api" className={({ isActive }) => `portal-nav-link${isActive ? ' active' : ''}`}>
                {copy.apiTools}
              </NavLink>
              <a className="portal-nav-link portal-doc-link" href={API_DOCS_URL} target="_blank" rel="noreferrer">
                {copy.docs}<Icon name="external" size={14} />
              </a>
            </>
          )}
        </nav>
        <div className="portal-header-actions">
          <Link to="/notifications" className="header-icon-btn" aria-label={copy.notifications}>
            <svg aria-hidden="true" width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9" />
              <path d="M10.3 20a2 2 0 0 0 3.4 0" />
            </svg>
            {notifCount > 0 && <span className="notif-badge">{notifCount > 9 ? '9+' : notifCount}</span>}
            <span className="header-icon-label">{copy.notifications}</span>
          </Link>
          <Link to="/coming-soon/help" className="header-icon-btn" aria-label={copy.help}>
            <svg aria-hidden="true" width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.2a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2.2-2.5 3.6" />
              <path d="M12 16.7v.1" />
            </svg>
            <span className="header-icon-label">{copy.help}</span>
          </Link>
          <label className="language-control">
            <span className="sr-only">{copy.language}</span>
            <select value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
              <option value="en">EN</option>
              <option value="fr">FR</option>
            </select>
          </label>
          <div className="header-profile">
            <button
              type="button"
              className="header-profile-btn"
              aria-expanded={profileMenuOpen}
              onClick={() => setProfileMenuOpen((open) => !open)}
            >
              <span className="header-avatar" aria-hidden="true">{initials}</span>
              <span className="header-profile-copy">
                <strong>{identityUser.fullName}</strong>
                <small>{roleLabel}</small>
              </span>
              <span className="header-profile-chevron" aria-hidden="true">▾</span>
            </button>
            {profileMenuOpen && (
              <div className="profile-menu" role="menu">
                <Link role="menuitem" to="/profile" onClick={() => setProfileMenuOpen(false)}>{copy.myProfile}</Link>
                <button role="menuitem" type="button" onClick={onLogout}>{copy.signOut}</button>
              </div>
            )}
          </div>
        </div>
      </header>
      {isDeveloperPage && (
        <div className="developer-context">
          <span>{copy.apiTools}</span>
          <span>{copy.developerToolsNote}</span>
          {gatewayState === 'offline' && (
            <button type="button" className="text-button retry-link" onClick={retrySpec}>{copy.tryAgain}</button>
          )}
        </div>
      )}
      <main id="main-content" className="main-content main-content-portals">
        {children}
      </main>
      {isAdmin && (
        <footer className="app-footer app-footer-portals">
          <span>{copy.footer}</span>
          <span>API v1 · {operationCount} {copy.operations}</span>
        </footer>
      )}
    </div>
  );
}

function ContractUnavailable({
  language,
  loadError,
  retrySpec,
}: {
  language: Language;
  loadError: string | null;
  retrySpec: () => void;
}) {
  const copy = useCopy(language);
  return (
    <div className="contract-state page-enter" role="alert">
      <span className="contract-state-icon error"><Icon name="alert" size={22} /></span>
      <p className="eyebrow">{copy.gatewayStatus}</p>
      <h1>{copy.gatewayUnavailable}</h1>
      <p>{loadError ?? copy.gatewayHelp}</p>
      <button type="button" className="button button-primary" onClick={retrySpec}>
        {copy.tryAgain}<Icon name="arrow" size={16} />
      </button>
      <a className="contract-doc-link" href={API_DOCS_URL} target="_blank" rel="noreferrer">{copy.docs}</a>
    </div>
  );
}

function LegacyModuleRedirect() {
  const { moduleId } = useParams();
  return <Navigate to={`/developer/api/modules/${encodeURIComponent(moduleId ?? '')}`} replace />;
}

function HubPage({
  modules,
  operations,
  document,
  gatewayState,
  language,
}: {
  modules: ModuleDefinition[];
  operations: ApiOperationEntry[];
  document: OpenApiDocument;
  gatewayState: GatewayState;
  language: Language;
}) {
  const copy = useCopy(language);
  const availableModules = modules.filter((module) => module.available);
  const unavailableModules = modules.filter((module) => !module.available);

  return (
    <div className="page-enter">
      <div className="page-heading hub-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-line" />{copy.hubEyebrow}</p>
          <h1>{copy.hubTitle}</h1>
          <p className="page-subtitle">{copy.hubDescription}</p>
        </div>
        <div className="date-stamp">
          <span className="date-icon"><Icon name="calendar" size={17} /></span>
          <span>{getDisplayDate(language)}</span>
        </div>
      </div>

      <section className="welcome-panel" aria-label={copy.liveContract}>
        <div className="welcome-copy">
          <span className="welcome-kicker"><span className="welcome-spark" />{copy.liveContract}</span>
          <h2>{document.info.title}</h2>
          <p>{document.info.description || 'Explore ClinicCare services through the unified API Gateway.'}</p>
          <a className="welcome-link" href={API_DOCS_URL} target="_blank" rel="noreferrer">
            {copy.docs}<Icon name="arrow" size={16} />
          </a>
        </div>
        <div className="welcome-visual" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit-core"><span className="brand-mark"><span /></span></div>
          <span className="orbit-node node-one"><Icon name="patient" size={17} /></span>
          <span className="orbit-node node-two"><Icon name="calendar" size={17} /></span>
          <span className="orbit-node node-three"><Icon name="pharmacy" size={17} /></span>
        </div>
      </section>

      <section className="metric-grid" aria-label="API overview">
        <article className="metric-card">
          <div className="metric-icon metric-teal"><Icon name="clinical" size={18} /></div>
          <div className="metric-copy"><span>{copy.availableModules}</span><strong>{availableModules.length.toString().padStart(2, '0')}</strong></div>
          <span className="metric-footnote">{copy.allServices}</span>
        </article>
        <article className="metric-card">
          <div className="metric-icon metric-blue"><Icon name="reporting" size={18} /></div>
          <div className="metric-copy"><span>{copy.apiOperations}</span><strong>{operations.length.toString().padStart(2, '0')}</strong></div>
          <span className="metric-footnote">{document.info.version}</span>
        </article>
        <article className="metric-card">
          <div className={`metric-icon ${gatewayState === 'online' ? 'metric-green' : gatewayState === 'offline' ? 'metric-red' : 'metric-sand'}`}>
            <span className="metric-status-dot" />
          </div>
          <div className="metric-copy"><span>{copy.gatewayStatus}</span><strong className="metric-status-text">{gatewayState === 'online' ? copy.connected : gatewayState === 'offline' ? copy.disconnected : copy.checking}</strong></div>
          <span className="metric-footnote">/health</span>
        </article>
      </section>

      <div className="section-heading">
        <div>
          <p className="eyebrow">{copy.modules}</p>
          <h2>{copy.browseModules}</h2>
        </div>
        <span className="section-count">{availableModules.length} {copy.availableModules.toLowerCase()}</span>
      </div>
      <section className="module-grid" aria-label={copy.availableModules}>
        {availableModules.map((module, index) => {
          const count = operations.filter((operation) => operation.module === module.tag).length;
          return (
            <ModuleCard
              key={module.id}
              module={module}
              count={count}
              copy={copy}
              index={index}
            />
          );
        })}
      </section>

      <section className="unavailable-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Roadmap</p>
            <h2>More care areas</h2>
          </div>
          <span className="availability-note"><span className="small-status-dot" /> API not registered</span>
        </div>
        <div className="unavailable-grid">
          {unavailableModules.map((module) => (
            <div key={module.id} className="unavailable-card">
              <span className={`module-icon icon-${module.accent}`}><Icon name={module.icon} size={19} /></span>
              <div className="unavailable-copy">
                <strong>{module.shortName}</strong>
                <span>{module.description}</span>
              </div>
              <span className="unavailable-lock" title={copy.comingSoon}><Icon name="lock" size={15} /></span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ModuleCard({
  module,
  count,
  copy,
  index,
}: {
  module: ModuleDefinition;
  count: number;
  copy: (typeof translations)[Language];
  index: number;
}) {
  return (
    <Link
      to={`/developer/api/modules/${module.id}`}
      className={`module-card module-${module.accent}`}
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <div className="module-card-top">
        <span className={`module-icon icon-${module.accent}`}><Icon name={module.icon} size={20} /></span>
        <span className="module-card-arrow"><Icon name="arrow" size={17} /></span>
      </div>
      <div className="module-card-body">
        <span className="module-code">{module.name.split(' — ')[0] || copy.module}</span>
        <h3>{module.shortName}</h3>
        <p>{module.description}</p>
      </div>
      <div className="module-card-footer">
        <span>{count} {copy.operations}</span>
        <span>{copy.openModule}<Icon name="arrow" size={14} /></span>
      </div>
    </Link>
  );
}

function ModulePage({
  modules,
  operations,
  document,
  language,
  token,
}: {
  modules: ModuleDefinition[];
  operations: ApiOperationEntry[];
  document: OpenApiDocument;
  language: Language;
  token: string;
}) {
  const { moduleId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const copy = useCopy(language);
  const module = modules.find((item) => item.id === moduleId);
  const moduleOperations = useMemo(
    () => operations.filter((operation) => operation.module === module?.tag),
    [module, operations],
  );
  const query = searchParams.get('q') ?? '';
  const filter = (searchParams.get('view') as OperationFilter | null) ?? 'all';
  const selectedKey = searchParams.get('op');
  const [parameterValues, setParameterValues] = useState<string[]>([]);
  const [bodyValue, setBodyValue] = useState('');
  const [upload, setUpload] = useState<File | null>(null);
  const [requestState, setRequestState] = useState<'idle' | 'sending'>('idle');
  const [response, setResponse] = useState<{ status: number; body: string; correlationId?: string } | null>(null);
  const [requestError, setRequestError] = useState('');
  const [confirmationOpen, setConfirmationOpen] = useState(false);

  const selectedOperation = moduleOperations.find((item) => operationKey(item) === selectedKey);
  const parameters = selectedOperation?.operation.parameters ?? EMPTY_PARAMETERS;
  const mediaType = selectedOperation ? getOperationMediaType(selectedOperation.operation) : undefined;
  const requestSchema = selectedOperation
    ? getOperationSchema(selectedOperation.operation, mediaType)
    : undefined;
  const isBinaryBody = Boolean(
    mediaType &&
      (mediaType.startsWith('image/') || requestSchema?.format === 'binary'),
  );

  useEffect(() => {
    if (!selectedOperation) {
      setParameterValues([]);
      setBodyValue('');
      setUpload(null);
      setResponse(null);
      setRequestError('');
      return;
    }
    setParameterValues(parameters.map((parameter) => {
      const example = parameter.example ?? parameter.schema?.example ?? parameter.schema?.default;
      return example === undefined ? '' : String(example);
    }));
    const schema = getOperationSchema(selectedOperation.operation, mediaType);
    const example = selectedOperation.operation.requestBody?.content?.[mediaType ?? '']?.example
      ?? makeExample(schema, document);
    setBodyValue(schema || selectedOperation.operation.requestBody ? JSON.stringify(example, null, 2) : '');
    setUpload(null);
    setResponse(null);
    setRequestError('');
    setConfirmationOpen(false);
  }, [selectedKey, selectedOperation, document, mediaType, parameters]);

  if (!module || !module.available) {
    return <UnavailableModule module={module} language={language} />;
  }

  const visibleOperations = moduleOperations.filter((entry) => {
    const isWrite = isWriteOperation(entry.method);
    if (filter === 'read' && isWrite) return false;
    if (filter === 'write' && !isWrite) return false;
    if (!query.trim()) return true;
    const searchable = `${entry.path} ${entry.operation.summary ?? ''} ${entry.operation.description ?? ''} ${entry.method}`.toLowerCase();
    return searchable.includes(query.toLowerCase());
  });

  function updateSearch(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  }

  function updateFilter(value: OperationFilter) {
    const next = new URLSearchParams(searchParams);
    if (value === 'all') next.delete('view');
    else next.set('view', value);
    setSearchParams(next, { replace: true });
  }

  function selectOperation(entry: ApiOperationEntry) {
    const next = new URLSearchParams(searchParams);
    next.set('op', operationKey(entry));
    setSearchParams(next);
  }

  function closeOperation() {
    const next = new URLSearchParams(searchParams);
    next.delete('op');
    setSearchParams(next);
  }

  async function sendRequest() {
    if (!selectedOperation) return;
    setRequestError('');
    setResponse(null);

    const built = buildRequestUrl(
      selectedOperation.path,
      parameters.map((parameter, index) => ({ parameter, value: parameterValues[index] ?? '' })),
    );
    if (built.missingPathParameter) {
      setRequestError(`Enter a value for the path parameter “${built.missingPathParameter}”.`);
      return;
    }

    const headers: Record<string, string> = { Accept: 'application/json', ...built.headers };
    if (token) headers.Authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (selectedOperation.operation.requestBody) {
      if (isBinaryBody) {
        if (!upload) {
          setRequestError('Choose a file before sending this request.');
          return;
        }
        body = upload;
        if (mediaType) headers['Content-Type'] = mediaType;
      } else {
        try {
          body = bodyValue ? JSON.stringify(JSON.parse(bodyValue)) : undefined;
        } catch {
          setRequestError('Request body must be valid JSON.');
          return;
        }
        if (mediaType) headers['Content-Type'] = mediaType;
      }
    }

    setRequestState('sending');
    setConfirmationOpen(false);
    try {
      const result = await fetch(built.url, {
        method: selectedOperation.method.toUpperCase(),
        headers,
        body,
      });
      const rawBody = await result.text();
      let formattedBody = rawBody || copy.responseEmpty;
      if (rawBody) {
        try {
          formattedBody = JSON.stringify(JSON.parse(rawBody), null, 2);
        } catch {
          formattedBody = rawBody;
        }
      }
      setResponse({
        status: result.status,
        body: formattedBody,
        correlationId: result.headers.get('x-correlation-id') ?? undefined,
      });
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'Network request could not be completed.');
    } finally {
      setRequestState('idle');
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOperation || requestState === 'sending') return;
    if (isWriteOperation(selectedOperation.method)) {
      setConfirmationOpen(true);
      return;
    }
    void sendRequest();
  }

  return (
    <div className="page-enter module-page">
      <div className="module-page-heading">
        <div className="module-heading-left">
          <Link className="back-link" to="/"><Icon name="arrow" size={16} />{copy.backToHub}</Link>
          <div className={`module-icon icon-${module.accent} module-title-icon`}><Icon name={module.icon} size={22} /></div>
          <div>
            <p className="eyebrow">{module.name.split(' — ')[0]} · {copy.workspace}</p>
            <h1>{module.shortName}</h1>
            <p className="page-subtitle">{module.description}</p>
          </div>
        </div>
        <div className="module-heading-meta">
          <span className="live-contract-pill"><span className="small-status-dot" />{moduleOperations.length} {copy.operations}</span>
          <a className="outline-button" href={API_DOCS_URL} target="_blank" rel="noreferrer"><Icon name="external" size={15} />{copy.docs}</a>
        </div>
      </div>

      <div className="module-summary-strip">
        <div><span className="summary-label">{copy.allOperations}</span><strong>{moduleOperations.length.toString().padStart(2, '0')}</strong></div>
        <div><span className="summary-label">{copy.readOnly}</span><strong>{moduleOperations.filter((entry) => entry.method === 'get').length.toString().padStart(2, '0')}</strong></div>
        <div><span className="summary-label">{copy.changesData}</span><strong>{moduleOperations.filter((entry) => isWriteOperation(entry.method)).length.toString().padStart(2, '0')}</strong></div>
        <div className="summary-contract"><span className="summary-label">{copy.liveContract}</span><strong>OpenAPI {document.openapi}</strong></div>
      </div>

      <div className={`operation-workspace${selectedOperation ? ' has-selection' : ''}`}>
        <section className="operation-list-panel" aria-label={`${module.shortName} ${copy.operations}`}>
          <div className="operation-list-header">
            <div>
              <h2>{copy.allOperations}</h2>
              <span>{visibleOperations.length} {copy.operations}</span>
            </div>
          </div>
          <label className="operation-search">
            <Icon name="search" size={17} />
            <span className="sr-only">{copy.search}</span>
            <input
              type="search"
              name="operation-search"
              autoComplete="off"
              placeholder={copy.searchOperations}
              value={query}
              onChange={(event) => updateSearch(event.target.value)}
            />
          </label>
          <div className="operation-filters" role="group" aria-label={copy.allOperations}>
            {(['all', 'read', 'write'] as const).map((option) => (
              <button
                type="button"
                key={option}
                className={`filter-pill${filter === option ? ' selected' : ''}`}
                aria-pressed={filter === option}
                onClick={() => updateFilter(option)}
              >
                {option === 'all' ? copy.allOperations : option === 'read' ? copy.readOperations : copy.writeOperations}
              </button>
            ))}
          </div>
          <div className="operation-list">
            {visibleOperations.map((entry) => (
              <OperationRow
                key={operationKey(entry)}
                entry={entry}
                selected={operationKey(entry) === selectedKey}
                onSelect={() => selectOperation(entry)}
              />
            ))}
            {visibleOperations.length === 0 && <p className="empty-list">{copy.noResults}</p>}
          </div>
        </section>

        <section className="request-panel" aria-label={copy.request}>
          {!selectedOperation ? (
            <div className="request-empty">
              <div className="empty-illustration"><Icon name={module.icon} size={28} /></div>
              <h2>{copy.selectOperation}</h2>
              <p>{copy.selectOperationHint}</p>
              <span className="empty-openapi"><span className="small-status-dot" />{copy.liveContract}</span>
            </div>
          ) : (
            <div className="request-detail">
              <div className="request-panel-top">
                <span className="request-kicker">{copy.request}</span>
                <button type="button" className="icon-button" aria-label={copy.close} onClick={closeOperation}><Icon name="close" size={18} /></button>
              </div>
              <div className="request-title-row">
                <span className={getMethodStyle(selectedOperation.method)}>{selectedOperation.method.toUpperCase()}</span>
                <h2>{selectedOperation.operation.summary || selectedOperation.path}</h2>
              </div>
              <code className="request-path">{selectedOperation.path}</code>
              {selectedOperation.operation.description && <p className="request-description">{cleanDescription(selectedOperation.operation.description)}</p>}
              {isProposedOperation(selectedOperation.operation) && (
                <div className="notice notice-warning"><Icon name="alert" size={17} /><span>{copy.proposedNotice}</span></div>
              )}
              {hasBearerAuth(selectedOperation.operation) && !token && (
                <div className="notice notice-info"><Icon name="lock" size={16} /><span>{copy.bearerHint}</span></div>
              )}
              <div className="notice notice-private"><Icon name="identity" size={16} /><span>{copy.sensitiveNotice}</span></div>

              <form className="request-form" onSubmit={onSubmit}>
                {parameters.length > 0 && (
                  <fieldset className="form-section">
                    <legend>{copy.parameters}</legend>
                    <div className="parameter-grid">
                      {parameters.map((parameter, index) => (
                        <ParameterField
                          key={`${parameter.in ?? 'query'}-${parameter.name ?? index}`}
                          parameter={parameter}
                          index={index}
                          value={parameterValues[index] ?? ''}
                          onChange={(value) => setParameterValues((current) => current.map((item, currentIndex) => currentIndex === index ? value : item))}
                          copy={copy}
                        />
                      ))}
                    </div>
                  </fieldset>
                )}
                {selectedOperation.operation.requestBody && (
                  <fieldset className="form-section">
                    <legend>{copy.requestBody}</legend>
                    {selectedOperation.operation.requestBody.description && (
                      <p className="field-description">{selectedOperation.operation.requestBody.description}</p>
                    )}
                    {isBinaryBody ? (
                      <label className="field-label">
                        <span>{selectedOperation.operation.requestBody.required ? copy.required : copy.optional}</span>
                        <input type="file" name="request-file" onChange={(event) => setUpload(event.target.files?.[0] ?? null)} />
                      </label>
                    ) : (
                      <label className="field-label">
                        <span>JSON <span className="field-optional">{selectedOperation.operation.requestBody.required ? copy.required : copy.optional}</span></span>
                        <textarea
                          name="request-body"
                          className="json-editor"
                          spellCheck={false}
                          autoComplete="off"
                          value={bodyValue}
                          onChange={(event) => setBodyValue(event.target.value)}
                          rows={8}
                        />
                      </label>
                    )}
                  </fieldset>
                )}

                {requestError && <p className="inline-error" role="alert">{requestError}</p>}

                {confirmationOpen && (
                  <div className="confirm-card" role="group" aria-label={copy.changesData}>
                    <div className="confirm-icon"><Icon name="alert" size={18} /></div>
                    <div className="confirm-copy">
                      <strong>{copy.changesData}</strong>
                      <span>{selectedOperation.operation.summary || selectedOperation.path}</span>
                    </div>
                    <button className="button button-primary confirm-send" type="button" disabled={requestState === 'sending'} onClick={() => void sendRequest()}>
                      {requestState === 'sending' ? copy.sending : copy.confirmSend}
                    </button>
                    <button className="text-button" type="button" onClick={() => setConfirmationOpen(false)}>{copy.cancel}</button>
                  </div>
                )}

                {!confirmationOpen && (
                  <button className="button button-primary send-button" type="submit" disabled={requestState === 'sending'}>
                    <span>{requestState === 'sending' ? copy.sending : isWriteOperation(selectedOperation.method) ? copy.reviewRequest : copy.sendRequest}</span>
                    {requestState === 'sending' ? <span className="button-spinner" /> : <Icon name="arrow" size={16} />}
                  </button>
                )}
              </form>

              {response && (
                <section className="response-card" aria-live="polite">
                  <div className="response-heading">
                    <div><span className="response-kicker">{copy.response}</span><strong>{response.status}</strong><span className={`response-state${response.status < 400 ? ' success' : ' failure'}`}>{response.status < 400 ? 'OK' : copy.requestFailed}</span></div>
                    {response.correlationId && <code title="Correlation ID">{response.correlationId}</code>}
                  </div>
                  <pre>{response.body}</pre>
                </section>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function OperationRow({
  entry,
  selected,
  onSelect,
}: {
  entry: ApiOperationEntry;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" className={`operation-row${selected ? ' selected' : ''}`} onClick={onSelect} aria-pressed={selected}>
      <span className={getMethodStyle(entry.method)}>{entry.method.toUpperCase()}</span>
      <span className="operation-row-copy">
        <strong>{entry.operation.summary || entry.path}</strong>
        <code>{entry.path}</code>
      </span>
      {isProposedOperation(entry.operation) && <span className="proposed-tag">Proposed</span>}
      <Icon name="arrow" size={15} />
    </button>
  );
}

function ParameterField({
  parameter,
  index,
  value,
  onChange,
  copy,
}: {
  parameter: OpenApiParameter;
  index: number;
  value: string;
  onChange: (value: string) => void;
  copy: (typeof translations)[Language];
}) {
  const name = parameter.name || `parameter-${index + 1}`;
  const label = name.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
  const requiredText = parameter.required ? copy.required : copy.optional;
  return (
    <label className="field-label">
      <span>{label}<span className="field-optional">{parameter.in} · {requiredText}</span></span>
      <input
        type={parameter.schema?.type === 'integer' || parameter.schema?.type === 'number' ? 'number' : parameter.schema?.format === 'date' ? 'date' : 'text'}
        name={`${parameter.in ?? 'query'}-${name}`}
        autoComplete="off"
        required={Boolean(parameter.required)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={parameter.description || `${label}…`}
      />
      {parameter.description && <small className="field-description">{parameter.description}</small>}
    </label>
  );
}

function UnavailableModule({ module, language }: { module?: ModuleDefinition; language: Language }) {
  const copy = useCopy(language);
  return (
    <div className="page-enter unavailable-page">
      <Link className="back-link" to="/"><Icon name="arrow" size={16} />{copy.backToHub}</Link>
      <span className="unavailable-large"><Icon name={module?.icon ?? 'clinical'} size={26} /></span>
      <p className="eyebrow">{module?.name ?? copy.module}</p>
      <h1>{copy.comingSoon}</h1>
      <p>{copy.comingSoonHint}</p>
      <Link className="button button-primary" to="/">{copy.browseModules}<Icon name="arrow" size={16} /></Link>
    </div>
  );
}

function ErrorPage({ language }: { language: Language }) {
  const copy = useCopy(language);
  return (
    <div className="page-enter unavailable-page">
      <Link className="back-link" to="/"><Icon name="arrow" size={16} />{copy.backToHub}</Link>
      <span className="unavailable-large"><Icon name="search" size={26} /></span>
      <p className="eyebrow">404</p>
      <h1>Page not found</h1>
      <p>This ClinicCare workspace does not exist.</p>
      <Link className="button button-primary" to="/">{copy.backToHub}<Icon name="arrow" size={16} /></Link>
    </div>
  );
}

function operationKey(entry: ApiOperationEntry) {
  return `${entry.method.toUpperCase()} ${entry.path}`;
}

function cleanDescription(description: string) {
  return description.replace(/\*\*/g, '').replace(/`/g, '');
}

function AuthenticatedApp({ identityUser, onLogout, onUserUpdate }: { identityUser: IdentityUser; onLogout: () => void; onUserUpdate: (user: IdentityUser) => void }) {
  const [document, setDocument] = useState<OpenApiDocument | null>(null);
  const [loadError, setLoadError] = useState('');
  const [gatewayState, setGatewayState] = useState<GatewayState>('checking');
  const [language, setLanguage] = useState<Language>('en');
  const [token, setToken] = useState(() => sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '');
  const [reloadCounter, setReloadCounter] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    setGatewayState('checking');
    Promise.all([
      fetchOpenApi(controller.signal),
      checkGateway(controller.signal).catch(() => false),
    ])
      .then(([spec, isOnline]) => {
        setDocument(spec);
        setGatewayState(isOnline ? 'online' : 'offline');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : 'Unknown Gateway error.');
        setGatewayState('offline');
      });
    return () => controller.abort();
  }, [reloadCounter]);

  useEffect(() => {
    const updateToken = () => setToken(sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '');
    window.addEventListener('cliniccare-session-updated', updateToken);
    return () => window.removeEventListener('cliniccare-session-updated', updateToken);
  }, []);

  const operations = useMemo(() => document ? listOperations(document) : [], [document]);
  const availableModules = MODULES;
  const copy = useCopy(language);

  function retrySpec() {
    setDocument(null);
    setReloadCounter((count) => count + 1);
  }

  return (
    <>
      <AppShell
        operationCount={operations.length}
        gatewayState={gatewayState}
        language={language}
        setLanguage={setLanguage}
        retrySpec={retrySpec}
        identityUser={identityUser}
        onLogout={onLogout}
      >
        {loadError && !document && (
          <div className="sr-only" role="status" aria-live="polite">{copy.gatewayUnavailable}: {loadError}</div>
        )}
        <Routes>
          <Route
            path="/"
            element={identityUser.profiles.includes('ADMIN')
              ? <AdminWorkspace user={identityUser} onLogout={onLogout} onUserUpdate={onUserUpdate} language={language} />
              : <DashboardHome user={identityUser} language={language} />}
          />
          <Route path="/notifications" element={<NotificationsPage language={language} />} />
          <Route path="/profile" element={<ProfilePage user={identityUser} language={language} onUserUpdate={onUserUpdate} />} />
          <Route path="/security" element={identityUser.profiles.includes('ADMIN')
            ? <SecurityPage language={language} />
            : <Navigate to="/" replace />} />
          <Route path="/backups" element={identityUser.profiles.includes('ADMIN')
            ? <BackupPage language={language} />
            : <Navigate to="/" replace />} />
          <Route path="/coming-soon/:moduleKey" element={<ComingSoonPage language={language} />} />
          <Route path="/admin" element={identityUser.profiles.includes('ADMIN')
            ? <AdminWorkspace user={identityUser} onLogout={onLogout} onUserUpdate={onUserUpdate} language={language} />
            : <Navigate to="/" replace />} />
          <Route
            path="/billing"
            element={(identityUser.profiles.includes('ADMIN') || identityUser.roles.includes('CASHIER')) &&
              BILLING_ENTRY_PERMISSIONS.some((permission) => identityUser.permissions.includes(permission))
              ? <BillingWorkspacePage
                  language={language}
                  permissions={identityUser.permissions}
                  isAdmin={identityUser.profiles.includes('ADMIN')}
                  isCashier={identityUser.profiles.includes('CASHIER')}
                  backTo={identityUser.profiles.includes('ADMIN') ? '/admin' : '/'}
                />
              : <Navigate to="/" replace />}
          />
          <Route
            path="/portals/:portalId/work/:areaId"
            element={<PortalWorkspacePage language={language} operations={operations} contractAvailable={Boolean(document)} permissions={identityUser.permissions} document={document} activeRole={identityUser.activeRole ?? identityUser.role} />}
          />
          <Route
            path="/developer/api"
            element={!identityUser.profiles.includes('ADMIN')
              ? <Navigate to="/" replace />
              : document
                ? <HubPage modules={availableModules} operations={operations} document={document} gatewayState={gatewayState} language={language} />
                : <ContractUnavailable language={language} loadError={loadError} retrySpec={retrySpec} />}
          />
          <Route
            path="/developer/api/modules/:moduleId"
            element={!identityUser.profiles.includes('ADMIN')
              ? <Navigate to="/" replace />
              : document
                ? <ModulePage modules={availableModules} operations={operations} document={document} language={language} token={token} />
                : <ContractUnavailable language={language} loadError={loadError} retrySpec={retrySpec} />}
          />
          <Route path="/modules/:moduleId" element={<LegacyModuleRedirect />} />
          <Route path="*" element={<ErrorPage language={language} />} />
        </Routes>
      </AppShell>
    </>
  );
}

export default function App() {
  const [identityUser, setIdentityUser] = useState<IdentityUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [language, setLanguage] = useState<'en' | 'fr'>('en');
  const location = useLocation();

  useEffect(() => {
    let active = true;
    async function readCurrentUser() {
      const readMe = async () => identityRequest<{ user: IdentityUser }>(
        '/api/v1/auth/me',
        sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? '',
      );
      try {
        const result = await readMe();
        if (active) setIdentityUser(result.user);
      } catch {
        const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
        if (!refreshToken) {
          clearIdentitySession();
          if (active) setIdentityUser(null);
          return;
        }
        try {
          const renewed = await identityRequest<{ accessToken: string; refreshToken: string }>(
            '/api/v1/auth/refresh',
            undefined,
            { refreshToken },
          );
          saveIdentityTokens(renewed);
          const result = await readMe();
          if (active) setIdentityUser(result.user);
        } catch {
          clearIdentitySession();
          if (active) setIdentityUser(null);
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    if (!sessionStorage.getItem(ACCESS_TOKEN_KEY)) {
      setCheckingSession(false);
      return () => { active = false; };
    }
    void readCurrentUser();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!identityUser) return undefined;
    const refreshSession = async () => {
      const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
      if (!refreshToken) return;
      try {
        const renewed = await identityRequest<{ accessToken: string; refreshToken: string }>(
          '/api/v1/auth/refresh',
          undefined,
          { refreshToken },
        );
        saveIdentityTokens(renewed);
      } catch {
        clearIdentitySession();
        setIdentityUser(null);
      }
    };
    const timer = window.setInterval(() => { void refreshSession(); }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [identityUser?.userId]);

  function logout() {
    const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
    const accessToken = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (refreshToken && accessToken) {
      void identityRequest('/api/v1/auth/logout', accessToken, { refreshToken }).catch(() => {
        window.alert('Your browser session was cleared, but the server could not revoke it. Please contact your administrator if this is a shared device.');
      });
    }
    clearIdentitySession();
    setIdentityUser(null);
  }

  if (location.pathname === '/activate') return <IdentityEntry onAuthenticated={setIdentityUser} language={language} />;
  if (checkingSession) return <main className="identity-loading" role="status">Loading your secure workspace…</main>;
  if (!identityUser) return <IdentityEntry onAuthenticated={setIdentityUser} language={language} />;
  return <AuthenticatedApp identityUser={identityUser} onLogout={logout} onUserUpdate={setIdentityUser} />;
}
