// WHAT: Authenticates patient APIs using only patient access Bearer tokens.
// COVERS: patient JWT realm and scope enforcement
// USES: token service
import { AppError } from '../domain/errors.js';

export function authenticatePatientApi(tokens) {
  return (req, res, next) => {
    try {
      const header = req.get('authorization') ?? '';
      if (!/^Bearer .+$/i.test(header)) throw new AppError('ERR_UNAUTHENTICATED', 'Authentication is required.');
      req.user = tokens.verifyPatient(header.slice(7));
      next();
    } catch (error) { next(error); }
  };
}
