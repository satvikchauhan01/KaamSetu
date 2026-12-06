import { ArrowLeft, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Card({ as: Tag = 'div', interactive = false, padded = true, className = '', children, ...props }) {
  return (
    <Tag
      className={`rounded-(--radius-card) border border-line bg-surface shadow-card ${padded ? 'p-5 sm:p-6' : ''}
        ${interactive ? 'transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift' : ''} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardTitle({ icon: Icon, title, subtitle, action, className = '' }) {
  return (
    <div className={`mb-4 flex items-start justify-between gap-3 ${className}`}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-ink">
            <Icon className="size-[18px]" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base font-bold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, eyebrow, action, back }) {
  return (
    <div className="mb-8 animate-fade-up">
      {back && (
        <Link to={back.to} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary-ink">{eyebrow}</p>}
          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-sm text-muted sm:text-[15px]">{subtitle}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center rounded-(--radius-card) border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center ${className}`}>
      <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary-ink">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="mt-4 text-base font-bold text-ink">{title}</p>
      {children && <div className="mt-1.5 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const STAT_TONES = {
  violet: 'bg-primary-soft text-primary-ink',
  green: 'bg-success-soft text-success-ink',
  amber: 'bg-warning-soft text-warning-ink',
  blue: 'bg-info-soft text-info-ink',
  red: 'bg-danger-soft text-danger-ink',
  orange: 'bg-accent-soft text-accent-ink',
};

export function Stat({ icon: Icon, label, value, hint, tone = 'violet' }) {
  return (
    <Card className="flex items-start gap-4">
      {Icon && (
        <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${STAT_TONES[tone]}`}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
    </Card>
  );
}

export function KeyValue({ label, children, className = '' }) {
  return (
    <div className={className}>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
      <div className="mt-1 text-sm text-ink">{children}</div>
    </div>
  );
}
