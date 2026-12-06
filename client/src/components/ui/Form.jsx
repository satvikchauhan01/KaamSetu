import { Check, ChevronDown } from 'lucide-react';
import { tr } from '../../lib/i18nText.js';

export function Field({ as: Tag = 'label', label, hint, error, optional = false, className = '', children, ...props }) {
  return (
    <Tag className={`block ${className}`} {...props}>
      {label && (
        <span className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-semibold text-ink">
          <span className="min-w-0 flex-1">{label}</span>
          {optional && <span className="text-xs font-normal text-muted">{tr('Optional')}</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs font-medium text-danger-ink" role="alert">{error}</span>}
    </Tag>
  );
}

const CONTROL = `w-full rounded-xl border border-line bg-surface text-sm text-ink shadow-xs outline-none transition
  placeholder:text-muted hover:border-line-strong focus:border-primary focus:ring-4 focus:ring-primary/15
  disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger`;

export function Input({ icon: Icon, className = '', ...props }) {
  if (!Icon) return <input className={`${CONTROL} h-11 px-3.5 ${className}`} {...props} />;
  return (
    <span className="relative block">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input className={`${CONTROL} h-11 pl-10 pr-3.5 ${className}`} {...props} />
    </span>
  );
}

export const Textarea = ({ className = '', rows = 3, ...props }) => (
  <textarea className={`${CONTROL} resize-y px-3.5 py-2.5 leading-relaxed ${className}`} rows={rows} {...props} />
);

export function Select({ className = '', children, ...props }) {
  return (
    <span className={`relative block ${className}`}>
      <select className={`${CONTROL} h-11 appearance-none pl-3.5 pr-9`} {...props}>{children}</select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </span>
  );
}

export function Checkbox({ label, description, className = '', ...props }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 text-sm ${className}`}>
      <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
        <input type="checkbox" className="peer size-5 cursor-pointer appearance-none rounded-md border border-line-strong bg-surface transition checked:border-primary checked:bg-primary focus-visible:ring-4 focus-visible:ring-primary/20" {...props} />
        <Check className="pointer-events-none absolute size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      <span>
        <span className="font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}

export function Switch({ checked, onChange, label, description, disabled, ariaLabel }) {
  return (
    <div className="flex items-center justify-between gap-4">
      {(label || description) && (
        <div className="text-sm">
          {label && <p className="font-semibold text-ink">{label}</p>}
          {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
        </div>
      )}
      <button
        type="button" role="switch" aria-checked={checked} aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${checked ? 'bg-primary' : 'bg-surface-3'}`}
      >
        <span className={`inline-block size-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

// A row of mutually exclusive choices (tabs, filters, theme picker).
export function Segmented({ options, value, onChange, size = 'md', className = '', label }) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line bg-surface-2 p-1 no-scrollbar ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.value)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl font-semibold transition
              ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'}
              ${active ? 'bg-surface text-ink shadow-card ring-1 ring-line' : 'text-muted hover:text-ink'}`}
          >
            {Icon && <Icon className="size-4" aria-hidden />}
            {o.label}
            {o.count !== undefined && o.count > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-primary text-primary-fg' : 'bg-surface-3 text-ink-2'}`}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
