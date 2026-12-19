import { useEffect, useState } from 'react';
import { callHssApi } from '@/lib/hssApi';

type U = { 'User ID': string; 'Full Name': string; Email: string; 'Account Status': string; Role: string; 'Coordinator Shakhas': string[] };
type Sh = { 'Shakha ID': string; 'Shakha Name': string };
const ROLES = ['Participant', 'Shakha Coordinator', 'Admin'];

export default function AdminRoleManager({ adminEmail }: { adminEmail: string }) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<U[]>([]);
  const [shakhas, setShakhas] = useState<Sh[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [role, setRole] = useState('Participant');
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (e: any) => setMsg(e?.message || String(e));
  const load = (q: string) => callHssApi<U[]>('searchUsers', { adminEmail, query: q }).then(setUsers).catch(fail);

  useEffect(() => {
    load('');
    callHssApi<Sh[]>('getShakhas', {}).then(setShakhas).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startEdit = (u: U) => { setEditId(u['User ID']); setRole(u.Role); setPicked(u['Coordinator Shakhas'] || []); setMsg(''); };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const nameOf = (id: string) => shakhas.find((s) => s['Shakha ID'] === id)?.['Shakha Name'] || id;

  const save = async (u: U) => {
    if (role === 'Admin' && !window.confirm(`Give ${u['Full Name']} full Admin access?`)) return;
    setBusy(true); setMsg('');
    try {
      await callHssApi('setUserRole', { adminEmail, userId: u['User ID'], role, shakhaIds: picked });
      setMsg(`Saved: ${u['Full Name']} is now ${role}.`);
      setEditId(null);
      await load(query);
    } catch (e) { fail(e); }
    setBusy(false);
  };

  return (
    <div className="bg-paper-raised rounded-card border border-ink/10 p-4">
      <h2 className="text-xl font-display font-semibold text-ink mb-3">Manage Admins &amp; Coordinators</h2>
      <div className="flex gap-2 mb-3">
        <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(query)}
          placeholder="Search by name or email" className="input" />
        <button onClick={() => load(query)} className="btn-primary">Search</button>
      </div>
      {msg && <p className="text-sm mb-3 text-ink">{msg}</p>}
      <div className="flex flex-col gap-2">
        {users.map((u) => (
          <div key={u['User ID']} className="border border-ink/10 rounded p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-ink">{u['Full Name']} <span className="text-xs text-ink-muted">({u['User ID']})</span></p>
                <p className="text-sm text-ink-light">{u.Email} · {u['Account Status']}</p>
                <p className="text-xs text-ink-muted">
                  {u.Role}{u['Coordinator Shakhas']?.length ? ': ' + u['Coordinator Shakhas'].map(nameOf).join(', ') : ''}
                </p>
              </div>
              {editId !== u['User ID'] && u.Role !== 'Super Admin' && (
                <button onClick={() => startEdit(u)} className="text-sm text-marigold-dark hover:underline">Change role</button>
              )}
            </div>
            {editId === u['User ID'] && (
              <div className="mt-3 border-t border-ink/10 pt-3">
                <select value={role} onChange={(e) => setRole(e.target.value)} className="input w-auto">
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                {role === 'Shakha Coordinator' && (
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {shakhas.map((s) => (
                      <label key={s['Shakha ID']} className="text-sm text-ink flex items-center gap-2">
                        <input type="checkbox" checked={picked.includes(s['Shakha ID'])} onChange={() => toggle(s['Shakha ID'])} />
                        {s['Shakha Name']}
                      </label>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex gap-3">
                  <button disabled={busy} onClick={() => save(u)} className="btn-primary">{busy ? 'Saving…' : 'Save'}</button>
                  <button onClick={() => setEditId(null)} className="text-sm text-ink-muted hover:underline">Cancel</button>
                </div>
              </div>
            )}
          </div>
        ))}
        {users.length === 0 && <p className="text-sm text-ink-muted">No users found.</p>}
      </div>
    </div>
  );
}