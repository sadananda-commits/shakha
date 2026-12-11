// documents.ts - Baudhik and Shareerik documents.
// The files live in Google Drive. The portal stores only the title, section and Drive link.
import { sb } from "./lib.ts";
import { identify, canManageShakha, clip, must } from "./access.ts";

const SECTIONS = ["baudhik", "shareerik"];

function cleanDriveUrl(raw: unknown): string {
  let u: URL;
  try {
    u = new URL(String(raw ?? "").trim());
  } catch {
    throw new Error("That is not a valid link");
  }
  const okHost = u.hostname === "drive.google.com" || u.hostname === "docs.google.com";
  if (u.protocol !== "https:" || !okHost) {
    throw new Error("Please paste a Google Drive or Google Docs link");
  }
  const s = u.toString();
  if (s.length > 600) throw new Error("Link is too long");
  return s;
}

async function shakhaNames(): Promise<Map<string, string>> {
  const { data, error } = await sb.from("shakhas").select("shakha_id, shakha_name, active_status");
  if (error) throw new Error(error.message);
  const m = new Map<string, string>();
  for (const s of data ?? []) {
    if (String(s.active_status ?? "Active") !== "Inactive") {
      m.set(String(s.shakha_id), String(s.shakha_name ?? s.shakha_id));
    }
  }
  return m;
}

async function getDocuments(p: any) {
  const who = await identify(p);
  const names = await shakhaNames();
  const section = String(p?.section ?? "").trim();
  if (section && !SECTIONS.includes(section)) throw new Error("Unknown section");

  let q = sb
    .from("media_items")
    .select("id, section, shakha_id, title, description, path, uploaded_by_name, uploaded_at")
    .eq("kind", "document")
    .order("uploaded_at", { ascending: false });
  if (section) q = q.eq("section", section);

  if (!who.admin) {
    const ids = who.viewShakhas;
    q = ids.length
      ? q.or(`shakha_id.is.null,shakha_id.in.(${ids.join(",")})`)
      : q.is("shakha_id", null);
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const documents = (data ?? []).map((r: any) => {
    const sid = r.shakha_id ? String(r.shakha_id) : "";
    return {
      id: String(r.id),
      section: String(r.section),
      title: String(r.title ?? ""),
      description: String(r.description ?? ""),
      url: String(r.path),
      shakhaId: sid,
      shakhaLabel: sid ? (names.get(sid) ?? sid) : "All Shakhas",
      uploadedBy: String(r.uploaded_by_name ?? ""),
      uploadedAt: String(r.uploaded_at ?? ""),
      canDelete: sid ? canManageShakha(who, sid) : who.admin,
    };
  });

  // Where may this person add documents?
  const targets: { shakhaId: string; label: string }[] = [];
  if (who.admin) {
    targets.push({ shakhaId: "", label: "All Shakhas" });
    for (const [id, name] of names) targets.push({ shakhaId: id, label: name });
  } else {
    for (const id of who.coordShakhas) {
      if (names.has(id)) targets.push({ shakhaId: id, label: names.get(id)! });
    }
  }

  return { documents, canManage: targets.length > 0, targets };
}

async function addDocument(p: any) {
  must(p, ["section", "title", "url"]);
  const who = await identify(p);
  const section = String(p.section).trim();
  if (!SECTIONS.includes(section)) throw new Error("Unknown section");

  const shakhaId = String(p.shakhaId ?? "").trim();
  if (shakhaId) {
    const names = await shakhaNames();
    if (!names.has(shakhaId)) throw new Error("Unknown Shakha");
  }
  if (!canManageShakha(who, shakhaId) && !(shakhaId === "" && who.admin)) {
    throw new Error("You cannot add documents here");
  }
  if (!shakhaId && !who.admin) throw new Error("Only an Admin can add documents for all Shakhas");

  const url = cleanDriveUrl(p.url);
  const { data, error } = await sb
    .from("media_items")
    .insert({
      kind: "document",
      section,
      shakha_id: shakhaId || null,
      title: clip(p.title, 150),
      description: clip(p.description, 400) || null,
      storage: "drive",
      path: url,
      uploaded_by: who.id,
      uploaded_by_name: who.name,
    })
    .select("id")
    .limit(1);
  if (error) {
    if (String(error.message).includes("media_items_storage_path_uq")) {
      throw new Error("This link has already been added");
    }
    throw new Error(error.message);
  }
  return { id: String(data?.[0]?.id ?? "") };
}

async function deleteDocument(p: any) {
  must(p, ["id"]);
  const who = await identify(p);
  const { data, error } = await sb
    .from("media_items")
    .select("id, shakha_id")
    .eq("id", String(p.id))
    .eq("kind", "document")
    .limit(1);
  if (error) throw new Error(error.message);
  const row = data?.[0];
  if (!row) throw new Error("Document not found");
  const sid = row.shakha_id ? String(row.shakha_id) : "";
  const allowed = sid ? canManageShakha(who, sid) : who.admin;
  if (!allowed) throw new Error("You cannot remove this document");
  const del = await sb.from("media_items").delete().eq("id", row.id);
  if (del.error) throw new Error(del.error.message);
  return { deleted: true };
}

export const actions = { getDocuments, addDocument, deleteDocument };
