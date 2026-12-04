// WHAT: Applies security headers and a strict script/style policy.
// COVERS: CSP, no-sniff, referrer protection
// USES: helmet
import helmet from 'helmet';

export function securityHeaders(config) {
  return helmet({
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'], formAction: ["'self'"], frameAncestors: ["'none'"], baseUri: ["'none'"]
    } },
    hsts: config.nodeEnv === 'production' ? undefined : false,
    referrerPolicy: { policy: 'no-referrer' }
  });
}
