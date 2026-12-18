import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { callHssApi, HssApiError } from '@/lib/hssApi';
import type { Auth } from '@/lib/media';
import {
  type Poll, type Audience, type NamesLevel, type ResultsLevel,
  AUDIENCE_LABEL, NAMES_LABEL, RESULTS_LABEL, DURATIONS, KEEP_END,
} from '@/lib/polls';

type Opt = { id?: string; text: string; votes: number };

/**
 * Create a poll, or edit one (pass `poll`). Opens as a drawer on the right, drawn on top of the page header,
 * so every field is visible. Editing never removes votes: an option that has votes cannot be removed.
 */
export default function CreatePollModal({
  auth,
  canCreate,
  shakhaChoices,
  poll,
  onClose,
  onSaved,
}: {
  auth: Auth;
  canCreate: Audience[];
  shakhaChoices: { id: string; name: string }[];
  poll?: Poll;
  onClose: () => void;
  onSaved: (p: Poll, wasEdit: boolean) => void;
}) {
  const editing = !!poll;
  const [title, setTitle] = useState(poll?.title ?? '');
  const [description, setDescription] = useState(poll?.description ?? '');
  const [options, setOptions] = useState<Opt[]>(
    poll ? poll.options.map((o) => ({ id: o.id, text: o.text, votes: o.votes ?? 0 })) : [{ text: '', votes: 0 }, { text: '', votes: 0 }]
  );
  const [audience, setAudience] = useState<Audience>(
    poll && canCreate.includes(poll.audience) ? poll.audience : canCreate.includes('all_members') ? 'all_members' : canCreate[0]
  );
  const [names, setNames] = useState<NamesLevel>(poll?.namesVisibility ?? 'host_only');
  const [results, setResults] = useState<ResultsLevel>(poll?.resultsVisibility ?? 'all');
  const [hours, setHours] = useState(editing ? KEEP_END : 168);
  const [limited, setLimited] = useState(!!poll?.shakhaIds.length);
  const [picked, setPicked] = useState<string[]>(poll?.shakhaIds ?? []);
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

  const setOpt = (i: number, text: string) => setOptions(options.map((o, j) => (j === i ? { ...o, text } : o)));
  const toggleShakha = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (limited && picked.length === 0) return setError('Choose at least one Shakha, or switch to All Shakhas.');
    setBusy(true);
    setError('');
    try {
      const body = {
        ...auth, title, description, audience, namesVisibility: names, resultsVisibility: results,
        shakhaIds: limited ? picked : [],
        options: editing ? options.map((o) => ({ id: o.id, text: o.text })) : options.map((o) => o.text),
        durationHours: hours === KEEP_END ? 'keep' : hours,
      };
      const saved = editing
        ? await callHssApi<Poll>('updatePoll', { ...body, pollId: poll!.id })
        : await callHssApi<Poll>('createPoll', body);
      onSaved(saved, editing);
    } catch (err) {
      setError(err instanceof HssApiError ? err.message : 'Could not save the poll.');
      setBusy(false);
    }
  }

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="poll-drawer-title"
        className="absolute right-0 top-0 flex h-full w-full flex-col overflow-y-auto bg-paper-raised shadow-2xl sm:max-w-md"
      >
        <div className="h-1.5 flex-shrink-0 bg-gradient-to-r from-marigold via-vermilion to-sage" aria-hidden="true" />
        <div className="flex-1 space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 id="poll-drawer-title" className="font-display text-xl font-bold text-ink">{editing ? 'Edit poll' : 'Create a poll'}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="text-ink-light">✕</button>
          </div>
          {editing && (
            <p className="rounded-lg bg-marigold/15 p-2.5 text-xs text-ink">
              Votes already cast are kept. Renaming an option keeps its votes; an option with votes cannot be removed.
            </p>
          )}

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
              <div key={o.id ?? `new${i}`} className="flex items-center gap-2">
                <input className="input" maxLength={120} value={o.text} onChange={(e) => setOpt(i, e.target.value)} placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} />
                {editing && o.id && <span className="whitespace-nowrap text-xs text-ink-muted">{o.votes} vote{o.votes === 1 ? '' : 's'}</span>}
                {options.length > 2 && (
                  <button
                    type="button"
                    disabled={o.votes > 0}
                    title={o.votes > 0 ? 'This option has votes, so it cannot be removed' : 'Remove option'}
                    onClick={() => setOptions(options.filter((_, j) => j !== i))}
                    aria-label={`Remove option ${i + 1}`}
                    className="px-2 text-vermilion disabled:opacity-30"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {options.length < 10 && (
              <button type="button" onClick={() => setOptions([...options, { text: '', votes: 0 }])} className="text-sm text-marigold-dark underline underline-offset-2">+ Add option</button>
            )}
          </fieldset>

          {shakhaChoices.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-ink">Which Shakhas</legend>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="radio" name="scope" checked={!limited} onChange={() => setLimited(false)} /> All Shakhas
              </label>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="radio" name="scope" checked={limited} onChange={() => setLimited(true)} /> Selected Shakhas only
              </label>
              {limited && (
                <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border border-ink/10 p-2 sm:grid-cols-2">
                  {shakhaChoices.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm text-ink">
                      <input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggleShakha(s.id)} /> {s.name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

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
                {editing && <option value={KEEP_END}>Keep as it is</option>}
                {DURATIONS.map((d) => <option key={d.hours} value={d.hours}>{editing && d.hours > 0 ? `${d.label} from now` : d.label}</option>)}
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
        </div>

        <div className="sticky bottom-0 space-y-2 border-t border-ink/10 bg-paper-raised p-4">
          {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="text-sm text-ink-light underline underline-offset-2">Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : editing ? 'Save changes' : 'Create poll'}</button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
}
