import { useState } from 'react';
import { AlertTriangle, CheckCheck, ClipboardList, Siren, XCircle } from 'lucide-react';
import { admin } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import BookingCard from '../../components/booking/BookingCard.jsx';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { Button, EmptyState, ErrorText, PageHeader, Segmented, Select, SkeletonCards } from '../../components/ui.jsx';
import { STATUS } from '../../lib/format.js';

const VIEWS = [
  { value: 'attention', label: 'Needs attention', icon: Siren },
  { value: 'all', label: 'All bookings', icon: ClipboardList },
];
const OPEN = ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'QUOTED', 'IN_PROGRESS'];

export default function Bookings() {
  const [view, setView] = useState('attention');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(null);
  const { data, error, loading, reload } = useAsync(
    () => admin.bookings({ view, status: view === 'all' && status ? status : undefined, page }),
    [view, status, page],
  );
  const list = data?.bookings ?? [];

  return (
    <div>
      <PageHeader eyebrow="Admin console" title="Bookings" subtitle="Stuck jobs show up under Needs attention: work running 12 hours past its end, or quotes unanswered for a day." />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Segmented options={VIEWS} value={view} onChange={(v) => { setView(v); setPage(1); }} label="Which bookings" />
        {view === 'all' && (
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-56" aria-label="Status">
            <option value="">Any status</option>
            {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </Select>
        )}
      </div>

      {loading && <SkeletonCards count={3} className="space-y-3" />}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && list.length === 0 && (
        <EmptyState icon={view === 'attention' ? CheckCheck : ClipboardList} title={view === 'attention' ? 'Nothing is stuck' : 'No bookings match'}>
          {view === 'attention' ? 'Every running job is moving normally.' : 'Try another status.'}
        </EmptyState>
      )}
      <div className="space-y-3">
        {!loading && list.map((b, i) => (
          <div key={b.id} className="space-y-2">
            {b.attention && (
              <p className="flex items-center gap-2 text-sm font-semibold text-warning-ink"><AlertTriangle className="size-4" aria-hidden />{b.attention}</p>
            )}
            <BookingCard b={b} role="admin" index={i} />
            {OPEN.includes(b.status) && (
              <div className="flex flex-wrap gap-2 pl-1">
                {['QUOTED', 'IN_PROGRESS'].includes(b.status) && (
                  <Button size="sm" variant="soft" icon={CheckCheck} onClick={() => setAction({ b, type: 'complete' })}>Mark completed</Button>
                )}
                <Button size="sm" variant="danger" icon={XCircle} onClick={() => setAction({ b, type: 'cancel' })}>Cancel booking</Button>
              </div>
            )}
          </div>
        ))}
      </div>
      {!loading && (page > 1 || data?.hasMore) && (
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="self-center text-sm text-muted">Page {page}</span>
          <Button variant="secondary" size="sm" disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}

      <ReasonModal
        open={Boolean(action)} onClose={() => setAction(null)}
        title={action?.type === 'complete' ? 'Mark this job completed?' : 'Cancel this booking?'}
        description={action?.type === 'complete'
          ? 'Use this when the provider finished but could not close the job in the app. An unanswered quote counts as rejected. Payment opens as usual.'
          : 'The slot is freed and both sides are told.'}
        confirmText={action?.type === 'complete' ? 'Mark completed' : 'Cancel booking'}
        variant={action?.type === 'complete' ? 'primary' : 'danger-solid'}
        onConfirm={async (reason) => {
          if (action.type === 'complete') await admin.completeBooking(action.b.id, reason);
          else await admin.cancelBooking(action.b.id, reason);
          reload({ quiet: true });
        }}
      />
    </div>
  );
}
