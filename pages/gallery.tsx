// pages/gallery.tsx - photo gallery (photos stored in Cloudflare R2)
import { useCallback, useEffect, useState } from "react";
import Layout from "@/components/Layout";
import { callHssApi } from "@/lib/hssApi";
import { Auth, getAuth, uploadPhoto } from "@/lib/media";

type Photo = { id: string; album: string; title: string; uploadedBy: string; uploadedAt: string; url: string };
type Album = { album: string; label: string; canManage: boolean; photos: Photo[] };
type Result = { albums: Album[] };

export default function GalleryPage() {
  const [auth, setAuth] = useState<Auth | null | undefined>(undefined);
  const [data, setData] = useState<Result | null>(null);
  const [active, setActive] = useState("common");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [caption, setCaption] = useState("");
  const [open, setOpen] = useState<Photo | null>(null);

  useEffect(() => {
    const sync = () => setAuth(getAuth());
    sync();
    window.addEventListener("hss-session-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hss-session-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const load = useCallback(async (a: Auth) => {
    try {
      setError("");
      const r = await callHssApi<Result>("getGallery", { ...a });
      setData(r);
      setActive((cur) => (r.albums.some((x) => x.album === cur) ? cur : r.albums[0]?.album ?? "common"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the gallery");
    }
  }, []);

  useEffect(() => {
    if (auth) load(auth);
  }, [auth, load]);

  const current = data?.albums.find((a) => a.album === active);

  async function onFiles(files: FileList | null) {
    if (!auth || !files || !current) return;
    const list = Array.from(files);
    setError("");
    let done = 0;
    for (const f of list) {
      setStatus(`Uploading ${done + 1} of ${list.length}...`);
      try {
        await uploadPhoto(auth, current.album, f, caption);
        done++;
      } catch (e) {
        setError(`${f.name}: ${e instanceof Error ? e.message : "upload failed"}`);
        break;
      }
    }
    setStatus(done ? `${done} photo${done > 1 ? "s" : ""} uploaded` : "");
    setCaption("");
    await load(auth);
  }

  async function remove(p: Photo) {
    if (!auth) return;
    if (!window.confirm("Delete this photo for everyone?")) return;
    try {
      await callHssApi("deleteGalleryPhoto", { ...auth, id: p.id });
      setOpen(null);
      await load(auth);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the photo");
    }
  }

  return (
    <Layout>
      <div className="mx-auto max-w-5xl p-4 sm:p-6">
        <h1 className="text-2xl font-semibold">Photo Gallery</h1>

        {auth === null && <p className="mt-3">Please sign in to see the gallery.</p>}
        {error && <p className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        {data && (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {data.albums.map((a) => (
                <button
                  key={a.album}
                  onClick={() => setActive(a.album)}
                  className={`rounded-full border px-3 py-1 text-sm ${a.album === active ? "border-black bg-black/10 font-semibold" : "border-black/20"}`}
                >
                  {a.label} ({a.photos.length})
                </button>
              ))}
            </div>

            {current?.canManage && (
              <div className="mt-4 rounded-card border border-black/10 bg-white/70 p-4">
                <p className="text-sm font-semibold">Add photos to {current.label}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <input className="input" placeholder="Caption (optional)" value={caption} maxLength={120}
                    onChange={(e) => setCaption(e.target.value)} />
                  <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e.target.files)} />
                </div>
                {status && <p className="mt-2 text-sm">{status}</p>}
              </div>
            )}

            {current && current.photos.length === 0 && <p className="mt-6 text-sm opacity-70">No photos here yet.</p>}

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {current?.photos.map((p) => (
                <button key={p.id} onClick={() => setOpen(p)} className="overflow-hidden rounded-card border border-black/10 text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.title || "Photo"} loading="lazy" className="aspect-square w-full object-cover" />
                  {p.title && <span className="block truncate px-2 py-1 text-xs">{p.title}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        {open && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 p-4" onClick={() => setOpen(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt={open.title || "Photo"} className="max-h-[80vh] max-w-full rounded" onClick={(e) => e.stopPropagation()} />
            <div className="mt-3 text-center text-sm text-white" onClick={(e) => e.stopPropagation()}>
              {open.title && <p className="font-semibold">{open.title}</p>}
              {open.uploadedBy && <p className="opacity-80">Added by {open.uploadedBy}</p>}
              <div className="mt-2 flex justify-center gap-4">
                <button className="underline" onClick={() => setOpen(null)}>Close</button>
                {current?.canManage && <button className="underline" onClick={() => remove(open)}>Delete</button>}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
