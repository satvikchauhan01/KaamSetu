import { CircleAlert, CircleCheck, Info, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import { tr } from '../../lib/i18nText.js';

const BADGE_TONES = {
  slate: 'bg-surface-2 text-ink-2 ring-line',
  blue: 'bg-info-soft text-info-ink ring-info/20',
  green: 'bg-success-soft text-success-ink ring-success/20',
  amber: 'bg-warning-soft text-warning-ink ring-warning/25',
  red: 'bg-danger-soft text-danger-ink ring-danger/20',
  violet: 'bg-primary-soft text-primary-ink ring-primary/20',
  orange: 'bg-accent-soft text-accent-ink ring-accent/20',
};
const DOT_TONES = {
  slate: 'bg-muted', blue: 'bg-info', green: 'bg-success', amber: 'bg-warning', red: 'bg-danger', violet: 'bg-primary', orange: 'bg-accent',
};

export function Badge({ tone = 'slate', dot = false, icon: Icon, className = '', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${BADGE_TONES[tone] ?? BADGE_TONES.slate} ${className}`}>
      {dot && <span className={`size-1.5 rounded-full ${DOT_TONES[tone] ?? DOT_TONES.slate}`} aria-hidden />}
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

const ALERTS = {
  info: ['border-info/25 bg-info-soft text-info-ink', Info],
  success: ['border-success/25 bg-success-soft text-success-ink', CircleCheck],
  warning: ['border-warning/30 bg-warning-soft text-warning-ink', TriangleAlert],
  error: ['border-danger/25 bg-danger-soft text-danger-ink', CircleAlert],
};

export function Alert({ tone = 'info', title, action, className = '', children }) {
  const [style, Icon] = ALERTS[tone] ?? ALERTS.info;
  return (
    <div className={`flex gap-3 rounded-2xl border px-4 py-3 text-sm ${style} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 size-4.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={`${title ? 'mt-0.5 ' : ''}opacity-90`}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function Spinner({ small = false, className = '' }) {
  return <LoaderCircle className={`${small ? 'size-4' : 'size-7'} animate-spin ${className}`} aria-label={tr('Loading')} />;
}

export function Loading({ label = tr('Loading…') }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-primary" role="status">
      <Spinner />
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

export const Skeleton = ({ className = '' }) => <div className={`skeleton rounded-xl ${className}`} aria-hidden />;

export function SkeletonCards({ count = 4, className = 'grid gap-4 md:grid-cols-2' }) {
  return (
    <div className={className} role="status" aria-label={tr('Loading')}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-4 rounded-(--radius-card) border border-line bg-surface p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="size-12 rounded-2xl" />
            <div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

// Shows an API error with its request id (so support can find the log line, EC-33)
// and, when given, a retry button.
export function ErrorText({ error, onRetry }) {
  if (!error) return null;
  const message = error.message ?? String(error);
  return (
    <Alert
      tone="error"
      title={error.code === 'NETWORK' ? tr('You seem to be offline') : undefined}
      action={onRetry && (
        <button type="button" onClick={() => onRetry()} className="inline-flex items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline">
          <RefreshCw className="size-3.5" /> {tr('Retry')}
        </button>
      )}
    >
      {tr(message)}
      {error.requestId && <span className="mt-1 block text-[11px] opacity-70">{tr('Reference: {{id}}', { id: error.requestId })}</span>}
    </Alert>
  );
}
