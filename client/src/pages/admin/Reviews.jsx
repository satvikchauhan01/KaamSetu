import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Star } from 'lucide-react';
import { admin } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import Stars from '../../components/Stars.jsx';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { Badge, Button, Card, EmptyState, ErrorText, PageHeader, Segmented, SkeletonCards } from '../../components/ui.jsx';

const TABS = [
  { value: 'false', label: 'Visible' },
  { value: 'true', label: 'Hidden' },
];

export default function Reviews() {
  const [hidden, setHidden] = useState('false');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(null);
  const { data, error, loading, reload } = useAsync(() => admin.reviews({ hidden, page }), [hidden, page]);
  const list = data?.reviews ?? [];

  return (
    <div>
      <PageHeader eyebrow="Admin console" title="Reviews" subtitle="Hide abusive reviews. A hidden review leaves the public profile and stops counting towards the rating." />
      <Segmented options={TABS} value={hidden} onChange={(v) => { setHidden(v); setPage(1); }} label="Review visibility" className="mb-6" />
      {loading && <SkeletonCards count={2} />}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && list.length === 0 && <EmptyState icon={Star} title="No reviews here" />}
      <div className="grid gap-4 xl:grid-cols-2">
        {!loading && list.map((r) => (
          <Card key={r.id} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Stars value={r.rating} size="sm" />
                <p className="mt-1 text-sm text-muted"><span className="font-semibold text-ink">{r.customer ?? 'Deleted user'}</span> about <span className="font-semibold text-ink">{r.provider ?? 'a provider'}</span></p>
              </div>
              <span className="text-xs text-muted">{new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
            {r.comment ? <p className="rounded-2xl bg-surface-2 p-3 text-sm italic text-ink-2">“{r.comment}”</p> : <p className="text-sm text-muted">No comment.</p>}
            {r.moderation?.reason && <Badge tone="slate">Last action: {r.moderation.reason}</Badge>}
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
              <Link to={`/bookings/${r.bookingId}`} className="text-sm font-semibold text-primary-ink hover:underline">Open booking</Link>
              {r.hidden
                ? <Button size="sm" variant="soft" icon={Eye} onClick={() => setAction({ r, type: 'unhide' })}>Show again</Button>
                : <Button size="sm" variant="danger" icon={EyeOff} onClick={() => setAction({ r, type: 'hide' })}>Hide</Button>}
            </div>
          </Card>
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
        title={action?.type === 'hide' ? 'Hide this review?' : 'Show this review again?'}
        description={action?.type === 'hide' ? 'It is removed from the public profile and the rating.' : 'It goes back on the profile and counts towards the rating again.'}
        confirmText={action?.type === 'hide' ? 'Hide review' : 'Show again'} variant={action?.type === 'hide' ? 'danger-solid' : 'primary'}
        onConfirm={async (reason) => {
          if (action.type === 'hide') await admin.hideReview(action.r.id, reason);
          else await admin.unhideReview(action.r.id, reason);
          reload({ quiet: true });
        }}
      />
    </div>
  );
}
