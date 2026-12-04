// WHAT: Produces safe JSON API and HTML page error responses.
// COVERS: common error envelope without private internals
// USES: AppError and translation middleware
import { AppError } from '../domain/errors.js';
import { translate } from '../i18n/translate.js';

export function errorHandler(logger) {
  return (error, req, res, next) => {
    if (res.headersSent) return next(error);
    const known = error instanceof AppError;
    const code = known ? error.code : error.type === 'entity.too.large' ? 'ERR_PAYLOAD_TOO_LARGE'
      : error.type === 'entity.parse.failed' ? 'ERR_VALIDATION' : 'ERR_INTERNAL';
    const status = known ? error.status : code === 'ERR_PAYLOAD_TOO_LARGE' ? 413 : code === 'ERR_VALIDATION' ? 400 : 500;
    if (!known) logger.error({ errorType: error.name, errorCode: code, requestId: req.requestId }, 'Request failed');
    res.set('Cache-Control', 'no-store');
    if (req.path.startsWith('/api/')) {
      return res.status(status).json({
        status: 'error',
        error: {
          code, message: translate(req.language ?? 'en', `error.${code}`, {}) === `error.${code}`
            ? known ? error.message : code === 'ERR_VALIDATION' ? 'Invalid request.' : 'An unexpected error occurred.'
            : translate(req.language ?? 'en', `error.${code}`),
          ...(error.fields ? { fields: error.fields.map((field) => {
            const translated = translate(req.language ?? 'en', `fieldError.${field.code}`);
            return { ...field, message: translated.startsWith('fieldError.') ? field.message : translated };
          }) } : {}),
          ...(error.details ? { details: error.details } : {}),
          requestId: req.requestId, timestamp: new Date().toISOString()
        }
      });
    }
    if (req.accepts('html')) return res.status(status).render(`errors/${status === 403 ? '403' : status === 404 ? '404' : '500'}`, { errorMessage: 'An unexpected error occurred.' });
    return res.status(status).end();
  };
}
