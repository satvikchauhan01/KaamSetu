import { describe, expect, test } from 'vitest';
import { noticeText, noticeVars, timeAgo } from './notices.js';
import { setHelperLanguage } from './i18nText.js';

describe('noticeText', () => {
  test('shows an old notice exactly as stored', () => {
    expect(noticeText({ title: 'Hello', body: 'World' })).toEqual({ title: 'Hello', body: 'World' });
  });

  test('fills a template, formatting money and the slot on this device', () => {
    const n = {
      title: 'ignored', body: 'ignored',
      i18n: { title: 'Quote received', body: '{{provider}} quoted {{amount}} for "{{job}}".', vars: { provider: 'Joseph', amount: 'Rs. 1,500', amountPaise: 150000, job: 'Tap' } },
    };
    expect(noticeText(n)).toEqual({ title: 'Quote received', body: 'Joseph quoted ₹1,500 for "Tap".' });
  });

  test('builds {{when}} from the date and unit', () => {
    const v = noticeVars({ date: '2026-12-08', unit: 21, when: 'Tue 8 Dec at 10:30' });
    expect(v.when).toMatch(/ at 10:30 AM$/);
  });

  test('passes the template to the translator', () => {
    const seen = [];
    setHelperLanguage((k, vars) => { seen.push(k); return `${k}|${vars?.name ?? ''}`; }, 'hi');
    const out = noticeText({ i18n: { title: 'New message from {{name}}', vars: { name: 'Asha' } }, body: 'hi there' });
    setHelperLanguage(null, 'en');
    expect(out).toEqual({ title: 'New message from {{name}}|Asha', body: 'hi there' });
    expect(seen).toEqual(['New message from {{name}}']);
  });
});

test('timeAgo', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  expect(timeAgo('2026-12-06T11:59:45Z', now)).toBe('just now');
  expect(timeAgo('2026-12-06T11:55:00Z', now)).toBe('5 min ago');
  expect(timeAgo('2026-12-06T09:00:00Z', now)).toBe('3 hr ago');
  expect(timeAgo('2026-12-01T09:00:00Z', now)).toBe('1 Dec');
});
