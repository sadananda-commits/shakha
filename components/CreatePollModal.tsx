import { useEffect, useRef, useState } from 'react';
import { callHssApi, HssApiError } from '@/lib/hssApi';
import type { Auth } from '@/lib/media';
import {
  type Poll, type Audience, type NamesLevel, type ResultsLevel,
  AUDIENCE_LABEL, NAMES_LABEL, RESULTS_LABEL, DURATIONS,
} from '@/lib/polls';

export default function CreatePollModal({
  auth,
  canCreate,
  onClose,
  onCreated,
}: {
  auth: Auth;
  canCreate: Audience[];
  onClose: () => void;
  onCreated: (p: Poll) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [audience, setAudience] = useState<Audience>(canCreate.includes('all_members') ? 'all_members' : canCreate[0]);
  const [names, setNames] = useState<NamesLevel>('host_only');
  const [results, setResults] = useState<ResultsLevel>('all');
  const [hours, setHours] = useState(168);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const setOpt = (i: number, v: string) => setOptions(options.map((o, j) => (j === i ? v : o)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const poll = await callHssApi<Poll>('createPoll', {
        ...auth, title, description, options, audience, namesVisibility: names, resultsVisibility: results, durationHours: hours,
      });
      onCreated(poll);
    } catch (err) {
      setError(err instanceof HssApiError ? err.message : 'Could not create the poll.');
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/50 p-0 sm:items-start sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="poll-modal-title"
        className="w-full max-w-lg rounded-t-card bg-paper-raised shadow-xl sm:rounded-card"
      >
        <div className="h-1.5 rounded-t-card bg-gradient-to-r from-marigold via-vermilion to-sage" aria-hidden="true" />
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 id="poll-modal-title" className="font-display text-xl font-bold text-ink">Create a poll</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="text-ink-light">✕</button>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-ink">Question *</span>
            <input ref={titleRef} className="input mt-1" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What should we decide?" />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Details (optional)</span>
            <textarea className="input mt-1" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">Options * (2 to 10)</legend>
            {options.map((o, i) => (
              <div key={i} className="flex gap-2">
                <input className="input" maxLength={120} value={o} onChange={(e) => setOpt(i, e.target.value)} placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} />
                {options.length > 2 && (
                  <button type="button" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label={`Remove option ${i + 1}`} className="px-2 text-vermilion">✕</button>
                )}
              </div>
            ))}
            {options.length < 10 && (
              <button type="button" onClick={() => setOptions([...options, ''])} className="text-sm text-marigold-dark underline underline-offset-2">+ Add option</button>
            )}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-ink">Who can vote</span>
              <select className="input mt-1" value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                {canCreate.map((a) => <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Poll ends</span>
              <select className="input mt-1" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {DURATIONS.map((d) => <option key={d.hours} value={d.hours}>{d.label}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Who sees vote counts</span>
              <select className="input mt-1" value={results} onChange={(e) => setResults(e.target.value as ResultsLevel)}>
                {(Object.keys(RESULTS_LABEL) as ResultsLevel[]).map((k) => <option key={k} value={k}>{RESULTS_LABEL[k]}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Who sees voter names</span>
              <select className="input mt-1" value={names} onChange={(e) => setNames(e.target.value as NamesLevel)}>
                {(Object.keys(NAMES_LABEL) as NamesLevel[]).map((k) => <option key={k} value={k}>{NAMES_LABEL[k]}</option>)}
              </select>
            </label>
          </div>
          <p className="text-xs text-ink-muted">You can always see the counts and names of your own poll, and close or delete it.</p>

          {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="text-sm text-ink-light underline underline-offset-2">Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Creating…' : 'Create poll'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
