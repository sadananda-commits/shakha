// components/DocumentLibrary.tsx - list of Google Drive documents for one section
import { useCallback, useEffect, useState } from "react";
import { callHssApi } from "@/lib/hssApi";
import { Auth, getAuth } from "@/lib/media";

type Doc = {
  id: string;
  title: string;
  description: string;
  url: string;
  shakhaLabel: string;
  uploadedBy: string;
  uploadedAt: string;
  canDelete: boolean;
};
type Target = { shakhaId: string; label: string };
type Result = { documents: Doc[]; canManage: boolean; targets: Target[] };

type Props = { section: "baudhik" | "shareerik"; title: string; intro?: string };

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB");
}

export default function DocumentLibrary({ section, title, intro }: Props) {
  const [auth, setAuth] = useState<Auth | null | undefined>(undefined);
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [docTitle, setDocTitle] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docDesc, setDocDesc] = useState("");
  const [target, setTarget] = useState("");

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

  const load = useCallback(async (a: Auth) => {
    try {
      setError("");
      const r = await callHssApi<Result>("getDocuments", { ...a, section });
      setData(r);
      if (r.targets.length && !r.targets.some((t) => t.shakhaId === target)) {
        setTarget(r.targets[0].shakhaId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load documents");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  useEffect(() => {
    if (auth) load(auth);
  }, [auth, load]);

  async function add() {
    if (!auth) return;
    setBusy(true);
    setError("");
    try {
      await callHssApi("addDocument", {
        ...auth,
        section,
        title: docTitle,
        url: docUrl,
        description: docDesc,
        shakhaId: target,
      });
      setDocTitle("");
      setDocUrl("");
      setDocDesc("");
      await load(auth);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add the document");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!auth) return;
    if (!window.confirm("Remove this document from the portal? The file in Google Drive is not deleted.")) return;
    try {
      await callHssApi("deleteDocument", { ...auth, id });
      await load(auth);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the document");
    }
  }

  if (auth === undefined) return null;
  if (auth === null) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-3">Please sign in to see these documents.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {intro && <p className="mt-2 text-sm opacity-80">{intro}</p>}
      {error && <p className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {data?.canManage && (
        <div className="mt-6 rounded-card border border-black/10 bg-white/70 p-4">
          <h2 className="font-semibold">Add a document</h2>
          <p className="mt-1 text-xs opacity-70">
            Upload the file to the {title} folder in Google Drive, choose Share → Copy link, then paste the link here.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input className="input" placeholder="Title" value={docTitle} maxLength={150}
              onChange={(e) => setDocTitle(e.target.value)} />
            <input className="input" placeholder="Google Drive link (https://drive.google.com/...)" value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)} />
            <input className="input sm:col-span-2" placeholder="Short description (optional)" value={docDesc}
              maxLength={400} onChange={(e) => setDocDesc(e.target.value)} />
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              {data.targets.map((t) => (
                <option key={t.shakhaId || "all"} value={t.shakhaId}>{t.label}</option>
              ))}
            </select>
            <button className="btn-primary" disabled={busy || !docTitle.trim() || !docUrl.trim()} onClick={add}>
              {busy ? "Adding..." : "Add document"}
            </button>
          </div>
        </div>
      )}

      <ul className="mt-6 space-y-3">
        {data && data.documents.length === 0 && <li className="text-sm opacity-70">No documents yet.</li>}
        {data?.documents.map((d) => (
          <li key={d.id} className="rounded-card border border-black/10 bg-white/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                  {d.title}
                </a>
                {d.description && <p className="mt-1 text-sm">{d.description}</p>}
                <p className="mt-1 text-xs opacity-70">
                  {d.shakhaLabel} · added {fmtDate(d.uploadedAt)}{d.uploadedBy ? ` by ${d.uploadedBy}` : ""}
                </p>
              </div>
              {d.canDelete && (
                <button className="text-sm underline" onClick={() => remove(d.id)}>Remove</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
