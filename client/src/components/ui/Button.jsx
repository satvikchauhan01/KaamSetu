import { Link } from 'react-router-dom';
import { Spinner } from './Feedback.jsx';

const VARIANTS = {
  primary: 'bg-primary text-primary-fg shadow-sm hover:bg-primary-hover hover:shadow-glow',
  gradient: 'bg-aurora text-white shadow-glow hover:brightness-110',
  secondary: 'border border-line bg-surface text-ink shadow-xs hover:border-line-strong hover:bg-surface-2',
  soft: 'bg-primary-soft text-primary-ink hover:bg-primary/20',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  danger: 'border border-danger/30 bg-surface text-danger-ink hover:bg-danger-soft',
  'danger-solid': 'bg-danger text-white shadow-sm hover:brightness-110',
  success: 'bg-success text-white shadow-sm hover:brightness-110',
  accent: 'bg-accent text-white shadow-sm hover:brightness-110',
  white: 'bg-white text-brand-800 shadow-sm hover:bg-brand-50',
};

const SIZES = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2.5 rounded-2xl px-6 text-[15px]',
  icon: 'size-10 rounded-xl',
  'icon-sm': 'size-8 rounded-lg',
};

export const buttonClass = ({ variant = 'primary', size = 'md', block = false, className = '' } = {}) =>
  `inline-flex shrink-0 select-none items-center justify-center font-semibold transition duration-150 active:scale-[0.98]
   disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant] ?? VARIANTS.primary} ${SIZES[size]} ${block ? 'w-full' : ''} ${className}`;

const iconSize = (size) => (size === 'sm' || size === 'icon-sm' ? 'size-3.5' : size === 'lg' ? 'size-5' : 'size-4');

export function Button({
  variant = 'primary', size = 'md', block = false, loading = false, icon: Icon, iconRight: IconRight, className = '', children, ...props
}) {
  return (
    <button
      type="button"
      className={buttonClass({ variant, size, block, className })}
      disabled={loading || props.disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner small /> : Icon && <Icon className={iconSize(size)} aria-hidden />}
      {children}
      {IconRight && !loading && <IconRight className={iconSize(size)} aria-hidden />}
    </button>
  );
}

export function ButtonLink({ to, href, variant = 'primary', size = 'md', block = false, icon: Icon, iconRight: IconRight, className = '', children, ...props }) {
  const cls = buttonClass({ variant, size, block, className });
  const inner = (
    <>
      {Icon && <Icon className={iconSize(size)} aria-hidden />}
      {children}
      {IconRight && <IconRight className={iconSize(size)} aria-hidden />}
    </>
  );
  if (href) return <a href={href} className={cls} {...props}>{inner}</a>;
  return <Link to={to} className={cls} {...props}>{inner}</Link>;
}

export function IconButton({ icon: Icon, label, variant = 'ghost', size = 'icon', className = '', badge, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={`relative ${buttonClass({ variant, size, className })}`} {...props}>
      <Icon className={size === 'icon-sm' ? 'size-4' : 'size-[18px]'} aria-hidden />
      {badge}
    </button>
  );
}
