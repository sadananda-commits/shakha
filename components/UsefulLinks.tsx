import { useEffect, useState } from 'react';
import Link from 'next/link';
import { callHssApi, HssApiError } from '@/lib/hssApi';
import { getAuth, type Auth } from '@/lib/media';

type UL = { id: string; title: string; description: string; url: string; category: string };
type Payload = { links: UL[]; canManage: boolean };

const ExternalIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

function LinkForm({ link, categories, auth, onSaved, onCancel }: {
  link?: UL; categories: string[]; auth: Auth; onSaved: (l: UL) => void; onCancel: () => void;
}) {
  const [f, setF] = useState({ title: link?.title ?? '', url: link?.url ?? '', category: link?.category ?? '', description: link?.description ?? '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      onSaved(await callHssApi<UL>('saveUsefulLink', { ...auth, ...f, linkId: link?.id }));
    } catch (err) {
      setError(err instanceof HssApiError ? err.message : 'Could not save the link.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-card border border-marigold-dark/40 bg-paper-raised p-4">
      <h3 className="font-display font-semibold text-ink">{link ? 'Edit link' : 'Add a link'}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-medium text-ink">Title *</span>
          <input className="input mt-1" required maxLength={120} value={f.title} onChange={set('title')} /></label>
        <label className="block text-sm"><span className="font-medium text-ink">Web address *</span>
          <input className="input mt-1" required value={f.url} onChange={set('url')} placeholder="https://… or /gallery" /></label>
        <label className="block text-sm"><span className="font-medium text-ink">Group</span>
          <input className="input mt-1" list="link-groups" maxLength={60} value={f.category} onChange={set('category')} placeholder="General" />
          <datalist id="link-groups">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
        <label className="block text-sm"><span className="font-medium text-ink">Short description</span>
          <input className="input mt-1" maxLength={300} value={f.description} onChange={set('description')} /></label>
      </div>
      {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={onCancel} className="text-sm text-ink-light underline underline-offset-2">Cancel</button>
      </div>
    </form>
  );
}

export default function UsefulLinks() {
  const [auth, setAuth] = useState<Auth | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const a = getAuth();
    setAuth(a);
    callHssApi<Payload>('getUsefulLinks', a ?? {})
      .catch(() => callHssApi<Payload>('getUsefulLinks', {}))   // a stale sign-in still shows the list
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load the links.'));
  }, []);

  const links = data?.links ?? [];
  const canManage = !!data?.canManage && !!auth;
  const categories = links.reduce<string[]>((acc, l) => (acc.includes(l.category) ? acc : [...acc, l.category]), []);

  const upsert = (l: UL) => {
    setData((d) => d && { ...d, links: d.links.some((x) => x.id === l.id) ? d.links.map((x) => (x.id === l.id ? l : x)) : [...d.links, l] });
    setAdding(false); setEditId(''); setMsg('Saved.');
  };

  async function remove(l: UL) {
    if (!window.confirm(`Remove "${l.title}" from Useful Links?`)) return;
    try {
      await callHssApi('deleteUsefulLink', { ...auth, linkId: l.id });
      setData((d) => d && { ...d, links: d.links.filter((x) => x.id !== l.id) });
      setMsg('Link removed.');
    } catch (e) {
      setMsg(e instanceof HssApiError ? e.message : 'Could not remove the link.');
    }
  }

  const card = (l: UL) => {
    const internal = l.url.startsWith('/');
    const inner = (
      <>
        <span className="flex items-start justify-between gap-2">
          <span className="font-display font-semibold text-ink transition-colors group-hover:text-marigold-dark">{l.title}</span>
          {!internal && <span className="mt-1 text-ink-muted group-hover:text-marigold-dark"><ExternalIcon /></span>}
        </span>
        {l.description && <span className="mt-1 block text-sm leading-relaxed text-ink-light">{l.description}</span>}
      </>
    );
    const cls = 'group block h-full rounded-card border border-ink/10 bg-paper-raised p-4 transition-all hover:-translate-y-0.5 hover:border-marigold hover:shadow-md motion-reduce:transform-none';
    return internal
      ? <Link href={l.url} className={cls}>{inner}</Link>
      : <a href={l.url} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>;
  };

  return (
    <div className="space-y-8">
      {canManage && (
        <div className="space-y-3">
          {!adding && (
            <button type="button" onClick={() => { setAdding(true); setEditId(''); setMsg(''); }} className="btn-primary">+ Add link</button>
          )}
          {adding && auth && <LinkForm categories={categories} auth={auth} onSaved={upsert} onCancel={() => setAdding(false)} />}
        </div>
      )}
      {msg && <p role="status" className="text-sm text-ink">{msg}</p>}
      {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
      {!data && !error && (
        <div className="grid animate-pulse gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-card bg-ink/10" />)}
        </div>
      )}
      {data && links.length === 0 && (
        <p className="text-ink-muted">{canManage ? 'No links yet. Use “Add link” to add the first one.' : 'No links have been added yet.'}</p>
      )}

      {categories.map((cat) => (
        <section key={cat} aria-label={cat}>
          {categories.length > 1 && <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-marigold-dark">{cat}</h2>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {links.filter((l) => l.category === cat).map((l) => (
              <div key={l.id} className="flex flex-col gap-1">
                {editId === l.id && auth ? (
                  <LinkForm link={l} categories={categories} auth={auth} onSaved={upsert} onCancel={() => setEditId('')} />
                ) : (
                  <>
                    <div className="flex-1">{card(l)}</div>
                    {canManage && (
                      <div className="flex gap-4 px-1 text-sm">
                        <button type="button" onClick={() => { setEditId(l.id); setAdding(false); setMsg(''); }} className="text-ink-light underline underline-offset-2">Edit</button>
                        <button type="button" onClick={() => remove(l)} className="text-vermilion underline underline-offset-2">Delete</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
