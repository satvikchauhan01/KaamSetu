// A rough strength hint for the sign-up form. The server only enforces 8 to 72
// characters; this nudges people towards longer, mixed passwords.
import { tk } from './i18nText.js';

const COMMON = ['password', '12345678', 'qwerty', 'iloveyou', 'kaamsetu', 'abcd1234', '11111111'];

export function passwordStrength(password = '') {
  if (!password) return { score: 0, label: '' };
  if (password.length < 8) return { score: 1, label: tk('Too short') };
  if (COMMON.some((c) => password.toLowerCase().includes(c))) return { score: 1, label: tk('Too common') };
  let kinds = 0;
  if (/[a-z]/.test(password)) kinds += 1;
  if (/[A-Z]/.test(password)) kinds += 1;
  if (/\d/.test(password)) kinds += 1;
  if (/[^A-Za-z0-9]/.test(password)) kinds += 1;
  const long = password.length >= 12;
  if (kinds >= 3 && long) return { score: 4, label: tk('Strong') };
  if (kinds >= 3 || (kinds >= 2 && long)) return { score: 3, label: tk('Good') };
  return { score: 2, label: tk('Weak') };
}
