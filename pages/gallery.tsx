import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Layout from '@/components/Layout';
import { callHssApi } from '@/lib/hssApi';

type Album = { key: string; label: string };
type Photo = { path: string; name: string; url: string; createdAt: string };
type GalleryData = { albums: Album[]; album: string; photos: Photo[]; canUpload: boolean; canDelete: boolean };
type Auth = { userId?: string; adminEmail?: string };

/** Shrink a photo in the browser before upload: keeps the gallery fast and uploads small. */
async function shrink(file: File, maxDim = 1600, quality = 0.82): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  return canvas.toDataURL('image/jpeg', quality);
}

export default function GalleryPage() {
  const [auth, setAuth] = useState<Auth | null | undefined>(undefined);   // undefined = still checking
  const [album, setAlbum] = useState('common');
  const [data, setData] = useState<GalleryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const userId = localStorage.getItem('hss_user_id');
    const adminEmail = localStorage.getItem('hss_admin_email');
    setAuth(userId ? { userId } : adminEmail ? { adminEmail } : null);
  }, []);

  const load = useCallback(async (a: Auth, which: string) => {
    setLoading(true);
    setError('');
    try {
      const d = await callHssApi<GalleryData>('getGallery', { ...a, album: which });
      setData(d);
      setAlbum(d.album);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the gallery.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auth) load(auth, 'common');
  }, [auth, load]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((i) => (i === null || !data ? i : Math.min(i + 1, data.photos.length - 1)));
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : Math.max(i - 1, 0)));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, data]);

  async function handleFiles(files: FileList | null) {
    if (!files || !files.length || !auth) return;
    setError('');
    const list = Array.from(files);
    let failed = 0;
    for (let i = 0; i < list.length; i++) {
      setProgress(`Uploading ${i + 1} of ${list.length}…`);
      try {
        const dataUrl = await shrink(list[i]);
        await callHssApi('uploadGalleryPhoto', { ...auth, album, dataUrl });
      } catch (e) {
        failed++;
        setError(e instanceof Error ? e.message : 'A photo could not be uploaded.');
      }
    }
    setProgress('');
    if (fileRef.current) fileRef.current.value = '';
    if (failed && list.length > 1) setError(`${failed} of ${list.length} photos could not be uploaded.`);
    await load(auth, album);
  }

  async function handleDelete(photo: Photo) {
    if (!auth || !window.confirm('Delete this photo for everyone?')) return;
    try {
      await callHssApi('deleteGalleryPhoto', { ...auth, path: photo.path });
      setOpen(null);
      await load(auth, album);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the photo.');
    }
  }

  const current = open !== null && data ? data.photos[open] : null;

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-wide text-marigold-dark">Photo Gallery</p>
          <h1 className="text-2xl font-display font-semibold text-ink">
            {data?.albums.find((a) => a.key === album)?.label || 'Photo Gallery'}
          </h1>
        </div>

        {auth === undefined && <p className="text-ink-muted text-sm">Loading…</p>}

        {auth === null && (
          <div className="bg-paper-raised rounded-card border border-ink/10 p-6">
            <p className="text-ink mb-3">Please sign in to see the photo gallery.</p>
            <Link href="/my-shakha" className="btn-primary inline-block">Go to My Shakha</Link>
          </div>
        )}

        {auth && (
          <>
            {data && data.albums.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {data.albums.length <= 6 ? (
                  data.albums.map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      onClick={() => load(auth, a.key)}
                      className={`text-sm px-3 py-1.5 rounded-full border ${a.key === album ? 'bg-ink text-paper border-ink' : 'border-ink/20 text-ink-light hover:border-ink/40'}`}
                    >
                      {a.label}
                    </button>
                  ))
                ) : (
                  <select value={album} onChange={(e) => load(auth, e.target.value)} className="input w-auto">
                    {data.albums.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
                  </select>
                )}
              </div>
            )}

            {data?.canUpload && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="btn-primary cursor-pointer">
                  + Add photos
                  <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" disabled={!!progress}
                    onChange={(e) => handleFiles(e.target.files)} />
                </label>
                {progress && <span className="text-sm text-ink-muted">{progress}</span>}
              </div>
            )}

            {error && <p className="text-sm text-vermilion">{error}</p>}
            {loading && <p className="text-ink-muted text-sm">Loading photos…</p>}
            {!loading && data && data.photos.length === 0 && (
              <p className="text-ink-muted text-sm">No photos here yet.</p>
            )}

            {!loading && data && data.photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {data.photos.map((p, i) => (
                  <button key={p.path} type="button" onClick={() => setOpen(i)}
                    className="aspect-square overflow-hidden rounded-card border border-ink/10 bg-paper-raised">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt="" loading="lazy" className="w-full h-full object-cover hover:scale-105 transition-transform" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {current && data && (
        <div className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={current.url} alt="" className="max-h-[85vh] max-w-full rounded" onClick={(e) => e.stopPropagation()} />
          <div className="absolute top-4 right-4 flex items-center gap-4 text-paper text-sm" onClick={(e) => e.stopPropagation()}>
            <span>{(open ?? 0) + 1} / {data.photos.length}</span>
            {data.canDelete && <button type="button" onClick={() => handleDelete(current)} className="underline underline-offset-2">Delete</button>}
            <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="text-xl">✕</button>
          </div>
          {open !== null && open > 0 && (
            <button type="button" aria-label="Previous" className="absolute left-3 top-1/2 text-paper text-3xl px-3"
              onClick={(e) => { e.stopPropagation(); setOpen(open - 1); }}>‹</button>
          )}
          {open !== null && open < data.photos.length - 1 && (
            <button type="button" aria-label="Next" className="absolute right-3 top-1/2 text-paper text-3xl px-3"
              onClick={(e) => { e.stopPropagation(); setOpen(open + 1); }}>›</button>
          )}
        </div>
      )}
    </Layout>
  );
}
