import { useEffect, useMemo, useState } from 'react';
import { callHssApi } from '@/lib/hssApi';
import { exportTable, ExportFormat } from '@/lib/exportTable';

export type DirectoryPerson = {
  participantId: string; name: string; kind: string; relationship: string; gender: string;
  age: number | null; dob: string; categoryKey: string; category: string;
  shakhaId: string; shakhaName: string; area: string; status: string; registered: string;
  phone: string; email: string; address: string; emergencyContact: string; gdprConsent: string; consentDate: string;
  primaryUserId: string; primaryName: string; primaryEmail: string; primaryPhone: string;
};
type Directory = {
  participants: DirectoryPerson[];
  categories: { key: string; label: string }[];
  shakhas: { id: string; name: string; area: string }[];
};

const isActive = (s: string) => s.toLowerCase() === 'active';
const PAGE_SIZE = 100;

/**
 * Participant list with filters, Excel/PDF download and a detail panel.
 *  - Admin:       <ParticipantDirectory auth={{ adminEmail }} />            (all Shakhas, Shakha filter shown)
 *  - Coordinator: <ParticipantDirectory auth={{ userId }} shakhaId="S001" /> (that Shakha only)
 */
export default function ParticipantDirectory({ auth, shakhaId, shakhaLabel }:
  { auth: { adminEmail?: string; userId?: string }; shakhaId?: string; shakhaLabel?: string }) {
  const [data, setData] = useState<Directory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [shakhaFilter, setShakhaFilter] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive' | 'All'>('Active');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [withContacts, setWithContacts] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<DirectoryPerson | null>(null);
  const [exporting, setExporting] = useState('');

  const adminMode = !!auth.adminEmail;

  useEffect(() => {
    if (!adminMode && !shakhaId) return;
    setLoading(true);
    setError('');
    setSelected(null);
    callHssApi<Directory>('getParticipantDirectory', { ...auth, shakhaId: shakhaId || '' })
      .then(setData)
      .catch((e) => { setData(null); setError(e instanceof Error ? e.message : 'Could not load participants.'); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.adminEmail, auth.userId, shakhaId]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const lo = minAge === '' ? null : Number(minAge);
    const hi = maxAge === '' ? null : Number(maxAge);
    return data.participants.filter((p) => {
      if (adminMode && shakhaFilter && p.shakhaId !== shakhaFilter) return false;
      if (category && p.categoryKey !== category) return false;
      if (status === 'Active' && !isActive(p.status)) return false;
      if (status === 'Inactive' && isActive(p.status)) return false;
      if (lo !== null && (p.age === null || p.age < lo)) return false;
      if (hi !== null && (p.age === null || p.age > hi)) return false;
      if (needle && ![p.name, p.participantId, p.primaryName, p.email, p.primaryEmail].some((v) => (v || '').toLowerCase().includes(needle))) return false;
      return true;
    });
  }, [data, q, shakhaFilter, category, status, minAge, maxAge, adminMode]);

  useEffect(() => setLimit(PAGE_SIZE), [q, shakhaFilter, category, status, minAge, maxAge]);

  const family = useMemo(
    () => (selected && selected.primaryUserId && data
      ? data.participants.filter((p) => p.primaryUserId === selected.primaryUserId && p.participantId !== selected.participantId)
      : []),
    [selected, data]
  );

  const scopeName = adminMode
    ? (shakhaFilter ? data?.shakhas.find((s) => s.id === shakhaFilter)?.name : '') || 'All Shakhas'
    : shakhaLabel || shakhaId || 'Shakha';

  async function download(format: ExportFormat) {
    setExporting(format);
    try {
      const columns = ['Name', 'Category', 'Age', 'Gender', 'Relationship', 'Type', 'Shakha', 'Status', 'Registered',
        ...(withContacts ? ['Phone', 'Email', 'Address', 'Emergency contact', 'Primary account holder'] : [])];
      const rows = filtered.map((p) => [p.name, p.category, p.age ?? '', p.gender, p.relationship, p.kind, p.shakhaName, p.status, p.registered,
        ...(withContacts ? [p.phone, p.email, p.address, p.emergencyContact, p.primaryName] : [])]);
      const filters = [
        `Status: ${status}`,
        category ? `Category: ${data?.categories.find((c) => c.key === category)?.label || category}` : '',
        minAge || maxAge ? `Age: ${minAge || '0'} to ${maxAge || 'any'}` : '',
        q ? `Search: "${q}"` : '',
      ].filter(Boolean).join('  ·  ');
      await exportTable(format, {
        title: `HSS Denmark: Participants, ${scopeName} (${filtered.length})`,
        subtitle: filters,
        filename: `HSS-participants-${scopeName}`,
        columns, rows,
      });
    } finally {
      setExporting('');
    }
  }

  if (loading) return <p className="text-ink-muted text-sm">Loading participants…</p>;
  if (error) return <p className="text-vermilion text-sm">{error}</p>;
  if (!data) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
        <label className="flex flex-col gap-1 col-span-2 sm:col-span-3">
          <span className="text-xs font-medium text-ink">Search</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="Name, Participant ID or email…" />
        </label>
        {adminMode && (
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-ink">Shakha</span>
            <select value={shakhaFilter} onChange={(e) => setShakhaFilter(e.target.value)} className="input">
              <option value="">All Shakhas</option>
              {data.shakhas.map((s) => <option key={s.id} value={s.id}>{s.name}{s.area ? `, ${s.area}` : ''}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-ink">Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
            <option value="">All categories</option>
            {data.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-ink">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive' | 'All')} className="input">
            <option>Active</option><option>Inactive</option><option>All</option>
          </select>
        </label>
        <div className="flex gap-2">
          <label className="flex flex-col gap-1 flex-1">
            <span className="text-xs font-medium text-ink">Age from</span>
            <input type="number" min={0} value={minAge} onChange={(e) => setMinAge(e.target.value)} className="input" />
          </label>
          <label className="flex flex-col gap-1 flex-1">
            <span className="text-xs font-medium text-ink">to</span>
            <input type="number" min={0} value={maxAge} onChange={(e) => setMaxAge(e.target.value)} className="input" />
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-ink-muted">
          <strong className="text-ink">{filtered.length}</strong> of {data.participants.length} participants
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-1.5 text-ink-light" title="Phone, email, address and emergency contact are left out of downloads unless this is ticked.">
            <input type="checkbox" checked={withContacts} onChange={(e) => setWithContacts(e.target.checked)} />
            Include contact details
          </label>
          <span className="flex items-center gap-3">
            <span className="text-ink-muted">Download:</span>
            <button type="button" disabled={!filtered.length || !!exporting} onClick={() => download('xlsx')} className="text-marigold-dark underline underline-offset-2 disabled:opacity-40">
              {exporting === 'xlsx' ? 'Preparing…' : 'Excel'}
            </button>
            <button type="button" disabled={!filtered.length || !!exporting} onClick={() => download('pdf')} className="text-marigold-dark underline underline-offset-2 disabled:opacity-40">
              {exporting === 'pdf' ? 'Preparing…' : 'PDF'}
            </button>
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-ink-muted text-sm">No participants match these filters.</p>
      ) : (
        <div className="overflow-x-auto rounded-card border border-ink/10">
          <table className="w-full text-sm">
            <thead className="bg-paper-raised text-ink-muted text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left px-4 py-2">Name</th>
                <th className="text-left px-4 py-2">Category</th>
                <th className="text-left px-4 py-2">Age</th>
                {adminMode && <th className="text-left px-4 py-2">Shakha</th>}
                <th className="text-left px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, limit).map((p) => (
                <tr key={p.participantId} className="border-t border-ink/10 hover:bg-paper-raised cursor-pointer" onClick={() => setSelected(p)}>
                  <td className="px-4 py-2">
                    <button type="button" className="text-ink underline-offset-2 hover:underline text-left" onClick={() => setSelected(p)}>{p.name}</button>
                  </td>
                  <td className="px-4 py-2 text-ink-light">{p.category || '—'}</td>
                  <td className="px-4 py-2 text-ink-light">{p.age ?? '—'}</td>
                  {adminMode && <td className="px-4 py-2 text-ink-light">{p.shakhaName}</td>}
                  <td className="px-4 py-2 text-ink-light">{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE_SIZE)} className="self-start text-sm text-marigold-dark underline underline-offset-2">
          Show more ({filtered.length - limit} left)
        </button>
      )}

      {selected && <ParticipantDetail p={selected} family={family} adminMode={adminMode} onPick={setSelected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function ParticipantDetail({ p, family, adminMode, onPick, onClose }:
  { p: DirectoryPerson; family: DirectoryPerson[]; adminMode: boolean; onPick: (p: DirectoryPerson) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const Row = ({ label, value }: { label: string; value?: string | number | null }) => (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 border-t border-ink/10 first:border-t-0 text-sm">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-ink break-words">{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-xl rounded-card bg-paper-raised p-5 sm:p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="text-lg font-display font-semibold text-ink">{p.name}</h2>
            <p className="text-xs text-ink-muted font-mono">{p.participantId}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <dl>
          <Row label="Category" value={p.category} />
          <Row label="Age" value={p.age} />
          <Row label="Date of birth" value={p.dob} />
          <Row label="Gender" value={p.gender} />
          <Row label="Type" value={p.kind} />
          <Row label="Relationship" value={p.relationship} />
          <Row label="Status" value={p.status} />
          <Row label="Registered" value={p.registered} />
          <Row label="Shakha" value={[p.shakhaName, p.area].filter(Boolean).join(', ')} />
        </dl>

        <h3 className="font-semibold text-ink mt-4 mb-1 text-sm">Contact</h3>
        <dl>
          <Row label="Phone" value={p.phone} />
          <Row label="Email" value={p.email} />
          <Row label="Address" value={p.address} />
          <Row label="Emergency contact" value={p.emergencyContact} />
        </dl>

        <h3 className="font-semibold text-ink mt-4 mb-1 text-sm">Account holder</h3>
        <dl>
          <Row label="Name" value={p.primaryName} />
          <Row label="Email" value={p.primaryEmail} />
          <Row label="Phone" value={p.primaryPhone} />
          <Row label="GDPR consent" value={[p.gdprConsent, p.consentDate].filter(Boolean).join(', ')} />
        </dl>

        {family.length > 0 && (
          <>
            <h3 className="font-semibold text-ink mt-4 mb-1 text-sm">Family ({family.length})</h3>
            <ul className="text-sm flex flex-col gap-1">
              {family.map((f) => (
                <li key={f.participantId}>
                  <button type="button" onClick={() => onPick(f)} className="text-ink underline underline-offset-2">{f.name}</button>
                  <span className="text-ink-muted"> · {[f.relationship, f.category, f.age !== null ? `${f.age} yrs` : ''].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {adminMode && <p className="text-xs text-ink-muted mt-4">Personal data. Use only for Shakha administration.</p>}
      </div>
    </div>
  );
}
