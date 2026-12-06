import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { notifications } from '../api/endpoints.js';
import { useSocketEvent } from '../hooks/useRealtime.jsx';
import { IconButton } from './ui.jsx';
import { useTranslation } from 'react-i18next';
import { currentLocale } from '../lib/i18nText.js';
import { noticeText, timeAgo } from '../lib/notices.js';


export default function NotificationBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  const load = useCallback(() => notifications.list({ limit: 15 }).then(setData).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  useSocketEvent('notification', load);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openOne = async (n) => {
    setOpen(false);
    if (!n.readAt) await notifications.read(n.id).catch(() => {});
    load();
    if (n.link) navigate(n.link);
  };

  const readAll = async () => {
    await notifications.readAll().catch(() => {});
    load();
  };

  return (
    <div className="relative" ref={box}>
      <IconButton
        icon={Bell} label={t('Notifications, {{n}} unread', { n: data.unread })} onClick={() => setOpen(!open)}
        badge={data.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white ring-2 ring-surface">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      />
      {open && (
        <div className="fixed inset-x-3 top-16 z-40 animate-pop overflow-hidden rounded-2xl border border-line bg-surface shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-bold">{t('Notifications')}</span>
            {data.unread > 0 && (
              <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline">
                <CheckCheck className="size-3.5" /> {t('Mark all read')}
              </button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto p-1.5">
            {data.notifications.length === 0 && (
              <li className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted">
                <BellOff className="size-6" aria-hidden /> {t('You are all caught up.')}
              </li>
            )}
            {data.notifications.map((n) => { const text = noticeText(n); return (
              <li key={n.id}>
                <button type="button" onClick={() => openOne(n)} className="flex w-full gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-surface-2">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-primary'}`} aria-hidden />
                  <span className="min-w-0">
                    <span className={`block text-sm ${n.readAt ? 'font-medium text-ink-2' : 'font-bold text-ink'}`}>{text.title}</span>
                    <span className="line-clamp-2 block text-xs text-muted">{text.body}</span>
                    <span className="mt-1 block text-[11px] text-muted">{timeAgo(n.updatedAt, Date.now(), currentLocale())}</span>
                  </span>
                </button>
              </li>
            ); })}
          </ul>
        </div>
      )}
    </div>
  );
}
