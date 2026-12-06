// WHAT: Defines safe application errors and their HTTP status codes.
// COVERS: API error catalogue
// USES: no external modules
export const ERROR_STATUS = {
  ERR_VALIDATION: 400, ERR_INVALID_CLINIC_ID_CHECK_DIGIT: 400, ERR_UNAUTHENTICATED: 401,
  ERR_INVALID_CREDENTIALS: 401, ERR_FORBIDDEN: 403, ERR_PHONE_NOT_VERIFIED: 403,
  ERR_CSRF: 403, ERR_NOT_FOUND: 404, ERR_DUPLICATE_CANDIDATES: 409,
  ERR_STALE_DUPLICATE_SELECTION: 409,
  ERR_REGISTRATION_NOT_POSSIBLE: 409, ERR_ALREADY_INACTIVE: 409, ERR_DELETION_NOT_ALLOWED: 409,
  ERR_PAYLOAD_TOO_LARGE: 413, ERR_OTP_TOO_MANY_ATTEMPTS: 429, ERR_ACCOUNT_LOCKED: 423,
  ERR_UNSUPPORTED_MEDIA_TYPE: 415, ERR_ID_GENERATION_FAILED: 500, ERR_INTERNAL: 500,
  ERR_NOT_IMPLEMENTED: 501, ERR_SERVICE_UNAVAILABLE: 503, ERR_OTP_INVALID: 400
};
export class AppError extends Error {
  constructor(code, message = code, options = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = options.status ?? ERROR_STATUS[code] ?? 500;
    this.fields = options.fields;
    this.details = options.details;
  }
}
export const validationError = (fields) => new AppError('ERR_VALIDATION', 'Please check the highlighted fields.', { fields });
