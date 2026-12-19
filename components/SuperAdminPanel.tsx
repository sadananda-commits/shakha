import { useCallback, useEffect, useState } from 'react';
import { callHssApi, HssApiError } from '@/lib/hssApi';
import { ChangePasswordForm, passwordProblem } from '@/components/PasswordForms';

type SU = {
  userId: string; fullName: string; email: string; shakhaId: string | null; status: string; role: string;
  lastLogin: string | null; registeredOn: string | null; mustChangePassword: boolean; coordinatorShakhas: string[]; isSuperAdmin: boolean;
};
type Sh = { 'Shakha ID': string; 'Shakha Name': string };
type Panel = { id: string; kind: 'role' | 'password' } | null;

const ROLES = ['Participant', 'Shakha Coordinator', 'Admin'];
const STATUS_STYLE: Record<string, string> = {
  Active: 'bg-sage/15 text-sage', Pending: 'bg-marigold/20 text-marigold-dark', Disabled: 'bg-vermilion/15 text-vermilion',
  Rejected: 'bg-ink/10 text-ink-light', Inactive: 'bg-ink/10 text-ink-light',
};
const msgOf = (e: unknown) => (e instanceof HssApiError ? e.message : 'Something went wrong. Please try again.');

function UsersTab({ adminEmail, pendingOnly }: { adminEmail: string; pendingOnly: boolean }) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState(pendingOnly ? 'Pending' : '');
  const [users, setUsers] = useState<SU[] | null>(null);
  const [shakhas, setShakhas] = useState<Sh[]>([]);
  const [panel, setPanel] = useState<Panel>(null);
  const [newRole, setNewRole] = useState('Participant');
  const [picked, setPicked] = useState<string[]>([]);
  const [tempPw, setTempPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    callHssApi<{ users: SU[] }>('saListUsers', { query, role, status: pendingOnly ? 'Pending' : status })
      .then((d) => setUsers(d.users)).catch((e) => { setUsers([]); setMsg(msgOf(e)); });
  }, [query, role, status, pendingOnly]);

  useEffect(() => { load(); callHssApi<Sh[]>('getShakhas', {}).then(setShakhas).catch(() => {}); /* eslint-disable-next-line */ }, []);
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [role, status]);

  const nameOf = (id: string) => shakhas.find((s) => s['Shakha ID'] === id)?.['Shakha Name'] || id;
  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setMsg('');
    try { setMsg(await fn()); setPanel(null); setTempPw(''); load(); } catch (e) { setMsg(msgOf(e)); }
    setBusy(false);
  };

  const setStatusOf = (u: SU, to: 'Active' | 'Disabled') => {
    const q = to === 'Disabled' ? `Disable ${u.fullName}? They will not be able to sign in until you enable the account again.` : `Enable ${u.fullName}?`;
    if (window.confirm(q)) run(async () => { await callHssApi('saSetUserStatus', { userId: u.userId, status: to }); return `${u.fullName} is now ${to === 'Disabled' ? 'disabled' : 'enabled'}.`; });
  };
  const decide = (u: SU, decision: 'approve' | 'reject') => {
    if (window.confirm(`${decision === 'approve' ? 'Approve' : 'Reject'} the registration of ${u.fullName}?`))
      run(async () => { await callHssApi('saDecideRegistration', { userId: u.userId, decision }); return `${u.fullName} was ${decision === 'approve' ? 'approved and can now sign in' : 'rejected'}.`; });
  };
  const saveRole = (u: SU) => {
    if (newRole === 'Admin' && !window.confirm(`Give ${u.fullName} full Admin access?`)) return;
    run(async () => { await callHssApi('saSetUserRole', { userId: u.userId, role: newRole, shakhaIds: picked }); return `${u.fullName} is now ${newRole}.`; });
  };
  const sendLink = (u: SU) => run(async () => { const r = await callHssApi<{ email: string }>('saResetPassword', { userId: u.userId, mode: 'link' }); return `A reset link was emailed to ${r.email}.`; });
  const setPassword = (u: SU) => {
    const problem = passwordProblem(tempPw);
    if (problem) return setMsg(problem);
    run(async () => { await callHssApi('saResetPassword', { userId: u.userId, mode: 'set', newPassword: tempPw }); return `A temporary password was set for ${u.fullName}. They must choose a new one at their next sign-in. Tell them the password in person or by phone.`; });
  };

  return (
    <div className="space-y-3">
      {!pendingOnly && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="Search by name or email" className="input" aria-label="Search users" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="input sm:w-48" aria-label="Role">
            <option value="">All roles</option>
            {[...ROLES, 'Super Admin'].map((r) => <option key={r}>{r}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="input sm:w-40" aria-label="Status">
            <option value="">All statuses</option>
            {['Active', 'Pending', 'Disabled', 'Rejected', 'Inactive'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button onClick={load} className="btn-primary">Search</button>
        </div>
      )}
      {msg && <p role="status" className="rounded-card bg-paper p-3 text-sm text-ink">{msg}</p>}
      {users === null && <p className="text-sm text-ink-muted">Loading…</p>}
      {users?.length === 0 && <p className="text-sm text-ink-muted">{pendingOnly ? 'No registrations are waiting for approval.' : 'No users found.'}</p>}

      {users?.map((u) => (
        <div key={u.userId} className="rounded-card border border-ink/10 bg-paper-raised p-4 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-ink">{u.fullName} <span className="text-xs font-normal text-ink-muted">({u.userId})</span></p>
              <p className="break-all text-sm text-ink-light">{u.email}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_STYLE[u.status] ?? 'bg-ink/10 text-ink-light'}`}>{u.status}</span>
                <span className="text-ink-muted">{u.role}{u.coordinatorShakhas.length ? ': ' + u.coordinatorShakhas.map(nameOf).join(', ') : ''}</span>
                {u.mustChangePassword && <span className="text-marigold-dark">Must choose a new password</span>}
              </p>
            </div>

            {u.isSuperAdmin ? (
              <span className="text-xs text-ink-muted">Fixed account</span>
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {u.status === 'Pending' && (<>
                  <button disabled={busy} onClick={() => decide(u, 'approve')} className="font-semibold text-sage underline underline-offset-2">Approve</button>
                  <button disabled={busy} onClick={() => decide(u, 'reject')} className="text-vermilion underline underline-offset-2">Reject</button>
                </>)}
                {u.status !== 'Pending' && u.status !== 'Rejected' && (<>
                  <button onClick={() => { setPanel({ id: u.userId, kind: 'role' }); setNewRole(ROLES.includes(u.role) ? u.role : 'Participant'); setPicked(u.coordinatorShakhas); setMsg(''); }} className="text-marigold-dark underline underline-offset-2">Role</button>
                  <button onClick={() => { setPanel({ id: u.userId, kind: 'password' }); setTempPw(''); setMsg(''); }} className="text-marigold-dark underline underline-offset-2">Password</button>
                  {u.status === 'Disabled'
                    ? <button disabled={busy} onClick={() => setStatusOf(u, 'Active')} className="font-semibold text-sage underline underline-offset-2">Enable</button>
                    : <button disabled={busy} onClick={() => setStatusOf(u, 'Disabled')} className="text-vermilion underline underline-offset-2">Disable</button>}
                </>)}
              </div>
            )}
          </div>

          {panel?.id === u.userId && panel.kind === 'role' && (
            <div className="mt-3 border-t border-ink/10 pt-3">
              <select value={newRole} onChange={(e) => setNewRole(e.target.value)} className="input w-auto" aria-label="New role">{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
              {newRole === 'Shakha Coordinator' && (
                <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {shakhas.map((s) => (
                    <label key={s['Shakha ID']} className="flex items-center gap-2 text-sm text-ink">
                      <input type="checkbox" checked={picked.includes(s['Shakha ID'])} onChange={() => setPicked((p) => p.includes(s['Shakha ID']) ? p.filter((x) => x !== s['Shakha ID']) : [...p, s['Shakha ID']])} />
                      {s['Shakha Name']}
                    </label>
                  ))}
                </div>
              )}
              <div className="mt-3 flex gap-3">
                <button disabled={busy} onClick={() => saveRole(u)} className="btn-primary">{busy ? 'Saving…' : 'Save role'}</button>
                <button onClick={() => setPanel(null)} className="text-sm text-ink-light underline underline-offset-2">Cancel</button>
              </div>
            </div>
          )}

          {panel?.id === u.userId && panel.kind === 'password' && (
            <div className="mt-3 space-y-3 border-t border-ink/10 pt-3 text-sm">
              <div>
                <button disabled={busy} onClick={() => sendLink(u)} className="btn-secondary">Email a reset link to {u.email}</button>
                <p className="mt-1 text-xs text-ink-muted">The user gets a one-hour link to choose their own password.</p>
              </div>
              <div>
                <label className="flex flex-col gap-1.5 sm:max-w-xs">
                  <span className="font-medium text-ink">Or set a temporary password</span>
                  <input value={tempPw} onChange={(e) => setTempPw(e.target.value)} autoComplete="off" className="input" placeholder="At least 8 characters, a letter and a number" />
                </label>
                <button disabled={busy || !tempPw} onClick={() => setPassword(u)} className="btn-primary mt-2">Set temporary password</button>
                <p className="mt-1 text-xs text-ink-muted">The user must replace it at their next sign-in.</p>
              </div>
              <button onClick={() => setPanel(null)} className="text-ink-light underline underline-offset-2">Close</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Super Admin tools: approvals, roles, passwords and disabling accounts. Every action is checked on the server with a signed token. */
export default function SuperAdminPanel({ adminEmail }: { adminEmail: string }) {
  const [tab, setTab] = useState<'users' | 'pending' | 'password'>('users');
  const [pending, setPending] = useState(0);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    callHssApi<{ pendingCount: number }>('saListUsers', { status: 'Pending' }).then((d) => setPending(d.pendingCount)).catch(() => {});
  }, [tab]);

  const tabs = [
    { key: 'users', label: 'All users' },
    { key: 'pending', label: pending ? `Pending approvals (${pending})` : 'Pending approvals' },
    { key: 'password', label: 'My password' },
  ] as const;

  return (
    <div className="space-y-4 rounded-card border border-ink/10 bg-paper-raised p-4 sm:p-5">
      <h2 className="font-display text-xl font-semibold text-ink">Super Admin</h2>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setSaved(false); }}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${tab === t.key ? 'bg-ink text-paper' : 'bg-ink/5 text-ink-light hover:bg-ink/10'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'users' && <UsersTab adminEmail={adminEmail} pendingOnly={false} />}
      {tab === 'pending' && <UsersTab adminEmail={adminEmail} pendingOnly />}
      {tab === 'password' && (
        <div className="max-w-sm">
          {saved ? <p role="status" className="rounded-card bg-sage/10 p-3 text-sm text-ink">Your password was changed.</p>
            : <ChangePasswordForm email={adminEmail} onDone={() => setSaved(true)} />}
        </div>
      )}
    </div>
  );
}
