import { randomUUID } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function requestId(req, res, next) {
  const incoming = req.get('correlation-id') ?? req.get('x-correlation-id');
  req.id = incoming && UUID.test(incoming) ? incoming : randomUUID();
  res.set('Correlation-ID', req.id);
  res.set('X-Correlation-ID', req.id);
  next();
}

export function sendSuccess(req, res, data, status = 200, extraMeta = {}) {
  return res.status(status).json({
    status: 'success',
    data,
    meta: { requestId: req.id, timestamp: new Date().toISOString(), ...extraMeta },
  });
}

const messages = {
  en: {
    ERR_UNAUTHENTICATED: 'A valid staff token is required.',
    ERR_FORBIDDEN: 'You are not allowed to perform this action.',
    ERR_VALIDATION: 'The request contains invalid fields.',
    ERR_PATIENT_NOT_FOUND: 'Patient does not exist.',
    ERR_PATIENT_INELIGIBLE: 'Patient does not meet the maternity eligibility requirement.',
    ERR_NOT_FOUND: 'The requested maternity record was not found.',
    ERR_DUPLICATE: 'The request conflicts with an existing record.',
    ERR_EARLY_VISIT_CONFIRMATION_REQUIRED: 'Confirm the early visit and provide a reason before saving.',
    ERR_ANC_PROTOCOL_NOT_CONFIGURED: 'The requested approved ANC schedule protocol/version is not configured.',
    ERR_DECISION_REQUIRED: 'This capability is disabled pending an approved clinical decision.',
    ERR_LABOUR_EPISODE_OPEN: 'A labour episode is already open for this pregnancy.',
    ERR_SERVICE_UNAVAILABLE: 'A required service is unavailable.',
    ERR_INTERNAL: 'An unexpected error occurred.',
  },
  fr: {
    ERR_UNAUTHENTICATED: 'Un jeton valide du personnel est requis.',
    ERR_FORBIDDEN: 'Vous n’êtes pas autorisé à effectuer cette action.',
    ERR_VALIDATION: 'La demande contient des champs invalides.',
    ERR_PATIENT_NOT_FOUND: 'Le patient n’existe pas.',
    ERR_PATIENT_INELIGIBLE: 'Le patient ne répond pas aux critères du service de maternité.',
    ERR_NOT_FOUND: 'Le dossier de maternité demandé est introuvable.',
    ERR_DUPLICATE: 'La demande est en conflit avec un dossier existant.',
    ERR_EARLY_VISIT_CONFIRMATION_REQUIRED: 'Confirmez la visite anticipée et fournissez un motif avant l’enregistrement.',
    ERR_ANC_PROTOCOL_NOT_CONFIGURED: 'La version du protocole ANC approuvé demandée n’est pas configurée.',
    ERR_DECISION_REQUIRED: 'Cette fonction est désactivée dans l’attente d’une décision clinique approuvée.',
    ERR_LABOUR_EPISODE_OPEN: 'Un épisode de travail est déjà ouvert pour cette grossesse.',
    ERR_SERVICE_UNAVAILABLE: 'Un service requis est indisponible.',
    ERR_INTERNAL: 'Une erreur inattendue s’est produite.',
  },
};

const fieldMessages = {
  en: {
    REQUIRED: 'This field is required.',
    INVALID_FORMAT: 'Invalid format.',
    INVALID_DATE: 'Invalid date.',
    INVALID_TYPE: 'Invalid value type.',
    INVALID_VALUE: 'Invalid value.',
    UNKNOWN_FIELD: 'Unknown field.',
    CONFLICT: 'Conflicting values were supplied.',
  },
  fr: {
    REQUIRED: 'Ce champ est obligatoire.',
    INVALID_FORMAT: 'Format invalide.',
    INVALID_DATE: 'Date invalide.',
    INVALID_TYPE: 'Type de valeur invalide.',
    INVALID_VALUE: 'Valeur invalide.',
    UNKNOWN_FIELD: 'Champ inconnu.',
    CONFLICT: 'Des valeurs incompatibles ont été fournies.',
  },
};

export function errorHandler(logger) {
  return (error, req, res, _next) => {
    const status = Number.isInteger(error.status) ? error.status : 500;
    const code = typeof error.code === 'string' ? error.code : 'ERR_INTERNAL';
    const language = req.get('accept-language')?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
    if (status >= 500) logger.error({ requestId: req.id, code }, 'Maternity request failed');
    const fields = Array.isArray(error.fields) ? error.fields.map((field) => ({
      field: field.field,
      code: field.code,
      message: fieldMessages[language][field.code] ?? fieldMessages[language].INVALID_VALUE,
    })) : [];
    return res.status(status).json({
      status: 'error',
      error: {
        code,
        message: messages[language][code] ?? messages[language].ERR_INTERNAL,
        fields,
        ...(error.details ? { details: error.details } : {}),
        requestId: req.id,
        timestamp: new Date().toISOString(),
      },
    });
  };
}
