import { useEffect, useState } from 'react';
import Link from 'next/link';
import { callHssApi, HssApiError } from '@/lib/hssApi';
import type { Auth } from '@/lib/media';
import {
  type Poll, AUDIENCE_LABEL, NAMES_LABEL, RESULTS_LABEL, getGuestKey, relativeTime, exactTime, closesIn,
} from '@/lib/polls';

/** Small toast that announces itself to screen readers and disappears after a few seconds. */
export function useToast() {
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  const node = msg ? (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-card px-4 py-2.5 text-sm font-medium shadow-lg ${
        msg.bad ? 'bg-vermilion text-paper' : 'bg-ink text-paper'
      }`}
    >
      {msg.text}
    </div>
  ) : null;
  return { toast: (text: string, bad = false) => setMsg({ text, bad }), toastNode: node };
}

function Bar({ percent, mine }: { percent: number; mine: boolean }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(percent));
    return () => cancelAnimationFrame(id);
  }, [percent]);
  return (
    <div className="h-2 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${
          mine ? 'bg-gradient-to-r from-marigold to-vermilion' : 'bg-ink/40'
        }`}
        style={{ width: `${w}%` }}
      />
    </div>
  );
}

export function PollSkeleton() {
  return (
    <div className="animate-pulse space-y-3 rounded-card border border-ink/10 bg-paper-raised p-4" aria-hidden="true">
      <div className="h-4 w-3/4 rounded bg-ink/10" />
      <div className="h-3 w-1/3 rounded bg-ink/10" />
      <div className="h-9 rounded bg-ink/10" />
      <div className="h-9 rounded bg-ink/10" />
    </div>
  );
}

export default function PollCard({
  poll,
  auth,
  signedInName,
  onChange,
  onDeleted,
  onEdit,
  toast,
}: {
  poll: Poll;
  auth: Auth | null;
  signedInName?: string;
  onChange: (p: Poll) => void;
  onDeleted: (id: string) => void;
  onEdit?: (p: Poll) => void;
  toast: (text: string, bad?: boolean) => void;
}) {
  const [choice, setChoice] = useState('');
  const [guestName, setGuestName] = useState('');
  const [busy, setBusy] = useState(false);
  const [showVoters, setShowVoters] = useState(false);
  const [changing, setChanging] = useState(false); // a signed-in voter is picking a different option

  const guest = !auth;
  const votable = poll.canVote || (changing && poll.canChangeVote);
  const showResults = poll.canSeeResults;

  async function vote() {
    if (!choice) return toast('Choose an option first.', true);
    setBusy(true);
    try {
      const updated = await callHssApi<Poll>('votePoll', {
        ...(auth ?? {}), pollId: poll.id, optionId: choice, voterName: guestName, guestKey: getGuestKey(),
      });
      onChange(updated);
      setChanging(false);
      toast(changing ? 'Your vote was changed.' : 'Thanks, your vote is in.');
    } catch (e) {
      toast(e instanceof HssApiError ? e.message : 'Could not save your vote.', true);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive() {
    setBusy(true);
    try {
      const updated = await callHssApi<Poll>('setPollActive', { ...(auth ?? {}), pollId: poll.id, active: !poll.isOpen });
      onChange(updated);
      toast(updated.isOpen ? 'Poll reopened.' : 'Poll closed.');
    } catch (e) {
      toast(e instanceof HssApiError ? e.message : 'Could not update the poll.', true);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this poll and all its votes? This cannot be undone.')) return;
    setBusy(true);
    try {
      await callHssApi('deletePoll', { ...(auth ?? {}), pollId: poll.id });
      onDeleted(poll.id);
      toast('Poll deleted.');
    } catch (e) {
      toast(e instanceof HssApiError ? e.message : 'Could not delete the poll.', true);
      setBusy(false);
    }
  }

  const optionText = (id: string) => poll.options.find((o) => o.id === id)?.text ?? '';

  return (
    <article className="overflow-hidden rounded-card border border-ink/10 bg-paper-raised shadow-sm transition-shadow hover:shadow-md">
      <div className="h-1 bg-gradient-to-r from-marigold via-vermilion to-sage" aria-hidden="true" />
      <div className="space-y-3 p-4">
        <header>
          <h3 className="font-display text-lg font-bold leading-snug text-ink">{poll.title}</h3>
          {poll.description && <p className="mt-1 text-sm text-ink-light">{poll.description}</p>}
          <p className="mt-2 text-xs text-ink-muted">
            By {poll.createdByName || 'a member'} ·{' '}
            <time dateTime={poll.createdAt} title={exactTime(poll.createdAt)}>
              {relativeTime(poll.createdAt)}
            </time>
            {poll.expiresAt && poll.isOpen && <> · {closesIn(poll.expiresAt)}</>}
            {!poll.isOpen && <> · <strong className="text-vermilion">{poll.status === 'expired' ? 'Ended' : 'Closed'}</strong></>}
          </p>
          {poll.isHost && (
            <p className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-ink-light">For: {AUDIENCE_LABEL[poll.audience]}</span>
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-ink-light">Shakhas: {poll.shakhaNames.length ? poll.shakhaNames.join(', ') : 'All'}</span>
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-ink-light">Results: {RESULTS_LABEL[poll.resultsVisibility]}</span>
              <span className="rounded-full bg-ink/5 px-2 py-0.5 text-ink-light">Names: {NAMES_LABEL[poll.namesVisibility]}</span>
            </p>
          )}
        </header>

        <div role={votable ? 'radiogroup' : undefined} aria-label={poll.title} className="space-y-2">
          {poll.options.map((o) => {
            const mine = poll.myOptionId === o.id;
            const picked = choice === o.id;
            const body = (
              <>
                <span className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 text-ink">
                    {votable && (
                      <span
                        className={`inline-block h-4 w-4 flex-shrink-0 rounded-full border-2 ${
                          picked ? 'border-marigold-dark bg-marigold' : 'border-ink/40'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    {o.text}
                    {mine && <span className="rounded-full bg-marigold/30 px-2 py-0.5 text-[11px] font-semibold text-ink">Your vote</span>}
                  </span>
                  {showResults && o.votes !== null && (
                    <span className="whitespace-nowrap font-mono text-xs text-ink-light">
                      {o.votes} · {o.percent}%
                    </span>
                  )}
                </span>
                {showResults && o.percent !== null && (
                  <span className="mt-1.5 block">
                    <Bar percent={o.percent} mine={mine || picked || (poll.myOptionId === null && o.percent === Math.max(...poll.options.map((x) => x.percent ?? 0)))} />
                  </span>
                )}
              </>
            );
            return votable ? (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={picked}
                onClick={() => setChoice(o.id)}
                className={`block w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  picked ? 'border-marigold-dark bg-marigold/10' : 'border-ink/15 hover:border-ink/40 hover:bg-paper'
                }`}
              >
                {body}
              </button>
            ) : (
              <div key={o.id} className={`rounded-lg border px-3 py-2.5 ${mine ? 'border-marigold-dark bg-marigold/10' : 'border-ink/10'}`}>
                {body}
              </div>
            );
          })}
        </div>

        {!showResults && poll.hasVoted && !changing && <p className="text-xs text-ink-muted">Your vote is recorded.</p>}
        {showResults && poll.totalVotes !== null && (
          <p className="text-xs text-ink-muted">{poll.totalVotes} vote{poll.totalVotes === 1 ? '' : 's'}</p>
        )}

        {votable && (
          <div className="space-y-2">
            {guest && (
              <input
                className="input"
                placeholder="Your name"
                aria-label="Your name"
                maxLength={60}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
            )}
            {!guest && signedInName && <p className="text-xs text-ink-muted">Voting as {signedInName}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary" disabled={busy || !choice || (changing && choice === poll.myOptionId)} onClick={vote}>
                {busy ? 'Saving…' : changing ? 'Save my new vote' : guest ? 'Vote with this name' : 'Vote'}
              </button>
              {changing && (
                <button type="button" onClick={() => { setChanging(false); setChoice(''); }} className="text-sm text-ink-light underline underline-offset-2">
                  Cancel
                </button>
              )}
              {guest && (
                <Link href="/my-shakha" className="text-sm text-marigold-dark underline underline-offset-2">
                  Sign in to vote
                </Link>
              )}
            </div>
          </div>
        )}
        {!votable && poll.canChangeVote && (
          <button type="button" onClick={() => { setChanging(true); setChoice(poll.myOptionId ?? ''); }} className="text-sm text-marigold-dark underline underline-offset-2">
            Change my vote
          </button>
        )}
        {!votable && poll.isOpen && !poll.hasVoted && guest && (
          <p className="text-xs text-ink-muted">
            This poll needs an account. <Link href="/my-shakha" className="underline">Sign in</Link> to vote.
          </p>
        )}

        {poll.canSeeNames && poll.voters && (
          <div>
            <button type="button" onClick={() => setShowVoters(!showVoters)} aria-expanded={showVoters} className="text-sm text-marigold-dark underline underline-offset-2">
              {showVoters ? 'Hide voters' : `Who voted (${poll.voters.length})`}
            </button>
            {showVoters && (
              <ul className="mt-2 divide-y divide-ink/10 rounded-lg border border-ink/10 text-sm">
                {poll.voters.length === 0 && <li className="px-3 py-2 text-ink-muted">No votes yet.</li>}
                {poll.voters.map((v, i) => (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-1.5">
                    <span className="text-ink">{v.name}{!v.signedIn && <span className="text-ink-muted"> (guest)</span>}</span>
                    <span className="text-ink-light">{optionText(v.optionId)}</span>
                    <time className="w-full text-xs text-ink-muted" dateTime={v.votedAt}>{exactTime(v.votedAt)}</time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {poll.canManage && auth && (
          <div className="flex gap-4 border-t border-ink/10 pt-3 text-sm">
            {poll.isHost && onEdit && (
              <button type="button" disabled={busy} onClick={() => onEdit(poll)} className="text-ink-light underline underline-offset-2">
                Edit
              </button>
            )}
            <button type="button" disabled={busy} onClick={toggleActive} className="text-ink-light underline underline-offset-2">
              {poll.isOpen ? 'Close poll' : 'Reopen poll'}
            </button>
            <button type="button" disabled={busy} onClick={remove} className="text-vermilion underline underline-offset-2">
              Delete
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
