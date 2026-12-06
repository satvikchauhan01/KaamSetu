const DAY_MS = 24 * 60 * 60 * 1000;

// When the job ended: the finish OTP time, or the last event (a rejected quote).
export const completedAt = (b) => new Date(b.workEndedAt ?? b.history.at(-1)?.at);

// End of the warranty for a completed booking, or null if it has none.
// Free revisits carry no warranty of their own.
export function warrantyEnds(b) {
  const days = b.service.warrantyDays;
  return days && !b.revisitOf ? new Date(completedAt(b).getTime() + days * DAY_MS) : null;
}
