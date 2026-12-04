/**
 * English / French messages for API errors (SRS-LOC-01/02, SRS-USE-02). The language comes
 * from Accept-Language: any "fr" preference gives French, everything else English.
 * Messages never include PHI, credentials or which login field was wrong (SRS-ERR-07).
 */
const MESSAGES = {
  en: {
    INVALID_CREDENTIALS: 'Invalid username or password',
    AUTH_REQUIRED: 'Authentication is required',
    TOKEN_INVALID: 'The token is invalid, expired or revoked',
    FORBIDDEN: 'You do not have permission to perform this action',
    ACCOUNT_LOCKED: 'This account is locked. Contact an administrator.',
    PASSWORD_CHANGE_REQUIRED: 'You must change your password before continuing',
    NOT_FOUND: 'The requested resource was not found',
    ROUTE_NOT_FOUND: 'No such endpoint',
    DUPLICATE_USERNAME: 'That username is already taken',
    VALIDATION: 'Some fields are invalid',
    INVALID_JSON: 'The request body is not valid JSON',
    INTERNAL: 'An unexpected error occurred',
    SERVICE_UNAVAILABLE: 'The service is not available',
    NOT_READY: 'The service is not ready',
    // field messages
    REQUIRED: 'is required',
    PASSWORD_RULES: 'Password must be at least 8 characters with 1 uppercase letter, 1 digit and 1 special character',
    PASSWORD_TOO_LONG: 'Password must be at most 72 bytes',
    PASSWORD_REUSED: 'The new password must be different from the current one',
    CURRENT_PASSWORD_WRONG: 'The current password is incorrect',
    USERNAME_FORMAT: 'Username must be 4–50 characters: lowercase letters, digits and _',
    INTERNAL_AUTH_REQUIRED: 'A valid internal service token is required',
    MFA_CODE_INVALID: 'Invalid verification code',
    MFA_NOT_SET_UP: 'Two-step verification is not set up yet: call /auth/mfa/setup first',
    MFA_ALREADY_ENROLLED: 'Two-step verification is already set up. Ask an administrator to reset it.',
    SELF_CHANGE_FORBIDDEN: 'Administrators cannot deactivate, demote or reset their own account',
    LAST_ADMIN: 'At least one active administrator must remain',
    EVENT_ALREADY_PROCESSED: 'This event was already recorded',
    // field messages
    INVALID_VALUE: 'has an invalid value',
    INVALID_UUID: 'must be a UUID',
    INVALID_DATE: 'must be an ISO 8601 date-time',
    INVALID_ROLE: 'must be one of DOCTOR, NURSE, LABORATORY, PHARMACY, CASHIER, ADMIN',
    INVALID_BOOLEAN: 'must be true or false',
    INVALID_EMAIL: 'must be a valid email address',
    TOO_LONG: 'is too long',
    NOTHING_TO_UPDATE: 'Provide at least one of role, fullName, email, isActive',
    DATE_RANGE: 'must not be before from',
    FORMAT_UNSUPPORTED: 'Only csv is supported for now',
  },
  fr: {
    INVALID_CREDENTIALS: "Nom d'utilisateur ou mot de passe invalide",
    AUTH_REQUIRED: 'Authentification requise',
    TOKEN_INVALID: 'Le jeton est invalide, expiré ou révoqué',
    FORBIDDEN: "Vous n'avez pas l'autorisation d'effectuer cette action",
    ACCOUNT_LOCKED: 'Ce compte est verrouillé. Contactez un administrateur.',
    PASSWORD_CHANGE_REQUIRED: 'Vous devez changer votre mot de passe avant de continuer',
    NOT_FOUND: "La ressource demandée n'existe pas",
    ROUTE_NOT_FOUND: 'Point de terminaison inconnu',
    DUPLICATE_USERNAME: "Ce nom d'utilisateur est déjà pris",
    VALIDATION: 'Certains champs sont invalides',
    INVALID_JSON: "Le corps de la requête n'est pas un JSON valide",
    INTERNAL: "Une erreur inattendue s'est produite",
    SERVICE_UNAVAILABLE: "Le service n'est pas disponible",
    NOT_READY: "Le service n'est pas prêt",
    REQUIRED: 'est obligatoire',
    PASSWORD_RULES: 'Le mot de passe doit contenir au moins 8 caractères dont 1 majuscule, 1 chiffre et 1 caractère spécial',
    PASSWORD_TOO_LONG: 'Le mot de passe ne doit pas dépasser 72 octets',
    PASSWORD_REUSED: "Le nouveau mot de passe doit être différent de l'actuel",
    CURRENT_PASSWORD_WRONG: 'Le mot de passe actuel est incorrect',
    USERNAME_FORMAT: "Le nom d'utilisateur doit compter 4 à 50 caractères : lettres minuscules, chiffres et _",
    INTERNAL_AUTH_REQUIRED: 'Un jeton de service interne valide est requis',
    MFA_CODE_INVALID: 'Code de vérification invalide',
    MFA_NOT_SET_UP: "La vérification en deux étapes n'est pas encore configurée : appelez d'abord /auth/mfa/setup",
    MFA_ALREADY_ENROLLED: 'La vérification en deux étapes est déjà configurée. Demandez à un administrateur de la réinitialiser.',
    SELF_CHANGE_FORBIDDEN: 'Un administrateur ne peut pas désactiver, rétrograder ou réinitialiser son propre compte',
    LAST_ADMIN: 'Au moins un administrateur actif doit rester',
    EVENT_ALREADY_PROCESSED: 'Cet événement a déjà été enregistré',
    INVALID_VALUE: 'a une valeur invalide',
    INVALID_UUID: 'doit être un UUID',
    INVALID_DATE: 'doit être une date-heure ISO 8601',
    INVALID_ROLE: 'doit être DOCTOR, NURSE, LABORATORY, PHARMACY, CASHIER ou ADMIN',
    INVALID_BOOLEAN: 'doit être true ou false',
    INVALID_EMAIL: 'doit être une adresse e-mail valide',
    TOO_LONG: 'est trop long',
    NOTHING_TO_UPDATE: 'Indiquez au moins role, fullName, email ou isActive',
    DATE_RANGE: 'ne doit pas être antérieur à from',
    FORMAT_UNSUPPORTED: 'Seul le format csv est pris en charge pour le moment',
  },
};

export function languageOf(req) {
  return /(^|,)\s*fr\b/i.test(req?.get?.('accept-language') ?? '') ? 'fr' : 'en';
}

/** Message for `key` in the request's language; unknown keys are returned unchanged. */
export function t(req, key) {
  const lang = languageOf(req);
  return MESSAGES[lang][key] ?? MESSAGES.en[key] ?? key;
}
