import { useState } from 'react';
import { ArrowRight, Mic, MicOff, Search, Sparkles, Wand2 } from 'lucide-react';
import { classifier } from '../../api/endpoints.js';
import { useSpeech } from '../../hooks/useSpeech.js';
import { CATEGORIES, categoryLabel } from '../../lib/format.js';
import { CategoryIcon } from '../brand.jsx';
import { tk } from '../../lib/i18nText.js';
import { Alert, Button } from '../ui.jsx';
import { useTranslation } from 'react-i18next';

const EXAMPLES = ['Kitchen tap is leaking', 'पंखा नहीं चल रहा', 'AC thanda nahi kar raha'];

function Chip({ category, onClick, strong = false }) {
  const { t } = useTranslation();
  return (
    <button
      type="button" onClick={() => onClick(category)}
      className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold transition hover:-translate-y-0.5
        ${strong ? 'border-primary/40 bg-primary-soft text-primary-ink' : 'border-line bg-surface text-ink hover:border-primary/40'}`}
    >
      <CategoryIcon category={category} size="sm" /> {categoryLabel(category)}
    </button>
  );
}

// "What's the problem?" Free text (typed or spoken) goes to the classifier (paper
// VI-C). A confident answer is offered as the next step; an unsure one shows the
// top 3 to choose from. Whatever the customer picks is sent back, to build real data.
export default function ProblemBox({ onCategory }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [lang, setLang] = useState('en-IN');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const speech = useSpeech({ lang, onText: (said) => setText(said) });

  const submit = async (e) => {
    e?.preventDefault();
    if (text.trim().length < 3) return;
    setBusy(true);
    setError(null);
    setShowAll(false);
    try {
      setResult(await classifier.classify(text.trim()));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const pick = (category) => {
    if (result?.id) classifier.choose(result.id, category).catch(() => {}); // a label for future training only
    onCategory(category);
  };

  const others = result ? Object.keys(CATEGORIES).filter((c) => c !== result.category) : [];

  return (
    <div className="w-full">
      <form onSubmit={submit} className="rounded-3xl border border-line bg-surface p-2 shadow-lift">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex flex-1 items-center">
            <span className="sr-only">{t('Describe your problem')}</span>
            <Sparkles className="pointer-events-none absolute left-4 size-5 text-primary" aria-hidden />
            <input
              name="problem"
              value={text} onChange={(e) => setText(e.target.value)} maxLength={500}
              placeholder={speech.listening ? t('Listening…') : t('Describe the problem, e.g. “fan is making noise”')}
              className="h-14 w-full rounded-2xl bg-transparent pl-12 pr-14 text-base text-ink outline-none placeholder:text-muted"
            />
            {speech.supported && (
              <button
                type="button" onClick={speech.listening ? speech.stop : speech.start}
                aria-label={speech.listening ? t('Stop voice input') : t('Speak instead of typing')}
                className={`absolute right-2 grid size-10 place-items-center rounded-xl transition
                  ${speech.listening ? 'animate-pulse-ring bg-danger text-white' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}
              >
                {speech.listening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
              </button>
            )}
          </label>
          <Button type="submit" size="lg" variant="gradient" icon={Search} loading={busy} disabled={text.trim().length < 3} className="sm:w-auto">
            {t('Find help')}
          </Button>
        </div>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-1 text-xs text-muted">
        <span>{t('Works in English, हिंदी and Hinglish. Try:')}</span>
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-full border border-line bg-surface/70 px-2.5 py-1 font-medium text-ink-2 hover:border-primary/40 hover:text-ink">
            {ex}
          </button>
        ))}
        {speech.supported && (
          <span className="ml-auto inline-flex items-center gap-1">
            {t('Voice:')}
            {[['en-IN', 'English'], ['hi-IN', 'हिंदी']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setLang(v)} aria-pressed={lang === v}
                className={`rounded-full px-2 py-0.5 font-semibold ${lang === v ? 'bg-primary-soft text-primary-ink' : 'hover:text-ink'}`}>{l}</button>
            ))}
          </span>
        )}
      </div>
      {speech.error && <p className="mt-2 px-1 text-xs text-warning-ink">{t(speech.error)}</p>}
      {error && <Alert tone="error" className="mt-3">{t(error.message)}</Alert>}

      {result && (
        <div className="mt-4 animate-fade-up rounded-3xl border border-line bg-surface/90 p-4 shadow-card sm:p-5" aria-live="polite">
          {result.category ? (
            <div className="flex flex-wrap items-center gap-4">
              <CategoryIcon category={result.category} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t('Looks like you need')}</p>
                <p className="text-lg font-extrabold text-ink">
                  {categoryLabel(result.category)}
                  <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 align-middle text-xs font-bold text-success-ink">
                    {t('{{n}}% match', { n: Math.round(result.confidence * 100) })}
                  </span>
                </p>
              </div>
              <Button iconRight={ArrowRight} onClick={() => pick(result.category)}>{t('Continue')}</Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-primary-soft text-primary-ink"><Wand2 className="size-5" aria-hidden /></span>
              <p className="text-sm font-semibold text-ink">
                {result.suggestions.length ? t('Which of these fits best?') : t('We could not tell from that. Which service do you need?')}
              </p>
            </div>
          )}
          {!result.category && result.suggestions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {result.suggestions.map((s, i) => <Chip key={s.category} category={s.category} onClick={pick} strong={i === 0} />)}
            </div>
          )}
          <div className="mt-4 border-t border-line pt-3">
            {!showAll ? (
              <button type="button" onClick={() => setShowAll(true)} className="text-sm font-semibold text-primary-ink hover:underline">
                {result.category ? t('Not right? Choose another service') : t('Show all services')}
              </button>
            ) : (
              <div className="flex flex-wrap gap-2">{others.map((c) => <Chip key={c} category={c} onClick={pick} />)}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
