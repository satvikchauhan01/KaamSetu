import { useEffect, useState } from 'react';
import { RotateCcw, Save, Scale, SlidersHorizontal, Zap } from 'lucide-react';
import { admin } from '../../api/endpoints.js';
import { useAction, useAsync } from '../../hooks/useAsync.js';
import { Alert, Button, Card, CardTitle, ErrorText, PageHeader, Segmented, SkeletonCards } from '../../components/ui.jsx';
import { FACTOR_TEXT, normalizeWeights, sumIsValid, weightSum } from '../../lib/weights.js';

const PROFILES = [
  { value: 'normal', label: 'Normal search', icon: Scale },
  { value: 'urgent', label: 'Urgent search', icon: Zap },
];

// Edits the six weights of the ranking score (paper VI-B). Changes apply to
// search at once and are written to the audit log with old and new values.
export default function Ranking() {
  const { data, error, loading, reload, setData } = useAsync(() => admin.rankingWeights(), []);
  const { busy, error: saveError, run } = useAction();
  const [profile, setProfile] = useState('normal');
  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data) setDraft({ ...data.weights[profile] });
    setSaved(false);
  }, [data, profile]);

  if (error) return <ErrorText error={error} onRetry={reload} />;
  if (loading || !draft) return <SkeletonCards count={1} className="space-y-4" />;

  const total = weightSum(draft);
  const valid = sumIsValid(draft);
  const changed = data.factors.some((f) => draft[f] !== data.weights[profile][f]);
  const set = (factor, value) => { setSaved(false); setDraft({ ...draft, [factor]: Math.round(value * 1000) / 1000 }); };

  const save = () => run('save', async () => {
    setData(await admin.updateRankingWeights({ profile, weights: draft }));
    setSaved(true);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin console" title="Ranking weights"
        subtitle="Each provider's score is the sum of six factors (each 0 to 1) times these weights. The weights must add up to 1."
      />
      <Segmented options={PROFILES} value={profile} onChange={setProfile} label="Weight profile" />
      <Card>
        <CardTitle
          icon={SlidersHorizontal} title={profile === 'urgent' ? 'Urgent profile' : 'Normal profile'}
          subtitle={profile === 'urgent' ? 'Used when the customer turns on Urgent.' : 'Used for every other search.'}
          action={(
            <span className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${valid ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'}`}>
              Sum {total.toFixed(3)}
            </span>
          )}
        />
        <div className="space-y-5">
          {data.factors.map((f) => {
            const [label, hint] = FACTOR_TEXT[f] ?? [f, ''];
            return (
              <div key={f} className="grid items-center gap-2 sm:grid-cols-[200px_1fr_80px]">
                <div>
                  <p className="text-sm font-semibold text-ink">{label}</p>
                  <p className="text-xs text-muted">{hint}</p>
                </div>
                <input
                  type="range" min="0" max="1" step="0.01" value={draft[f]} aria-label={`${label} weight`}
                  onChange={(e) => set(f, Number(e.target.value))} className="w-full accent-[var(--color-primary)]"
                />
                <input
                  type="number" min="0" max="1" step="0.001" value={draft[f]} aria-label={`${label} weight value`}
                  onChange={(e) => set(f, Math.min(1, Math.max(0, Number(e.target.value) || 0)))}
                  className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-right text-sm tabular-nums text-ink outline-none focus:border-primary"
                />
              </div>
            );
          })}
        </div>
        <div className="mt-6 h-3 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="flex h-full gap-[2px]">
            {data.factors.map((f) => <span key={f} className="h-full bg-primary first:rounded-l-full" style={{ width: `${(draft[f] / Math.max(total, 1)) * 100}%`, opacity: 0.45 + 0.55 * (draft[f] / Math.max(...Object.values(draft), 0.001)) }} title={`${FACTOR_TEXT[f]?.[0]}: ${draft[f]}`} />)}
          </div>
        </div>
        {!valid && <Alert tone="warning" className="mt-4" action={<Button size="sm" variant="secondary" onClick={() => setDraft(normalizeWeights(draft))}>Scale to 1</Button>}>The weights add up to {total.toFixed(3)}. They must add up to 1.</Alert>}
        {saveError && <Alert tone="error" className="mt-4">{saveError.message}</Alert>}
        {saved && <Alert tone="success" className="mt-4">Saved. Search uses the new weights now.</Alert>}
        <div className="mt-6 flex flex-wrap gap-2">
          <Button icon={Save} disabled={!valid || !changed} loading={busy === 'save'} onClick={save}>Save weights</Button>
          <Button variant="ghost" icon={RotateCcw} onClick={() => { setSaved(false); setDraft({ ...data.defaults[profile] }); }}>Paper defaults (Table V)</Button>
        </div>
        {data.updatedAt && <p className="mt-4 text-xs text-muted">Last changed {new Date(data.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.</p>}
      </Card>
    </div>
  );
}
