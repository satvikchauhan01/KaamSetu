import { useState } from 'react';
import { BadgeCheck, Ban, FileText, Phone, ShieldCheck, ShieldX } from 'lucide-react';
import { admin, documents } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import { CategoryIcon } from '../../components/brand.jsx';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { VERIFICATION_BADGE } from '../../components/provider/DocumentsCard.jsx';
import { Avatar, Badge, Button, Card, EmptyState, ErrorText, PageHeader, Segmented, SkeletonCards } from '../../components/ui.jsx';
import { categoryLabel } from '../../lib/format.js';

const TABS = [
  { value: 'PENDING', label: 'Waiting' },
  { value: 'VERIFIED', label: 'Checked' },
  { value: 'REJECTED', label: 'Not accepted' },
  { value: 'UNSUBMITTED', label: 'No documents' },
];
const DOC_TYPES = { ID_PROOF: 'ID proof', ADDRESS_PROOF: 'Address proof', SKILL_CERTIFICATE: 'Skill certificate' };

function ProviderCard({ p, onDecide }) {
  const status = p.verification.status;
  const [tone, label] = VERIFICATION_BADGE[status];
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-4">
        <Avatar name={p.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="truncate text-lg font-bold">{p.name}</p>
            <Badge tone={tone} dot>{label}</Badge>
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-muted"><Phone className="size-3.5" aria-hidden />+91 {p.phone} · {p.area || 'area not set'} · {p.experienceYears} yrs</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.categories.length === 0 && <span className="text-xs text-muted">No categories yet</span>}
            {p.categories.map((c) => (
              <span key={c} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2 text-xs font-semibold text-ink-2">
                <CategoryIcon category={c} size="sm" className="!size-5 !rounded-full [&_svg]:!size-3" />{categoryLabel(c)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Documents</p>
        {p.documents.length === 0 && <p className="text-sm text-muted">None uploaded.</p>}
        <ul className="space-y-1.5">
          {p.documents.map((d) => (
            <li key={d.id}>
              <a className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm transition hover:border-primary/40" href={documents.fileUrl(d.id)} target="_blank" rel="noreferrer">
                <FileText className="size-4 text-primary" aria-hidden />
                <span className="font-semibold text-ink">{DOC_TYPES[d.docType]}</span>
                <span className="truncate text-muted">{d.originalName}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {p.verification.note && <p className="rounded-xl bg-surface-2 p-3 text-sm text-ink-2">Last note: {p.verification.note}</p>}
      {(status === 'PENDING' || status === 'VERIFIED') && (
        <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
          {status === 'PENDING' && <Button variant="success" icon={BadgeCheck} onClick={() => onDecide(p, 'verify')}>Documents OK, verify</Button>}
          <Button variant="danger" icon={status === 'PENDING' ? ShieldX : Ban} onClick={() => onDecide(p, 'reject')}>
            {status === 'PENDING' ? 'Reject' : 'Revoke verification'}
          </Button>
        </div>
      )}
    </Card>
  );
}

export default function Providers() {
  const [status, setStatus] = useState('PENDING');
  const [decision, setDecision] = useState(null);
  const { data, error, loading, reload } = useAsync(() => admin.providers({ status }), [status]);
  const list = data?.providers ?? [];
  const verify = decision?.action === 'verify';

  return (
    <div>
      <PageHeader eyebrow="Admin console" title="Provider verification" subtitle="Check each provider's documents. Every decision is written to the audit log." />
      <Segmented options={TABS} value={status} onChange={setStatus} label="Verification status" className="mb-6" />
      {loading && <SkeletonCards count={2} />}
      {!loading && <ErrorText error={error} onRetry={reload} />}
      {!loading && !error && list.length === 0 && <EmptyState icon={ShieldCheck} title="Nothing here" >No providers with this status.</EmptyState>}
      <div className="grid gap-4 xl:grid-cols-2">
        {!loading && list.map((p) => <ProviderCard key={p.id} p={p} onDecide={(prov, action) => setDecision({ p: prov, action })} />)}
      </div>
      <ReasonModal
        open={Boolean(decision)} onClose={() => setDecision(null)}
        title={verify ? `Verify ${decision?.p.name}?` : `${decision?.p.verification.status === 'VERIFIED' ? 'Revoke' : 'Reject'} ${decision?.p.name}?`}
        description={verify ? 'They will appear in search with the "Documents checked by admin" badge.' : 'They will not appear in search. The provider sees your note.'}
        label={verify ? 'Note' : 'Reason shown to the provider'} optional={verify}
        confirmText={verify ? 'Verify' : 'Confirm'} variant={verify ? 'success' : 'danger-solid'}
        onConfirm={async (note) => {
          if (verify) await admin.verify(decision.p.id, note);
          else await admin.reject(decision.p.id, note);
          reload({ quiet: true });
        }}
      />
    </div>
  );
}
