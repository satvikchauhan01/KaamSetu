// Chat must not become a way around contact masking (R6.4, EC-19). Until the
// provider accepts, phone numbers and e-mail addresses in a message are replaced.
// Numbers are matched with spaces, dots or dashes inside them ("98765 43210",
// "+91-98765-43210"), which is how people type them to dodge simple filters.
const PHONE = /(?:\+?\s*91[\s.-]*)?(?:\d[\s.-]*){9}\d/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export const HIDDEN_NUMBER = '[number hidden until the booking is accepted]';
export const HIDDEN_EMAIL = '[e-mail hidden until the booking is accepted]';

export function redactContacts(text) {
  const out = text.replace(EMAIL, HIDDEN_EMAIL).replace(PHONE, HIDDEN_NUMBER);
  return { text: out, redacted: out !== text };
}
