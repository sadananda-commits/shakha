import { useState } from 'react';
import { callHssApi } from '@/lib/hssApi';

/** Cancel / restore one session. Place it in the details panel of the selected date in the coordinator calendar. */
export default function SessionCancelPanel({ scheduleId, date, status, cancelReason, userId, onChanged }:
  { scheduleId: string; date: string; status: string; cancelReason?: string | null; userId: string; onChanged: () => void }) {
  const cancelled = status === 'Cancelled';
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const isPast = date < new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Copenhagen' });

  async function run(cancel: boolean) {
    setBusy(true); setErr('');
    try {
      await callHssApi('setSessionCancelled', { userId, scheduleId, cancelled: cancel, reason });
      setOpen(false); setReason(''); onChanged();
    } catch (e: any) { setErr(e.message ?? 'Could not save'); } finally { setBusy(false); }
  }

  if (isPast) return null;
  if (cancelled) {
    return (
      <div className="rounded-card border border-vermilion/40 bg-vermilion/10 p-4 text-sm">
        <p className="font-medium text-vermilion">This date is cancelled</p>
        {cancelReason && <p className="mt-1">Reason: {cancelReason}</p>}
        <button className="btn-primary mt-2" disabled={busy} onClick={() => run(false)}>Restore this date</button>
        {err && <p className="mt-1 text-xs text-vermilion">{err}</p>}
      </div>
    );
  }
  return (
    <div className="text-sm bg-paper-raised rounded-card border border-ink/10 p-4">
      {!open ? (
        <button className="text-vermilion underline underline-offset-2" onClick={() => setOpen(true)}>Cancel this date</button>
      ) : (
        <div className="space-y-2">
          <label className="block font-medium text-ink">Reason for cancelling (families will see this)</label>
          <textarea className="input" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. School not available" />
          <div className="flex gap-2">
            <button className="btn-primary" disabled={busy || !reason.trim()} onClick={() => run(true)}>Confirm cancellation</button>
            <button className="text-ink-light underline underline-offset-2" onClick={() => { setOpen(false); setReason(''); }}>Keep this date</button>
          </div>
          {err && <p className="text-xs text-vermilion">{err}</p>}
        </div>
      )}
    </div>
  );
}
