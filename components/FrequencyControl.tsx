import { useState } from 'react';
import { callHssApi } from '@/lib/hssApi';
import type { ShakhaCard } from '@/lib/types';

const OPTIONS = [
  { v: 1, label: 'Weekly' }, { v: 2, label: 'Biweekly (every 2 weeks)' },
  { v: 3, label: 'Every 3 weeks' }, { v: 4, label: 'Every 4 weeks' },
];

/** Inline frequency selector for an Admin Shakha card. Changing it rebuilds the next 10 placeholders. */
export default function FrequencyControl({ card, adminEmail, onChanged }:
  { card: ShakhaCard; adminEmail: string; onChanged: (c: ShakhaCard) => void }) {
  const [weeks, setWeeks] = useState(card.frequencyWeeks);
  const [anchor, setAnchor] = useState(card.anchorDate || card.upcoming.find((s) => s.status !== 'Cancelled')?.date || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const dirty = weeks !== card.frequencyWeeks || (weeks > 1 && anchor !== card.anchorDate);

  async function save() {
    setBusy(true); setErr('');
    try {
      onChanged(await callHssApi<ShakhaCard>('adminSetFrequency',
        { adminEmail, shakhaId: card.shakhaId, frequencyWeeks: weeks, anchorDate: weeks > 1 ? anchor : '' }));
    } catch (e: any) { setErr(e.message ?? 'Could not save'); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label className="font-medium">Frequency</label>
        <select className="input w-auto" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
          {OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
        </select>
        {weeks > 1 && (
          <>
            <label>starting</label>
            <input type="date" className="input w-auto" value={anchor} onChange={(e) => setAnchor(e.target.value)} />
          </>
        )}
        {dirty && <button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Update'}</button>}
      </div>
      {weeks > 1 && <p className="text-xs">The start date must be a {card.dayOfWeek}. It decides which weeks have a session.</p>}
      {err && <p className="text-xs text-vermilion">{err}</p>}
    </div>
  );
}
