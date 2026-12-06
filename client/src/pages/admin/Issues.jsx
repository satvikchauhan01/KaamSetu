import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, MessageSquareWarning, XCircle } from 'lucide-react';
import { issues } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { ISSUE_STATUS } from '../../components/booking/IssuePanel.jsx';
import { Badge, Button, Card, EmptyState, ErrorText, PageHeader, Segmented, SkeletonCards } from '../../components/ui.jsx';
import { dateLabel } from '../../lib/format.js';

const TABS = [
  { value: 'OPEN', label: 'Open' },
  { value: 'REVISIT_BOOKED', label: 'Revisit booked' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'REJECTED', label: 'Closed' },
];

function IssueCard({ issue, onDecide }) {
  const decidable = ['OPEN', 'REVISIT_BOOKED'].includes(issue.status);
  const [tone, label] = ISSUE_STATUS[issue.status];
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-ink">{issue.job} <span className="font-normal text-muted">· {dateLabel(issue.jobDate)}</span></p>
          <p className="text-sm text-muted">Customer: {issue.customerName} · Provider: {issue.providerName}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Badge tone={issue.type === 'WARRANTY' ? 'blue' : 'orange'}>{issue.type === 'WARRANTY' ? 'Warranty' : 'Complaint'}</Badge>
          <Badge tone={tone} dot>{label}</Badge>
        </div>
      </div>
      <p className="rounded-2xl bg-surface-2 p-3 text-sm text-ink-2">{issue.description}</p>
      {issue.history.at(-1)?.note && <p className="text-xs text-muted">Last note: {issue.history.at(-1).note}</p>}
      <Link to={`/bookings/${issue.bookingId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-ink hover:underline">
        Open the booking and its chat <ArrowRight className="size-4" aria-hidden />
      </Link>
      {decidable && (
        <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-3">
          <Button size="sm" variant="success" icon={CheckCircle2} onClick={() => onDecide(issue, 'resolve')}>Mark resolved</Button>
          <Button size="sm" variant="danger" icon={XCircle} onClick={() => onDecide(issue, 'reject')}>Close without action</Button>
        </div>
      )}
    </Card>
  );
}

export default function Issues() {
  const [status, setStatus] = useState('OPEN');
  const [decision, setDecision] = useState(null);
  const { data, error, loading, reload } = useAsync(() => issues.list({ status }), [status]);
  const list = data?.issues ?? [];

  return (
    <div>
      <PageHeader eyebrow="Admin console" title="Issues" subtitle="Warranty problems and complaints. Every decision is written to the audit log." />
      <Segmented options={TABS} value={status} onChange={setStatus} label="Issue status" className="mb-6" />
      {loading && <SkeletonCards count={2} />}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && list.length === 0 && <EmptyState icon={MessageSquareWarning} title="Nothing here">No issues with this status.</EmptyState>}
      <div className="grid gap-4 xl:grid-cols-2">
        {!loading && list.map((i) => <IssueCard key={i.id} issue={i} onDecide={(issue, action) => setDecision({ issue, action })} />)}
      </div>
      <ReasonModal
        open={Boolean(decision)} onClose={() => setDecision(null)}
        title={decision?.action === 'resolve' ? 'Mark this issue resolved?' : 'Close without action?'}
        description="Both the customer and the provider see your note."
        label="Note for both sides" confirmText={decision?.action === 'resolve' ? 'Mark resolved' : 'Close issue'}
        variant={decision?.action === 'resolve' ? 'success' : 'danger-solid'}
        onConfirm={async (note) => {
          await issues[decision.action](decision.issue.id, note);
          reload({ quiet: true });
        }}
      />
    </div>
  );
}
