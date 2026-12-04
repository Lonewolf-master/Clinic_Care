/**
 * English / French API messages (SRS-LOC-01/02). Language from Accept-Language: any "fr"
 * preference gives French. Messages never contain PHI (SRS-SEC-12, SRS-ERR-08): a submitted
 * result value is never echoed back in an error.
 */
const MESSAGES = {
  en: {
    AUTH_REQUIRED: 'Authentication is required',
    TOKEN_INVALID: 'The token is invalid, expired or revoked',
    FORBIDDEN: 'You do not have permission to perform this action',
    INTERNAL_AUTH_REQUIRED: 'A valid internal service token is required',
    NOT_FOUND: 'The requested resource was not found',
    TEST_NOT_FOUND: 'Test not found in the catalogue',
    LAB_REQUEST_NOT_FOUND: 'Lab request not found',
    ROUTE_NOT_FOUND: 'No such endpoint',
    DUPLICATE_TEST_CODE: 'An active test with this code already exists',
    VALIDATION: 'Some fields are invalid',
    INVALID_JSON: 'The request body is not valid JSON',
    INTERNAL: 'An unexpected error occurred',
    NOT_READY: 'The service is not ready',
    INVALID_TRANSITION: 'A lab request that is {from} cannot become {to}',
    ADMIN_CANCEL_ONLY: 'Admin may only cancel a lab request',
    RESULT_NOT_EDITABLE: 'A result can only be entered while the request is SPECIMEN_RECEIVED, IN_PROGRESS or RESULT_PENDING_VALIDATION; it is {status}',
    NOT_PENDING_VALIDATION: 'Only a result pending validation can be validated; the request is {status}',
    REPORT_NOT_AVAILABLE: 'A report is only available once the result is released; the request is {status}',
    OUT_OF_RANGE: 'Result is outside the reference range ({low}–{high} {unit}). This may indicate a critical value. Confirm to proceed.',
    // field messages
    REQUIRED: 'is required',
    TOO_LONG: 'is too long',
    INVALID_VALUE: 'has an invalid value',
    INVALID_UUID: 'must be a UUID',
    INVALID_DATE: 'must be an ISO 8601 date-time',
    INVALID_BOOLEAN: 'must be true or false',
    INVALID_NUMBER: 'must be a number',
    POSITIVE_INTEGER: 'must be a whole number greater than 0',
    NOTHING_TO_UPDATE: 'Provide at least one field to change',
    UNKNOWN_FIELD: 'is not a field that can be changed',
    TEST_CODE_FORMAT: 'must be 1–20 letters, digits, - or _',
    RANGE_ORDER: 'must be greater than referenceRangeLow',
    RANGE_UNIT_REQUIRED: 'is required when a reference range is set',
    STATUS_VALUE: 'must be SPECIMEN_RECEIVED, IN_PROGRESS or CANCELLED',
    STATUS_FILTER: 'must be REQUESTED, SPECIMEN_RECEIVED, IN_PROGRESS, RESULT_PENDING_VALIDATION, VALIDATED, AVAILABLE or CANCELLED',
    URGENCY_VALUE: 'must be ROUTINE, URGENT or STAT',
    IN_FUTURE: 'must not be in the future',
    UNKNOWN_TEST: 'is not a test in the catalogue',
    EVENT_TYPE: 'is not an event type this service consumes',
    INVALID_OBJECT: 'must be an object',
    INVALID_URL: 'must be an http(s) URL',
    RESULT_REQUIRED: 'Provide resultValue or resultFileUrl',
  },
  fr: {
    AUTH_REQUIRED: 'Authentification requise',
    TOKEN_INVALID: 'Le jeton est invalide, expiré ou révoqué',
    FORBIDDEN: "Vous n'avez pas l'autorisation d'effectuer cette action",
    INTERNAL_AUTH_REQUIRED: 'Un jeton de service interne valide est requis',
    NOT_FOUND: "La ressource demandée n'existe pas",
    TEST_NOT_FOUND: 'Examen introuvable dans le catalogue',
    LAB_REQUEST_NOT_FOUND: "Demande d'examen introuvable",
    ROUTE_NOT_FOUND: 'Point de terminaison inconnu',
    DUPLICATE_TEST_CODE: 'Un examen actif avec ce code existe déjà',
    VALIDATION: 'Certains champs sont invalides',
    INVALID_JSON: "Le corps de la requête n'est pas un JSON valide",
    INTERNAL: "Une erreur inattendue s'est produite",
    NOT_READY: "Le service n'est pas prêt",
    INVALID_TRANSITION: "Une demande d'examen {from} ne peut pas passer à {to}",
    ADMIN_CANCEL_ONLY: "L'administrateur peut seulement annuler une demande d'examen",
    RESULT_NOT_EDITABLE: "Un résultat ne peut être saisi que si la demande est SPECIMEN_RECEIVED, IN_PROGRESS ou RESULT_PENDING_VALIDATION ; elle est {status}",
    NOT_PENDING_VALIDATION: 'Seul un résultat en attente de validation peut être validé ; la demande est {status}',
    REPORT_NOT_AVAILABLE: 'Le compte rendu n\'est disponible qu\'après la diffusion du résultat ; la demande est {status}',
    OUT_OF_RANGE: 'Le résultat est hors de l\'intervalle de référence ({low}–{high} {unit}). Il peut s\'agir d\'une valeur critique. Confirmez pour continuer.',
    REQUIRED: 'est obligatoire',
    TOO_LONG: 'est trop long',
    INVALID_VALUE: 'a une valeur invalide',
    INVALID_UUID: 'doit être un UUID',
    INVALID_DATE: 'doit être une date-heure ISO 8601',
    INVALID_BOOLEAN: 'doit être true ou false',
    INVALID_NUMBER: 'doit être un nombre',
    POSITIVE_INTEGER: 'doit être un nombre entier supérieur à 0',
    NOTHING_TO_UPDATE: 'Indiquez au moins un champ à modifier',
    UNKNOWN_FIELD: "n'est pas un champ modifiable",
    TEST_CODE_FORMAT: 'doit contenir 1 à 20 lettres, chiffres, - ou _',
    RANGE_ORDER: 'doit être supérieur à referenceRangeLow',
    RANGE_UNIT_REQUIRED: "est obligatoire lorsqu'un intervalle de référence est défini",
    STATUS_VALUE: 'doit être SPECIMEN_RECEIVED, IN_PROGRESS ou CANCELLED',
    STATUS_FILTER: 'doit être REQUESTED, SPECIMEN_RECEIVED, IN_PROGRESS, RESULT_PENDING_VALIDATION, VALIDATED, AVAILABLE ou CANCELLED',
    URGENCY_VALUE: 'doit être ROUTINE, URGENT ou STAT',
    IN_FUTURE: 'ne doit pas être dans le futur',
    UNKNOWN_TEST: "n'est pas un examen du catalogue",
    EVENT_TYPE: "n'est pas un type d'événement consommé par ce service",
    INVALID_OBJECT: 'doit être un objet',
    INVALID_URL: 'doit être une URL http(s)',
    RESULT_REQUIRED: 'Indiquez resultValue ou resultFileUrl',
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
