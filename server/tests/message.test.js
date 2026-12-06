// Notification text is kept as an English template plus values (utils/message.js),
// so the client can show it in Hindi; the filled-in English must not change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fill, isMsg, msg } from '../src/utils/message.js';
import { bookingNotices } from '../src/modules/notifications/notifications.messages.js';

test('msg keeps the template and the values, and fills the English', () => {
  const m = msg('{{name}} wants "{{job}}"', { name: 'Asha', job: 'Tap' });
  assert.equal(m.text, 'Asha wants "Tap"');
  assert.equal(m.template, '{{name}} wants "{{job}}"');
  assert.deepEqual(m.vars, { name: 'Asha', job: 'Tap' });
  assert.ok(isMsg(m));
  assert.ok(!isMsg('plain text'));
  assert.equal(fill('Missing {{x}}.'), 'Missing .');
});

test('booking notices carry the template and the values the client formats', () => {
  const booking = { service: { title: 'Tap replacement', warrantyDays: 7 }, date: '2026-12-08', startUnit: 20, cancel: { reason: 'Away' } };
  const people = { customer: { name: 'Asha' }, provider: { name: 'Joseph' } };
  const [cancel] = bookingNotices({ booking, action: 'cancel', actor: { role: 'customer' } }, people);
  assert.equal(cancel.user, people.provider);
  assert.equal(cancel.title.text, 'Booking cancelled');
  assert.equal(cancel.body.template, '{{customer}} cancelled "{{job}}" on {{when}}. Reason: {{reason}}');
  assert.match(cancel.body.text, /^Asha cancelled "Tap replacement" on .+ at .+\. Reason: Away$/);
  assert.equal(cancel.body.vars.date, '2026-12-08');
  assert.equal(cancel.body.vars.unit, 20);

  const [done] = bookingNotices({ booking, action: 'complete', actor: { role: 'provider' } }, people);
  assert.equal(done.body.text, '"Tap replacement" is done. Covered by a 7-day warranty.');
});
