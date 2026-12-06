import { useEffect, useRef, useState } from 'react';
import { Lock, MessagesSquare, SendHorizontal } from 'lucide-react';
import { chat } from '../api/endpoints.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useSocketEvent } from '../hooks/useRealtime.jsx';
import { Alert, IconButton } from './ui.jsx';
import { useTranslation } from 'react-i18next';
import { currentLocale, tk } from '../lib/i18nText.js';

// Adds messages by id, so the sender's own message (from the POST reply and
// from the socket) is shown once, in time order.
function merge(list, incoming) {
  const byId = new Map(list.map((m) => [m.id, m]));
  incoming.forEach((m) => byId.set(m.id, m));
  return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

const time = (d) => new Date(d).toLocaleTimeString(currentLocale(), { hour: 'numeric', minute: '2-digit' });
const ROLE_TEXT = { customer: tk('Customer'), provider: tk('Provider'), admin: tk('Admin') };
const HIDDEN_NUMBER = '[number hidden until the booking is accepted]';
const HIDDEN_EMAIL = '[e-mail hidden until the booking is accepted]';

export default function ChatPanel({ bookingId, readOnly }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [meta, setMeta] = useState({ hasMore: false, open: false, loaded: false });
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    let live = true;
    chat.list(bookingId).then((res) => {
      if (!live) return;
      setMessages(res.messages);
      setMeta({ hasMore: res.hasMore, open: res.open, loaded: true });
    }).catch((err) => live && setError(err));
    return () => { live = false; };
  }, [bookingId]);

  useSocketEvent('chat:message', (m) => {
    if (m.bookingId === bookingId) setMessages((list) => merge(list, [m]));
  });

  // Scroll only the message box, never the whole page.
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages.length]);

  const loadOlder = async () => {
    try {
      const res = await chat.list(bookingId, { before: messages[0]?.id });
      setMessages((list) => merge(list, res.messages));
      setMeta((m) => ({ ...m, hasMore: res.hasMore }));
    } catch (err) {
      setError(err);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const m = await chat.send(bookingId, text.trim());
      setMessages((list) => merge(list, [m]));
      setText('');
    } catch (err) {
      setError(err);
      if (err.code === 'CHAT_CLOSED') setMeta((m) => ({ ...m, open: false }));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={box} className="h-80 space-y-2 overflow-y-auto rounded-2xl border border-line bg-surface-2 p-3" aria-live="polite">
        {meta.hasMore && (
          <button type="button" onClick={loadOlder} className="mx-auto block rounded-full bg-surface px-3 py-1 text-xs font-semibold text-primary-ink shadow-card">{t('Load older messages')}</button>
        )}
        {meta.loaded && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center text-muted">
            <MessagesSquare className="size-8" aria-hidden />
            <p className="mt-2 text-sm">{t('No messages yet. Say hello.')}</p>
          </div>
        )}
        {messages.map((m) => {
          const mine = m.senderId === user.id;
          return (
            <div key={m.id} className={`flex animate-fade-in ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${mine ? 'rounded-br-md bg-primary text-primary-fg' : 'rounded-bl-md bg-surface text-ink ring-1 ring-line'}`}>
                {!mine && <p className="text-[11px] font-bold capitalize text-primary-ink">{ROLE_TEXT[m.senderRole] ? t(ROLE_TEXT[m.senderRole]) : m.senderRole}</p>}
                <p className="whitespace-pre-wrap break-words">
                  {m.redacted ? m.text.replaceAll(HIDDEN_NUMBER, t(HIDDEN_NUMBER)).replaceAll(HIDDEN_EMAIL, t(HIDDEN_EMAIL)) : m.text}
                </p>
                <p className={`mt-0.5 text-right text-[10px] ${mine ? 'text-primary-fg/70' : 'text-muted'}`}>{time(m.createdAt)}</p>
              </div>
            </div>
          );
        })}
      </div>
      {error && <Alert tone="error">{t(error.message)}</Alert>}
      {readOnly && <p className="flex items-center gap-1.5 text-xs text-muted"><Lock className="size-3.5" aria-hidden /> {t('Admins can read this chat but not write in it.')}</p>}
      {!readOnly && meta.loaded && !meta.open && <p className="flex items-center gap-1.5 text-xs text-muted"><Lock className="size-3.5" aria-hidden /> {t('Chat is closed for this booking.')}</p>}
      {!readOnly && meta.open && (
        <form onSubmit={send} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-1.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
          <label className="sr-only" htmlFor={`chat-${bookingId}`}>{t('Message')}</label>
          <input
            id={`chat-${bookingId}`}
            className="h-10 flex-1 bg-transparent px-2.5 text-sm text-ink outline-none placeholder:text-muted"
            maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Write a message')}
          />
          <IconButton type="submit" variant="primary" icon={SendHorizontal} label={t('Send')} disabled={!text.trim() || sending} />
        </form>
      )}
      <p className="text-[11px] text-muted">{t('Until the booking is accepted, phone numbers and e-mail addresses typed here are hidden automatically.')}</p>
    </div>
  );
}
