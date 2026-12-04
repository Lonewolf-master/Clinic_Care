import jwt from 'jsonwebtoken';

const STAFF_ROLES = new Set(['DOCTOR', 'NURSE', 'LABORATORY', 'PHARMACY', 'CASHIER', 'ADMIN']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createTokenVerifier(config) {
  return async (token) => {
    const payload = jwt.verify(token, config.staffJwtSecret, {
      algorithms: ['HS256'],
      audience: config.staffJwtAudience,
      ...(config.staffJwtIssuer ? { issuer: config.staffJwtIssuer } : {}),
    });
    if (typeof payload.sub !== 'string' || !UUID.test(payload.sub) ||
      typeof payload.role !== 'string' || !STAFF_ROLES.has(payload.role) ||
      (payload.scope !== undefined && payload.scope !== 'STAFF' && payload.scope !== 'staff')) {
      throw new Error('Invalid staff token claims');
    }
    return { userId: payload.sub.toLowerCase(), role: payload.role };
  };
}

export function authenticate(verifyToken, { auditDenied } = {}) {
  return async (req, _res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
    if (!match) {
      try {
        await auditDenied?.({ actorId: null, role: null, action: `${req.method} ${req.path}`, correlationId: req.id, sourceIp: req.ip });
      } catch {
        return next(Object.assign(new Error('Audit service unavailable'), { status: 503, code: 'ERR_SERVICE_UNAVAILABLE' }));
      }
      return next(Object.assign(new Error('Authentication required'), { status: 401, code: 'ERR_UNAUTHENTICATED' }));
    }
    try {
      req.user = { ...(await verifyToken(match[1].trim())), correlationId: req.id };
      req.staffToken = match[1].trim();
      return next();
    } catch {
      try {
        await auditDenied?.({ actorId: null, role: null, action: `${req.method} ${req.path}`, correlationId: req.id, sourceIp: req.ip });
      } catch {
        return next(Object.assign(new Error('Audit service unavailable'), { status: 503, code: 'ERR_SERVICE_UNAVAILABLE' }));
      }
      return next(Object.assign(new Error('Authentication required'), { status: 401, code: 'ERR_UNAUTHENTICATED' }));
    }
  };
}

export function authorize(roles, { auditDenied } = {}) {
  return async (req, _res, next) => {
    if (req.user && roles.includes(req.user.role)) return next();
    try {
      await auditDenied?.({
        actorId: req.user?.userId ?? null,
        role: req.user?.role ?? null,
        action: `${req.method} ${req.path}`,
        correlationId: req.id,
        sourceIp: req.ip,
      });
    } catch (error) {
      return next(Object.assign(new Error('Audit service unavailable'), { status: 503, code: 'ERR_SERVICE_UNAVAILABLE' }));
    }
    return next(Object.assign(new Error('Forbidden'), { status: 403, code: 'ERR_FORBIDDEN' }));
  };
}
