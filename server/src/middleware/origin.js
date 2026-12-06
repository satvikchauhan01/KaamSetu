import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Defence in depth against cross-site request forgery (EC-08). The session
// cookie is SameSite=Lax already; on top of that, any write that comes from a
// browser page must come from the KaamSetu client. Requests without an Origin
// header (scripts, server-to-server webhooks) are not browser pages and pass;
// their own checks (auth, webhook signatures) still apply.
export function checkOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (!origin || env.clientOrigins.includes(origin.toLowerCase())) return next();
  // Logged so a wrong CLIENT_URL after a deploy shows up plainly in the server log.
  logger.warn('Write refused: Origin is not in CLIENT_URL', { origin, allowed: env.clientOrigins, path: req.originalUrl });
  throw new AppError(403, 'BAD_ORIGIN', 'This request did not come from the KaamSetu app');
}
