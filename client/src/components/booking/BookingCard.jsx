import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, MapPin, Zap } from 'lucide-react';
import { dateLabel, unitTime } from '../../lib/format.js';
import { CategoryIcon } from '../brand.jsx';
import StatusBadge from '../StatusBadge.jsx';
import { Avatar } from '../ui.jsx';
import { useTranslation } from 'react-i18next';

// One row in a list of bookings (customer, provider and admin lists).
export default function BookingCard({ b, role, index = 0 }) {
  const { t } = useTranslation();
  const other = role === 'provider' ? b.customer : b.provider;
  return (
    <Link
      to={`/bookings/${b.id}`} style={{ animationDelay: `${index * 40}ms` }}
      className="group flex animate-fade-up items-center gap-4 rounded-(--radius-card) border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift sm:p-5"
    >
      <CategoryIcon category={b.service.category} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-bold text-ink">{b.service.title}</p>
          {b.urgent && <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-ink"><Zap className="size-3" aria-hidden />{t('Urgent')}</span>}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden />{dateLabel(b.date)}, {unitTime(b.startUnit)}</span>
          <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{b.address.locality}</span>
        </p>
        <p className="mt-2 flex items-center gap-2 text-xs text-ink-2">
          <Avatar name={other.name} size="sm" className="!size-6 !rounded-md !text-[10px]" />
          {role === 'provider' ? t('For') : role === 'admin' ? `${b.customer.name} with` : t('With')} <span className="font-semibold">{other.name}</span>
        </p>
      </div>
      <div className="flex flex-col items-end gap-2">
        <StatusBadge status={b.status} />
        <ChevronRight className="size-5 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
      </div>
    </Link>
  );
}
