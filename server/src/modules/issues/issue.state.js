// Issue state machine (R4.3). A warranty issue is fixed by a free revisit
// booking with the same provider (paper V-C); admins can also close any issue.
import { ISSUE_TYPES, ROLES } from '../../config/constants.js';
import { AppError, conflict, forbidden } from '../../utils/errors.js';

export const ISSUE_STATUS = Object.freeze({
  OPEN: 'OPEN',
  REVISIT_BOOKED: 'REVISIT_BOOKED',
  RESOLVED: 'RESOLVED',
  REJECTED: 'REJECTED',
});
export const ISSUE_SYSTEM = 'system';
const S = ISSUE_STATUS;
const ACTIVE = [S.OPEN, S.REVISIT_BOOKED];

function warrantyOnly(issue) {
  if (issue.type !== ISSUE_TYPES.WARRANTY) {
    throw new AppError(400, 'NOT_WARRANTY', 'Only warranty issues get a free revisit');
  }
}

const TRANSITIONS = Object.freeze({
  bookRevisit: { from: [S.OPEN], to: S.REVISIT_BOOKED, by: [ROLES.CUSTOMER], guard: warrantyOnly },
  revisitFailed: { from: [S.REVISIT_BOOKED], to: S.OPEN, by: [ISSUE_SYSTEM] }, // revisit rejected, expired or cancelled
  revisitDone: { from: [S.REVISIT_BOOKED], to: S.RESOLVED, by: [ISSUE_SYSTEM] },
  resolve: { from: ACTIVE, to: S.RESOLVED, by: [ROLES.ADMIN] },
  reject: { from: ACTIVE, to: S.REJECTED, by: [ROLES.ADMIN] },
});

export const canTransitionIssue = (issue, action) => TRANSITIONS[action].from.includes(issue.status);

export function setInitialIssueStatus(issue, actor) {
  issue.status = S.OPEN;
  issue.active = true;
  issue.history.push({ status: S.OPEN, action: 'raise', role: actor.role, at: actor.now });
}

// Throws the same errors transitionIssue() would, without changing anything.
export function assertIssueTransition(issue, action, actor) {
  const t = TRANSITIONS[action];
  if (!t.by.includes(actor.role)) throw forbidden(`A ${actor.role} cannot ${action} an issue`);
  if (!t.from.includes(issue.status)) throw conflict('INVALID_TRANSITION', `Cannot ${action} an issue that is ${issue.status}`);
  t.guard?.(issue);
  return t;
}

export function transitionIssue(issue, action, actor, note) {
  const t = assertIssueTransition(issue, action, actor);
  issue.status = t.to;
  // `active` backs the "one open issue per booking" unique index.
  issue.active = ACTIVE.includes(t.to);
  issue.history.push({ status: t.to, action, role: actor.role, note, at: actor.now });
}
