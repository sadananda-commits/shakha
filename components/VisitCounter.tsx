import { useEffect, useState } from 'react';
import { callHssApi } from '../lib/hssApi';

// One request per full page load; moving between pages does not count again.
let hit: Promise<{ visits: number }> | null = null;

export default function VisitCounter() {
  const [visits, setVisits] = useState<number | null>(null);
  const [rolled, setRolled] = useState(false);

  useEffect(() => {
    hit = hit || callHssApi<{ visits: number }>('hitVisitCounter', {});
    hit.then((r) => {
      setVisits(r.visits);
      setTimeout(() => setRolled(true), 50);
    }).catch(() => {});
  }, []);

  if (visits === null) return null;

  return (
    <div
      role="img"
      aria-label={`${visits} website visits`}
      title="Website visits"
      className="fixed right-3 z-40 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#16213E]/85 px-2.5 py-1 text-[13px] font-semibold text-white shadow-lg backdrop-blur"
      style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#F28C28" strokeWidth="2" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <span className="flex h-5 overflow-hidden leading-5 tabular-nums" aria-hidden="true">
        {String(visits).split('').map((d, i) => (
          <span
            key={i}
            className="flex flex-col transition-transform duration-1000 ease-out motion-reduce:transition-none"
            style={{ transform: `translateY(-${rolled ? Number(d) * 1.25 : 0}rem)` }}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <span key={n} className="h-5">{n}</span>
            ))}
          </span>
        ))}
      </span>
    </div>
  );
}
