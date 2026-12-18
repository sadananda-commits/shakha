import { useCallback, useEffect, useState } from 'react';
import type { Auth } from '@/lib/media';
import { type Poll, type PollsPayload, fetchPolls } from '@/lib/polls';
import PollCard, { PollSkeleton, useToast } from '@/components/PollCard';
import CreatePollModal from '@/components/CreatePollModal';

const ChartIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M5 20V10M12 20V4M19 20v-7" />
  </svg>
);
const PlusIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/** Polls are optional on My Shakha: a slim bar that stays closed until opened, with a small "create poll" icon. */
export default function MyShakhaPollsPanel({ auth }: { auth: Auth }) {
  const [data, setData] = useState<PollsPayload | null>(null);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [form, setForm] = useState<{ poll?: Poll } | null>(null);
  const { toast, toastNode } = useToast();

  const load = useCallback(() => {
    fetchPolls(auth, 'active').then(setData).catch((e) => setError(e?.message || 'Could not load polls.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(auth)]);
  useEffect(load, [load]);

  const replace = (p: Poll) => setData((d) => d && { ...d, polls: d.polls.map((x) => (x.id === p.id ? p : x)) });
  const drop = (id: string) => setData((d) => d && { ...d, polls: d.polls.filter((x) => x.id !== id) });

  const open = data?.polls.filter((p) => p.isOpen) ?? [];
  const closed = data?.polls.filter((p) => !p.isOpen) ?? [];
  const waiting = open.filter((p) => p.canVote).length; // open polls this person has not answered yet
  const canCreate = !!data && data.viewer.canCreate.length > 0;

  return (
    <section aria-label="Polls" className="rounded-card border border-ink/10 bg-paper shadow-sm">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="flex flex-1 items-center gap-2 text-left text-ink"
        >
          <span className="text-marigold-dark"><ChartIcon /></span>
          <span className="font-display font-semibold">Polls</span>
          {waiting > 0 && (
            <span className="rounded-full bg-vermilion px-2 py-0.5 text-[11px] font-bold text-paper" aria-label={`${waiting} waiting for your vote`}>{waiting}</span>
          )}
          <span className={`ml-auto text-xs text-ink-muted transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true">▾</span>
        </button>

        {canCreate && (
          <span className="group relative">
            <button
              type="button"
              aria-label="Create poll"
              onClick={() => setForm({})}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-marigold text-ink transition-transform hover:scale-110 focus-visible:scale-110 motion-reduce:transform-none"
            >
              <PlusIcon />
            </button>
            <span
              role="tooltip"
              className="pointer-events-none absolute right-0 top-full z-20 mt-1 whitespace-nowrap rounded bg-ink px-2 py-1 text-xs text-paper opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
            >
              Create poll
            </span>
          </span>
        )}
      </div>

      {expanded && (
        <div className="space-y-3 border-t border-ink/10 p-3">
          {!data && !error && (<><PollSkeleton /><PollSkeleton /></>)}
          {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
          {data && open.length === 0 && <p className="text-sm text-ink-muted">No open polls right now.</p>}
          {open.map((p) => (
            <PollCard key={p.id} poll={p} auth={auth} signedInName={data?.viewer.name} onChange={replace} onDeleted={drop} onEdit={(x) => setForm({ poll: x })} toast={toast} />
          ))}
          {closed.length > 0 && (
            <details className="rounded-lg border border-ink/10 bg-paper-raised p-3">
              <summary className="cursor-pointer text-sm text-ink-light">Your closed polls ({closed.length})</summary>
              <div className="mt-3 space-y-3">
                {closed.map((p) => (
                  <PollCard key={p.id} poll={p} auth={auth} signedInName={data?.viewer.name} onChange={replace} onDeleted={drop} onEdit={(x) => setForm({ poll: x })} toast={toast} />
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {form && data && (
        <CreatePollModal
          auth={auth}
          canCreate={data.viewer.canCreate}
          shakhaChoices={data.viewer.shakhaChoices}
          poll={form.poll}
          onClose={() => setForm(null)}
          onSaved={(p, wasEdit) => {
            setForm(null);
            setExpanded(true);
            setData((d) => d && { ...d, polls: wasEdit ? d.polls.map((x) => (x.id === p.id ? p : x)) : [p, ...d.polls] });
            toast(wasEdit ? 'Poll updated. Votes are unchanged.' : 'Poll created.');
          }}
        />
      )}
      {toastNode}
    </section>
  );
}
