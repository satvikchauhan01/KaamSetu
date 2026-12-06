import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button, Field, Input, Textarea } from '../ui.jsx';
import { rupees } from '../../lib/format.js';
import { useTranslation } from 'react-i18next';

export function ReasonForm({ label, required = true, confirmText, onSubmit, onClose, busy }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  return (
    <form
      className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4"
      onSubmit={(e) => { e.preventDefault(); onSubmit(reason.trim() || undefined); }}
    >
      <Field label={label}>
        <Textarea autoFocus required={required} minLength={required ? 3 : 0} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger-solid" loading={busy}>{confirmText}</Button>
        <Button variant="ghost" onClick={onClose}>{t('Go back')}</Button>
      </div>
    </form>
  );
}

// Four separate boxes for a 4-digit code; paste and backspace work as expected.
export function OtpEntry({ label, buttonText, onSubmit, busy }) {
  const { t } = useTranslation();
  const [digits, setDigits] = useState(['', '', '', '']);
  const refs = [useRef(null), useRef(null), useRef(null), useRef(null)];
  const otp = digits.join('');

  const setAt = (i, value) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) { // pasted
      const next = clean.slice(0, 4).split('');
      setDigits([0, 1, 2, 3].map((j) => next[j] ?? ''));
      refs[Math.min(next.length, 3)].current?.focus();
      return;
    }
    setDigits(digits.map((d, j) => (j === i ? clean : d)));
    if (clean && i < 3) refs[i + 1].current?.focus();
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (otp.length === 4) onSubmit(otp); }}>
      <p className="text-sm font-semibold text-ink">{label}</p>
      <div className="flex gap-3">
        {digits.map((d, i) => (
          <input
            key={i} ref={refs[i]} name={`otp-${i + 1}`} value={d} inputMode="numeric" autoComplete="one-time-code" maxLength={i === 0 ? 4 : 1}
            aria-label={t('Digit {{n}}', { n: i + 1 })}
            onChange={(e) => setAt(i, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs[i - 1].current?.focus(); }}
            className="size-14 rounded-2xl border border-line bg-surface text-center text-2xl font-extrabold text-ink outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
          />
        ))}
      </div>
      <Button type="submit" loading={busy} disabled={otp.length !== 4}>{buttonText}</Button>
    </form>
  );
}

export function QuoteForm({ onSubmit, busy }) {
  const { t } = useTranslation();
  const [items, setItems] = useState([{ label: '', rupees: '' }]);
  const update = (i, key, value) => setItems(items.map((it, j) => (j === i ? { ...it, [key]: value } : it)));
  const total = items.reduce((sum, it) => sum + Math.round(Number(it.rupees || 0) * 100), 0);

  const submit = (e) => {
    e.preventDefault();
    onSubmit(items.map((it) => ({ label: it.label.trim(), amountPaise: Math.round(Number(it.rupees) * 100) })));
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-muted">{t('List the parts and labour. The customer must approve before you start.')}</p>
      {items.map((it, i) => (
        <div key={i} className="flex gap-2">
          <Input name={`quote-item-${i + 1}`} aria-label={t('Item description')} required minLength={2} maxLength={60} placeholder={t('Item, e.g. New MCB')} value={it.label} onChange={(e) => update(i, 'label', e.target.value)} />
          <Input name={`quote-amount-${i + 1}`} aria-label={t('Amount in rupees')} required type="number" min="1" max="100000" step="1" placeholder="₹" className="max-w-28" value={it.rupees} onChange={(e) => update(i, 'rupees', e.target.value)} />
          {items.length > 1 && (
            <Button variant="ghost" size="icon" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={t('Remove item')}><X className="size-4" /></Button>
          )}
        </div>
      ))}
      <div className="flex items-center justify-between">
        {items.length < 10 ? <Button variant="ghost" size="sm" icon={Plus} onClick={() => setItems([...items, { label: '', rupees: '' }])}>{t('Add item')}</Button> : <span />}
        <span className="text-sm text-muted">{t('Total')} <strong className="text-lg text-ink">{rupees(total)}</strong></span>
      </div>
      <Button type="submit" loading={busy}>{t('Send quote')}</Button>
    </form>
  );
}

export function QuoteView({ quote, role }) {
  const { t } = useTranslation();
  if (!quote) return null;
  const approvedText = role === 'customer' ? t('You approved this quote.') : t('The customer approved this quote.');
  const rejectedText = role === 'customer' ? t('You rejected this quote.') : t('The customer rejected this quote.');
  return (
    <div className="space-y-2">
      <ul className="divide-y divide-line text-sm">
        {quote.items.map((it, i) => (
          <li key={i} className="flex justify-between py-2"><span className="text-ink-2">{it.label}</span><span className="font-semibold">{rupees(it.amountPaise)}</span></li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-line pt-2 text-base font-bold"><span>{t('Total')}</span><span>{rupees(quote.totalPaise)}</span></p>
      {quote.decision && <p className="text-sm text-muted">{quote.decision === 'APPROVED' ? approvedText : rejectedText}</p>}
    </div>
  );
}
