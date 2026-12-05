import { useState } from 'react';
import { callHssApi } from '@/lib/hssApi';
import type { ShakhaCard, ShakhaLeaderInput } from '@/lib/types';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const blank = {
  shakhaId: '', name: '', area: '', city: '', address: '', venue: '', locationType: '', hallRoomDetails: '', mapLink: '',
  dayOfWeek: 'Sunday', startTime: '10:00', endTime: '11:30', coordinatorName: '', coordinatorContact: '',
  activeStatus: 'Active', frequencyWeeks: 1, anchorDate: '',
};

/** Add (card = null) or edit a Shakha: all details, frequency and Pramukhs. */
export default function ShakhaEditor({ adminEmail, card, onClose, onSaved }:
  { adminEmail: string; card: ShakhaCard | null; onClose: () => void; onSaved: (c: ShakhaCard) => void }) {
  const [f, setF] = useState<any>(
    card ? Object.fromEntries(Object.keys(blank).map((k) => [k, (card as any)[k] ?? (blank as any)[k]])) : blank
  );
  const [leaders, setLeaders] = useState<ShakhaLeaderInput[]>(card?.leaders ?? []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const setLeader = (i: number, k: keyof ShakhaLeaderInput, v: string) =>
    setLeaders(leaders.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const move = (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= leaders.length) return;
    const c = [...leaders]; [c[i], c[j]] = [c[j], c[i]]; setLeaders(c);
  };

  async function save() {
    setBusy(true); setErr('');
    try {
      const saved = await callHssApi<ShakhaCard>('adminSaveShakha', {
        adminEmail, leaders,
        shakha: { ...f, frequencyWeeks: Number(f.frequencyWeeks), anchorDate: Number(f.frequencyWeeks) > 1 ? f.anchorDate : '' },
      });
      onSaved(saved); onClose();
    } catch (e: any) { setErr(e.message ?? 'Could not save'); } finally { setBusy(false); }
  }

  const Field = ({ label, k, type = 'text', placeholder }: { label: string; k: string; type?: string; placeholder?: string }) => (
    <label className="block text-sm"><span className="font-medium">{label}</span>
      <input className="input mt-1" type={type} value={f[k] ?? ''} placeholder={placeholder} onChange={set(k)} /></label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="w-full max-w-3xl rounded-card bg-paper-raised p-5 sm:p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{card ? `Edit ${card.name}` : 'Add Shakha'}</h2>
          <button onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Shakha name *" k="name" />
          <Field label="Area" k="area" />
          <Field label="City" k="city" />
          <Field label="Address" k="address" />
          <Field label="Venue" k="venue" />
          <Field label="Location type" k="locationType" placeholder="Indoor, outdoor…" />
          <Field label="Hall / room details" k="hallRoomDetails" />
          <Field label="Map link" k="mapLink" placeholder="https://maps…" />
          <label className="block text-sm"><span className="font-medium">Weekday *</span>
            <select className="input mt-1" value={f.dayOfWeek} onChange={set('dayOfWeek')}>{DAYS.map((d) => <option key={d}>{d}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start *" k="startTime" type="time" />
            <Field label="End *" k="endTime" type="time" />
          </div>
          <label className="block text-sm"><span className="font-medium">Frequency</span>
            <select className="input mt-1" value={f.frequencyWeeks} onChange={set('frequencyWeeks')}>
              <option value={1}>Weekly</option><option value={2}>Biweekly</option>
              <option value={3}>Every 3 weeks</option><option value={4}>Every 4 weeks</option></select></label>
          {Number(f.frequencyWeeks) > 1 && <Field label={`First session date (a ${f.dayOfWeek})`} k="anchorDate" type="date" />}
          <Field label="Coordinator name (shown publicly)" k="coordinatorName" />
          <Field label="Coordinator contact" k="coordinatorContact" />
          <label className="block text-sm"><span className="font-medium">Status</span>
            <select className="input mt-1" value={f.activeStatus} onChange={set('activeStatus')}>
              <option>Active</option><option>Inactive</option></select></label>
        </div>

        {card && card.coordinators.length > 0 && (
          <p className="mt-3 text-xs">Coordinator accounts: {card.coordinators.map((c) => c.name || c.email).join(', ')}.
            Change who may coordinate under Admins &amp; Coordinators.</p>
        )}

        <h3 className="mb-2 mt-5 font-semibold">Pramukhs</h3>
        <div className="space-y-2">
          {leaders.map((l, i) => (
            <div key={l.leaderId ?? `new${i}`} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
              <input className="input" placeholder="Role" value={l.role} onChange={(e) => setLeader(i, 'role', e.target.value)} />
              <input className="input" placeholder="Name" value={l.name} onChange={(e) => setLeader(i, 'name', e.target.value)} />
              <input className="input" placeholder="Contact" value={l.contact} onChange={(e) => setLeader(i, 'contact', e.target.value)} />
              <div className="flex items-center gap-1 text-sm">
                <button onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                <button onClick={() => move(i, 1)} aria-label="Move down">↓</button>
                <button className="text-vermilion" onClick={() => setLeaders(leaders.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
              </div>
            </div>
          ))}
          <button className="text-sm underline" onClick={() => setLeaders([...leaders, { role: 'Pramukh', name: '', contact: '' }])}>+ Add Pramukh</button>
        </div>

        {err && <p className="mt-3 text-sm text-vermilion">{err}</p>}
        <div className="mt-5 flex justify-end gap-3">
          <button className="underline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save Shakha'}</button>
        </div>
      </div>
    </div>
  );
}
