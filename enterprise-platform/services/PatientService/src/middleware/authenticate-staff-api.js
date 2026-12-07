// WHAT: Authenticates staff API requests using only Bearer credentials.
// COVERS: staff JWT realm enforcement
// USES: token service and cookie parser
import { AppError } from '../domain/errors.js';

export function authenticateStaffApi(tokens, validateIdentityToken) {
  return async (req, res, next) => {
    try {
      const header = req.get('authorization') ?? '';
      if (!/^Bearer .+$/i.test(header)) throw new AppError('ERR_UNAUTHENTICATED', 'Authentication is required.');
      const token = header.slice(7);
      req.user = await tokens.verifyStaffApi(token);
      if (validateIdentityToken && !await validateIdentityToken(token)) {
        throw new AppError('ERR_UNAUTHENTICATED', 'Authentication is required.');
      }
      next();
    } catch (error) { next(error); }
  };
}
