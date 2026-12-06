import { env } from '../../config/env.js';
import { EMAIL_PROVIDERS } from '../../config/constants.js';
import { logger } from '../../utils/logger.js';

// E-mail is an optional adapter (R1.5): the app works fully without any mail account.
// mock keeps messages in memory (tests and demos); log writes them to the server log.
// A real SMTP adapter can be added here later without touching the callers.
const outbox = [];

const adapters = {
  mock: async (mail) => { outbox.push(mail); },
  // The whole text is logged so links (such as password resets) can be followed in
  // development. Production warns at start-up when this adapter is in use (EC-34).
  log: async (mail) => { logger.info(`E-mail to ${mail.to}: ${mail.subject}\n${mail.text}`); },
};

if (!EMAIL_PROVIDERS.includes(env.emailProvider)) {
  throw new Error(`EMAIL_PROVIDER must be one of ${EMAIL_PROVIDERS.join(', ')}`);
}

export async function sendEmail({ to, subject, text }) {
  if (!to) return false;
  await adapters[env.emailProvider]({ from: env.emailFrom, to, subject, text, at: new Date() });
  return true;
}

// For tests and the demo: what the mock adapter has "sent".
export const mockOutbox = () => [...outbox];
export const clearMockOutbox = () => { outbox.length = 0; };
