import { Check, Minus, X } from 'lucide-react';
import { bookingSteps } from '../../lib/bookingSteps.js';
import { useTranslation } from 'react-i18next';

const DOT = {
  done: 'bg-success text-white',
  current: 'bg-primary text-primary-fg animate-pulse-ring [--pulse-color:rgb(124_58_237/0.45)]',
  todo: 'bg-surface-3 text-muted',
  skipped: 'bg-surface-3 text-muted',
  stopped: 'bg-danger text-white',
};

// Horizontal progress of a booking: Requested → Accepted → … → Done.
export default function Stepper({ booking }) {
  const { t } = useTranslation();
  const steps = bookingSteps(booking);
  return (
    <ol className="flex items-start" aria-label={t('Booking progress')}>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const lineDone = s.state === 'done' && steps[i + 1] && steps[i + 1].state !== 'todo';
        return (
          <li key={s.status} className={`flex items-start ${last ? '' : 'flex-1'}`} aria-current={s.state === 'current' ? 'step' : undefined}>
            <div className="flex w-16 flex-col items-center text-center sm:w-20">
              <span className={`grid size-9 place-items-center rounded-full text-sm font-bold transition ${DOT[s.state]}`}>
                {s.state === 'done' && <Check className="size-4" strokeWidth={3} aria-hidden />}
                {s.state === 'stopped' && <X className="size-4" strokeWidth={3} aria-hidden />}
                {s.state === 'skipped' && <Minus className="size-4" aria-hidden />}
                {(s.state === 'current' || s.state === 'todo') && i + 1}
              </span>
              <span className={`mt-2 text-[11px] font-semibold leading-tight sm:text-xs ${s.state === 'todo' || s.state === 'skipped' ? 'text-muted' : 'text-ink'}`}>{s.label}</span>
            </div>
            {!last && <span className={`mt-[17px] h-1 flex-1 rounded-full ${lineDone ? 'bg-success' : 'bg-surface-3'}`} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
