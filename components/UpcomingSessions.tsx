import Link from 'next/link';
import type { UpcomingSession } from '@/lib/types';

const fmtDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** The next 10 sessions of a Shakha, each linking to that Shakha's schedule (Manage Schedule page). */
export default function UpcomingSessions({ shakhaId, sessions }: { shakhaId: string; sessions: UpcomingSession[] }) {
  if (!sessions.length) return <p className="text-xs">No upcoming sessions.</p>;
  return (
    <ol className="space-y-1 text-sm">
      {sessions.map((s) => {
        const cancelled = s.status === 'Cancelled';
        return (
          <li key={s.scheduleId}>
            <Link
              href={{ pathname: '/coordinator/schedule', query: { shakha: shakhaId, date: s.date } }}
              className={`underline-offset-2 hover:underline ${cancelled ? 'text-vermilion line-through' : 'text-ink-light'}`}
            >
              {fmtDate(s.date)} · {s.startTime}–{s.endTime}
            </Link>
            {cancelled && (
              <span className="ml-2 text-xs text-vermilion">Cancelled{s.cancelReason ? `: ${s.cancelReason}` : ''}</span>
            )}
            {!cancelled && !s.published && <span className="ml-2 text-xs opacity-60">draft</span>}
          </li>
        );
      })}
    </ol>
  );
}
