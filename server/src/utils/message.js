// A line of text for a user, kept as an English template plus its values, so the
// client can show it in the reader's language (English or Hindi). `text` is the
// filled-in English, used for e-mail and for older clients.
export const fill = (template, vars = {}) => template.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ''));

export const msg = (template, vars = {}) => ({ template, vars, text: fill(template, vars) });

export const isMsg = (value) => Boolean(value && typeof value === 'object' && typeof value.template === 'string');

// Marks a template that reaches msg() through a variable, so the client's Hindi
// check (client/src/i18n/hi.test.js) can find it. Returns it unchanged.
export const tpl = (template) => template;
