import { useEffect, useState } from 'react';
import { getAuth, type Auth } from '@/lib/media';
import { type Poll, type PollsPayload, fetchPolls } from '@/lib/polls';
import PollCard, { PollSkeleton, useToast } from '@/components/PollCard';

/** Open public polls on the landing page. Voting works with a name only; signing in is optional. */
export default function PublicPollSection() {
  const [auth, setAuth] = useState<Auth | null>(null);
  const [data, setData] = useState<PollsPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const { toast, toastNode } = useToast();

  useEffect(() => {
    const a = getAuth();
    setAuth(a);
    fetchPolls(a, 'public').then(setData).catch(() => setFailed(true));
  }, []);

  const replace = (p: Poll) => setData((d) => d && { ...d, polls: d.polls.map((x) => (x.id === p.id ? p : x)) });
  const drop = (id: string) => setData((d) => d && { ...d, polls: d.polls.filter((x) => x.id !== id) });

  if (failed || (data && data.polls.length === 0)) return null;

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6" aria-labelledby="public-polls-title">
      <p className="mb-1 font-mono text-xs uppercase tracking-widest text-marigold-dark">Community polls</p>
      <h2 id="public-polls-title" className="mb-1 font-display text-2xl font-semibold text-ink">Have your say</h2>
      <p className="mb-6 text-sm text-ink-light">Anyone can vote. Type your name, or sign in to vote as yourself.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {!data && (<><PollSkeleton /><PollSkeleton /></>)}
        {data?.polls.map((p) => (
          <PollCard key={p.id} poll={p} auth={auth && data.viewer.role !== 'guest' ? auth : null} signedInName={data.viewer.name} onChange={replace} onDeleted={drop} toast={toast} />
        ))}
      </div>
      {toastNode}
    </section>
  );
}
