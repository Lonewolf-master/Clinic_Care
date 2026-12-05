/** Who is acting, from where, under which correlation id: passed to services and audit entries. */
export const actorOf = (req) => ({ userId: req.user.userId, role: req.user.role, sourceIp: req.ip, correlationId: req.id });
