import { HOURLY_BILLING_STEP_MINUTES, PRICING_MODELS } from '../../config/constants.js';

const rs = (paise) => `Rs. ${(paise / 100).toLocaleString('en-IN')}`;

// Hourly jobs are billed on the time between the start and finish OTPs (both
// confirmed by the customer), rounded up to the next 30 minutes, minimum 30.
export function billableMinutes(booking) {
  const step = HOURLY_BILLING_STEP_MINUTES;
  const started = booking.workStartedAt && new Date(booking.workStartedAt).getTime();
  const ended = booking.workEndedAt && new Date(booking.workEndedAt).getTime();
  const actual = started && ended ? (ended - started) / 60000 : booking.service.durationMinutes;
  return Math.max(step, Math.ceil(actual / step) * step);
}

// What the customer owes for a COMPLETED booking, as invoice lines in paise (R4.6).
export function computeCharges(booking) {
  const s = booking.service;
  switch (s.pricingModel) {
    case PRICING_MODELS.HOURLY: {
      const minutes = billableMinutes(booking);
      return [{
        label: `${s.title} (${minutes / 60} hr at ${rs(s.pricePaise)}/hr)`,
        amountPaise: Math.round((s.pricePaise * minutes) / 60),
      }];
    }
    case PRICING_MODELS.INSPECTION: {
      const lines = [{ label: 'Visit and inspection charge', amountPaise: s.visitChargePaise ?? 0 }];
      if (booking.quote?.decision === 'APPROVED') {
        lines.push(...booking.quote.items.map((i) => ({ label: i.label, amountPaise: i.amountPaise })));
      }
      return lines;
    }
    default:
      return [{ label: s.title, amountPaise: s.pricePaise ?? 0 }];
  }
}

export const totalOf = (lines) => lines.reduce((sum, l) => sum + l.amountPaise, 0);
