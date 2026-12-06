import { useEffect, useState } from 'react';
import { Search, UserCheck, UserX, Users as UsersIcon } from 'lucide-react';
import { admin } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { roleLabel } from '../../components/layout/nav.js';
import { Avatar, Badge, Button, Card, EmptyState, ErrorText, Input, PageHeader, Segmented, Select, SkeletonCards } from '../../components/ui.jsx';

const STATUS = [
  { value: '', label: 'Everyone' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];

export default function Users() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState(null);

  // Wait for typing to pause before searching.
  useEffect(() => {
    const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading, reload } = useAsync(
    () => admin.users({ q: query || undefined, role: role || undefined, status: status || undefined, page }),
    [query, role, status, page],
  );
  const list = data?.users ?? [];

  return (
    <div>
      <PageHeader eyebrow="Admin console" title="Users" subtitle="Find people by name or phone. Suspending someone ends their sessions and cancels their open bookings." />
      <Card className="mb-6 grid gap-3 md:grid-cols-[1fr_180px_auto] md:items-center">
        <Input icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or phone number" aria-label="Search users" />
        <Select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Role">
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="provider">Providers</option>
          <option value="admin">Admins</option>
        </Select>
        <Segmented options={STATUS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} size="sm" label="Account status" />
      </Card>

      {loading && <SkeletonCards count={3} className="space-y-3" />}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && list.length === 0 && <EmptyState icon={UsersIcon} title="No users match">Try a different name, number or filter.</EmptyState>}
      {!loading && list.length > 0 && (
        <Card padded={false} className="divide-y divide-line overflow-hidden">
          {list.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-4 p-4">
              <Avatar name={u.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-ink">{u.name}</p>
                <p className="text-sm text-muted">+91 {u.phone}{u.email ? ` · ${u.email}` : ''}</p>
                {!u.active && u.suspendReason && <p className="mt-1 text-xs text-danger-ink">Suspended: {u.suspendReason}</p>}
              </div>
              <Badge tone={u.role === 'admin' ? 'violet' : u.role === 'provider' ? 'orange' : 'blue'}>{roleLabel(u.role)}</Badge>
              <Badge tone={u.active ? 'green' : 'red'} dot>{u.active ? 'Active' : 'Suspended'}</Badge>
              <span className="text-xs text-muted">Joined {new Date(u.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              {u.role !== 'admin' && (u.active
                ? <Button size="sm" variant="danger" icon={UserX} onClick={() => setAction({ u, type: 'suspend' })}>Suspend</Button>
                : <Button size="sm" variant="soft" icon={UserCheck} onClick={() => setAction({ u, type: 'reactivate' })}>Reactivate</Button>)}
            </div>
          ))}
        </Card>
      )}
      {!loading && (page > 1 || data?.hasMore) && (
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="self-center text-sm text-muted">Page {page}</span>
          <Button variant="secondary" size="sm" disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}

      <ReasonModal
        open={Boolean(action)} onClose={() => setAction(null)}
        title={action?.type === 'suspend' ? `Suspend ${action?.u.name}?` : `Reactivate ${action?.u.name}?`}
        description={action?.type === 'suspend'
          ? 'They are logged out everywhere at once. Their open bookings are cancelled and the other side is told.'
          : 'They can log in again. Cancelled bookings stay cancelled.'}
        optional={action?.type === 'reactivate'} label={action?.type === 'suspend' ? 'Reason' : 'Note'}
        confirmText={action?.type === 'suspend' ? 'Suspend' : 'Reactivate'} variant={action?.type === 'suspend' ? 'danger-solid' : 'primary'}
        onConfirm={async (reason) => {
          if (action.type === 'suspend') await admin.suspend(action.u.id, reason);
          else await admin.reactivate(action.u.id, reason);
          reload({ quiet: true });
        }}
      />
    </div>
  );
}
