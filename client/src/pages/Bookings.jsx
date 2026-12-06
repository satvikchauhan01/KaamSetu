import { useState } from 'react';
import { CalendarClock, History, Inbox, Search } from 'lucide-react';
import { bookings } from '../api/endpoints.js';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useSocketEvent } from '../hooks/useRealtime.jsx';
import BookingCard from '../components/booking/BookingCard.jsx';
import { Button, ButtonLink, EmptyState, ErrorText, PageHeader, Segmented, SkeletonCards } from '../components/ui.jsx';
import { useTranslation } from 'react-i18next';
import { tk } from '../lib/i18nText.js';

const TABS = [
  { value: 'upcoming', label: tk('Upcoming'), icon: CalendarClock },
  { value: 'past', label: tk('Past'), icon: History },
];
const PAGE_SIZE = 20;

export default function Bookings() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [scope, setScope] = useState('upcoming');
  const [extra, setExtra] = useState({ items: [], page: 1, hasMore: null, loading: false });
  const { data, error, loading, reload } = useAsync(async () => {
    setExtra({ items: [], page: 1, hasMore: null, loading: false });
    return bookings.list({ scope, limit: PAGE_SIZE });
  }, [scope]);
  useSocketEvent('booking:updated', () => reload({ quiet: true }));

  const list = [...(data?.bookings ?? []), ...extra.items.filter((b) => !(data?.bookings ?? []).some((d) => d.id === b.id))];
  const hasMore = extra.hasMore ?? data?.hasMore;
  const provider = user.role === 'provider';

  const loadMore = async () => {
    setExtra((x) => ({ ...x, loading: true }));
    try {
      const next = await bookings.list({ scope, limit: PAGE_SIZE, page: extra.page + 1 });
      setExtra((x) => ({ items: [...x.items, ...next.bookings], page: x.page + 1, hasMore: next.hasMore, loading: false }));
    } catch {
      setExtra((x) => ({ ...x, loading: false }));
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={provider ? t('Work') : t('Your account')}
        title={provider ? t('Jobs') : t('My bookings')}
        subtitle={provider ? t('Requests, upcoming visits and finished jobs. New requests update here live.') : t('Track every visit, from request to invoice.')}
        action={!provider && <ButtonLink to="/" icon={Search} variant="soft">{t('Book a service')}</ButtonLink>}
      />
      <Segmented options={TABS.map((o) => ({ ...o, label: t(o.label) }))} value={scope} onChange={setScope} label={t('Which bookings')} className="mb-6" />
      {loading && <SkeletonCards count={3} className="space-y-3" />}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && list.length === 0 && (
        <EmptyState
          icon={Inbox} title={scope === 'upcoming' ? t('Nothing coming up') : t('No past bookings yet')}
          action={user.role === 'customer' && <ButtonLink to="/" icon={Search}>{t('Find a service')}</ButtonLink>}
        >
          {provider ? t('New requests from customers appear here the moment they book.') : t('When you book a service it shows up here.')}
        </EmptyState>
      )}
      {!loading && (
        <div className="space-y-3">
          {list.map((b, i) => <BookingCard key={b.id} b={b} role={user.role} index={i} />)}
        </div>
      )}
      {!loading && hasMore && (
        <div className="mt-6 text-center">
          <Button variant="secondary" loading={extra.loading} onClick={loadMore}>{t('Show more')}</Button>
        </div>
      )}
    </div>
  );
}
