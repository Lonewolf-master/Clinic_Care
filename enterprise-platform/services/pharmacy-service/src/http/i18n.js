/**
 * English / French API messages (SRS-LOC-01/02). Language from Accept-Language: any "fr"
 * preference gives French. Messages never contain PHI (SRS-SEC-12, SRS-ERR-08); a drug name is
 * formulary data, not PHI, so it may appear.
 */
const MESSAGES = {
  en: {
    AUTH_REQUIRED: 'Authentication is required',
    TOKEN_INVALID: 'The token is invalid, expired or revoked',
    FORBIDDEN: 'You do not have permission to perform this action',
    INTERNAL_AUTH_REQUIRED: 'A valid internal service token is required',
    NOT_FOUND: 'The requested resource was not found',
    DRUG_NOT_FOUND: 'Drug not found',
    PRESCRIPTION_NOT_FOUND: 'Prescription not found',
    ROUTE_NOT_FOUND: 'No such endpoint',
    DUPLICATE_DRUG: 'An active drug with this name already exists',
    VALIDATION: 'Some fields are invalid',
    INVALID_JSON: 'The request body is not valid JSON',
    INTERNAL: 'An unexpected error occurred',
    NOT_READY: 'The service is not ready',
    DRUG_INACTIVE: 'Drug {drugName} is inactive and cannot be used for stock movements or dispensing',
    STOCK_NEGATIVE: 'Cannot remove {quantity} of {drugName}: current stock is {currentStock}',
    // field messages
    REQUIRED: 'is required',
    TOO_LONG: 'is too long',
    INVALID_VALUE: 'has an invalid value',
    INVALID_UUID: 'must be a UUID',
    INVALID_DATE: 'must be an ISO 8601 date-time',
    DATE_RANGE: 'must not be before from',
    INVALID_BOOLEAN: 'must be true or false',
    POSITIVE_INTEGER: 'must be a whole number greater than 0',
    NON_NEGATIVE_INTEGER: 'must be a whole number of 0 or more',
    NON_ZERO_INTEGER: 'must be a whole number other than 0',
    NOTHING_TO_UPDATE: 'Provide at least one field to change',
    UNKNOWN_FIELD: 'is not a field that can be changed',
    WRITE_OFF_NEGATIVE: 'must be negative for EXPIRED and DAMAGED (stock removed)',
    MOVEMENT_TYPE: 'must be ADJUSTED, EXPIRED or DAMAGED',
    MOVEMENT_FILTER: 'must be RECEIVED, DISPENSED, ADJUSTED, EXPIRED or DAMAGED',
    QUANTITY_TOO_LARGE: 'must be at most 1000000 per movement',
  },
  fr: {
    AUTH_REQUIRED: 'Authentification requise',
    TOKEN_INVALID: 'Le jeton est invalide, expiré ou révoqué',
    FORBIDDEN: "Vous n'avez pas l'autorisation d'effectuer cette action",
    INTERNAL_AUTH_REQUIRED: 'Un jeton de service interne valide est requis',
    NOT_FOUND: "La ressource demandée n'existe pas",
    DRUG_NOT_FOUND: 'Médicament introuvable',
    PRESCRIPTION_NOT_FOUND: 'Ordonnance introuvable',
    ROUTE_NOT_FOUND: 'Point de terminaison inconnu',
    DUPLICATE_DRUG: 'Un médicament actif porte déjà ce nom',
    VALIDATION: 'Certains champs sont invalides',
    INVALID_JSON: "Le corps de la requête n'est pas un JSON valide",
    INTERNAL: "Une erreur inattendue s'est produite",
    NOT_READY: "Le service n'est pas prêt",
    DRUG_INACTIVE: 'Le médicament {drugName} est inactif et ne peut pas être utilisé pour un mouvement de stock ou une délivrance',
    STOCK_NEGATIVE: 'Impossible de retirer {quantity} de {drugName} : le stock actuel est de {currentStock}',
    REQUIRED: 'est obligatoire',
    TOO_LONG: 'est trop long',
    INVALID_VALUE: 'a une valeur invalide',
    INVALID_UUID: 'doit être un UUID',
    INVALID_DATE: 'doit être une date-heure ISO 8601',
    DATE_RANGE: 'ne doit pas être antérieur à from',
    INVALID_BOOLEAN: 'doit être true ou false',
    POSITIVE_INTEGER: 'doit être un nombre entier supérieur à 0',
    NON_NEGATIVE_INTEGER: 'doit être un nombre entier positif ou nul',
    NON_ZERO_INTEGER: 'doit être un nombre entier différent de 0',
    NOTHING_TO_UPDATE: 'Indiquez au moins un champ à modifier',
    UNKNOWN_FIELD: "n'est pas un champ modifiable",
    WRITE_OFF_NEGATIVE: 'doit être négatif pour EXPIRED et DAMAGED (stock retiré)',
    MOVEMENT_TYPE: 'doit être ADJUSTED, EXPIRED ou DAMAGED',
    MOVEMENT_FILTER: 'doit être RECEIVED, DISPENSED, ADJUSTED, EXPIRED ou DAMAGED',
    QUANTITY_TOO_LARGE: 'doit être au plus 1000000 par mouvement',
  },
};

export function languageOf(req) {
  return /(^|,)\s*fr\b/i.test(req?.get?.('accept-language') ?? '') ? 'fr' : 'en';
}

/** Message for `key` in the request's language, with {placeholders} filled from params. */
export function t(req, key, params = {}) {
  const template = MESSAGES[languageOf(req)][key] ?? MESSAGES.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (m, name) => (params[name] === undefined ? m : String(params[name])));
}
