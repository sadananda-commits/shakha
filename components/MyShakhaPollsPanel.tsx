import { useCallback, useEffect, useState } from 'react';
import type { Auth } from '@/lib/media';
import { type Poll, type PollsPayload, fetchPolls } from '@/lib/polls';
import PollCard, { PollSkeleton, useToast } from '@/components/PollCard';
import CreatePollModal from '@/components/CreatePollModal';

export default function MyShakhaPollsPanel({ auth }: { auth: Auth }) {
  const [data, setData] = useState<PollsPayload | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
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

  return (
    <section aria-label="Polls" className="overflow-hidden rounded-card border border-ink/10 bg-paper shadow-sm">
      <div className="bg-ink px-4 py-3 text-paper">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">Polls</h2>
          {data && data.viewer.canCreate.length > 0 && (
            <button type="button" onClick={() => setCreating(true)} className="rounded-full bg-marigold px-3 py-1 text-sm font-semibold text-ink transition-transform hover:scale-105 motion-reduce:transform-none">
              + Create Poll
            </button>
          )}
        </div>
        <p className="text-xs opacity-70">Have your say on what matters to the community.</p>
      </div>
      <div className="h-1 bg-gradient-to-r from-marigold via-vermilion to-sage" aria-hidden="true" />

      <div className="space-y-3 p-3">
        {!data && !error && (<><PollSkeleton /><PollSkeleton /></>)}
        {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
        {data && open.length === 0 && <p className="px-1 py-3 text-sm text-ink-muted">No open polls right now.</p>}
        {open.map((p) => (
          <PollCard key={p.id} poll={p} auth={auth} signedInName={data?.viewer.name} onChange={replace} onDeleted={drop} toast={toast} />
        ))}
        {closed.length > 0 && (
          <details className="rounded-lg border border-ink/10 bg-paper-raised p-3">
            <summary className="cursor-pointer text-sm text-ink-light">Your closed polls ({closed.length})</summary>
            <div className="mt-3 space-y-3">
              {closed.map((p) => (
                <PollCard key={p.id} poll={p} auth={auth} signedInName={data?.viewer.name} onChange={replace} onDeleted={drop} toast={toast} />
              ))}
            </div>
          </details>
        )}
      </div>

      {creating && data && (
        <CreatePollModal
          auth={auth}
          canCreate={data.viewer.canCreate}
          onClose={() => setCreating(false)}
          onCreated={(p) => {
            setCreating(false);
            setData((d) => d && { ...d, polls: [p, ...d.polls] });
            toast('Poll created.');
          }}
        />
      )}
      {toastNode}
    </section>
  );
}
