// WHAT: Authenticates staff API requests using only Bearer credentials.
// COVERS: staff JWT realm enforcement
// USES: token service and cookie parser
import { AppError } from '../domain/errors.js';

export function authenticateStaffApi(tokens) {
  return async (req, res, next) => {
    try {
      const header = req.get('authorization') ?? '';
      if (!/^Bearer .+$/i.test(header)) throw new AppError('ERR_UNAUTHENTICATED', 'Authentication is required.');
      req.user = await tokens.verifyStaffApi(header.slice(7));
      next();
    } catch (error) { next(error); }
  };
}
