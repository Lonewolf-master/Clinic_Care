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
