import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { HttpError } from './errors.js';

export const headers = [
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:'],
        'media-src': ["'self'", 'blob:'],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'none'"],
        'upgrade-insecure-requests': config.https ? [] : null,
      },
    },
    strictTransportSecurity: config.https ? { maxAge: 31536000 } : false,
    referrerPolicy: { policy: 'same-origin' },
  }),
  (req, res, next) => {
    res.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  },
];

// In-memory counters: correct for one instance. For several instances plug in a Redis store.
const limiter = (limit, opts = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes.' },
    ...opts,
  });

export const generalLimiter = limiter(config.rateGeneral);
export const authLimiter = limiter(config.rateAuth);
export const orderLimiter = limiter(20, { keyGenerator: (req) => `c${req.user.id}` });
export const lookupLimiter = limiter(100, { keyGenerator: (req) => `s${req.user.id}` });

// CSRF defence in depth on top of SameSite=Strict cookies: a custom header that other sites
// cannot send without a CORS preflight (we allow no CORS), plus an Origin check.
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'kirana') return next(new HttpError(403, 'Request blocked'));
  const origin = req.get('origin');
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* "null" or malformed */ }
    if (host !== req.get('host') && origin !== config.publicUrl) return next(new HttpError(403, 'Request blocked'));
  }
  next();
}
