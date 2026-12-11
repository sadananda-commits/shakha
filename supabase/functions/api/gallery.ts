// gallery.ts - photo gallery. Files live in Cloudflare R2, details in table media_items.
// Upload flow: 1) getGalleryUploadUrl  2) browser PUTs file straight to R2  3) confirmGalleryUpload
import { sb } from "./lib.ts";
import { signUpload, signView, headObject, deleteObject } from "./r2.ts";
import {
  identify, albumOf, shakhaOfAlbum, validAlbum, canViewAlbum, canManageAlbum,
  COMMON, clip, must,
} from "./access.ts";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_BYTES = 8 * 1024 * 1024; // the browser shrinks photos far below this

async function shakhaNames(): Promise<Map<string, { name: string; active: boolean }>> {
  const { data, error } = await sb.from("shakhas").select("shakha_id, shakha_name, active_status");
  if (error) throw new Error(error.message);
  const m = new Map<string, { name: string; active: boolean }>();
  for (const s of data ?? []) {
    m.set(String(s.shakha_id), {
      name: String(s.shakha_name ?? s.shakha_id),
      active: String(s.active_status ?? "Active") !== "Inactive",
    });
  }
  return m;
}

async function getGallery(p: any) {
  const who = await identify(p);
  const names = await shakhaNames();

  const albumIds: string[] = who.admin
    ? [COMMON, ...[...names.entries()].filter(([, v]) => v.active).map(([id]) => albumOf(id))]
    : [COMMON, ...who.viewShakhas.map(albumOf)];

  const { data: items, error } = await sb
    .from("media_items")
    .select("id, album, title, uploaded_by_name, uploaded_at, path")
    .eq("kind", "photo")
    .in("album", albumIds)
    .order("uploaded_at", { ascending: false });
  if (error) throw new Error(error.message);

  const photos = await Promise.all(
    (items ?? []).map(async (r: any) => ({
      id: String(r.id),
      album: String(r.album),
      title: String(r.title ?? ""),
      uploadedBy: String(r.uploaded_by_name ?? ""),
      uploadedAt: String(r.uploaded_at ?? ""),
      url: await signView(String(r.path)),
    })),
  );

  const albums = albumIds
    .map((album) => ({
      album,
      label: album === COMMON ? "Common" : (names.get(shakhaOfAlbum(album))?.name ?? album),
      canManage: canManageAlbum(who, album),
      photos: photos.filter((x) => x.album === album),
    }))
    .filter((a) => a.album === COMMON || a.canManage || a.photos.length > 0);

  return { albums };
}

// Step 1: check permission, hand the browser a one-time upload link.
async function getGalleryUploadUrl(p: any) {
  must(p, ["album", "contentType", "size"]);
  const who = await identify(p);
  const album = String(p.album);
  const contentType = String(p.contentType);
  const size = Number(p.size);

  if (!validAlbum(album)) throw new Error("Unknown album");
  if (!canManageAlbum(who, album)) throw new Error("You cannot add photos to this album");
  const ext = EXT[contentType];
  if (!ext) throw new Error("Only JPEG, PNG, WebP or GIF photos are allowed");
  if (!(size > 0) || size > MAX_BYTES) throw new Error("Photo is too large (max 8 MB)");
  if (album !== COMMON) {
    const names = await shakhaNames();
    if (!names.has(shakhaOfAlbum(album))) throw new Error("Unknown Shakha");
  }

  const key = `${album}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const uploadUrl = await signUpload(key, contentType);
  return { uploadUrl, key, contentType };
}

// Step 3: the file is in R2, record it.
async function confirmGalleryUpload(p: any) {
  must(p, ["album", "key"]);
  const who = await identify(p);
  const album = String(p.album);
  const key = String(p.key);

  if (!validAlbum(album)) throw new Error("Unknown album");
  if (!canManageAlbum(who, album)) throw new Error("You cannot add photos to this album");
  if (!key.startsWith(album + "/") || key.includes("..")) throw new Error("Invalid file path");

  const head = await headObject(key);
  if (!head) throw new Error("The photo did not reach storage. Please try again.");
  if (head.size > MAX_BYTES || !EXT[head.contentType]) {
    await deleteObject(key);
    throw new Error("File rejected (wrong type or too large)");
  }

  const { data, error } = await sb
    .from("media_items")
    .insert({
      kind: "photo",
      section: "gallery",
      album,
      title: clip(p.title, 120),
      storage: "r2",
      path: key,
      mime_type: head.contentType,
      size_bytes: head.size,
      uploaded_by: who.id,
      uploaded_by_name: who.name,
    })
    .select("id")
    .limit(1);
  if (error) throw new Error(error.message);
  return { id: String(data?.[0]?.id ?? "") };
}

async function deleteGalleryPhoto(p: any) {
  must(p, ["id"]);
  const who = await identify(p);
  const { data, error } = await sb
    .from("media_items")
    .select("id, album, path")
    .eq("id", String(p.id))
    .eq("kind", "photo")
    .limit(1);
  if (error) throw new Error(error.message);
  const row = data?.[0];
  if (!row) throw new Error("Photo not found");
  if (!canViewAlbum(who, row.album) || !canManageAlbum(who, row.album)) {
    throw new Error("You cannot delete photos in this album");
  }
  await deleteObject(String(row.path));
  const del = await sb.from("media_items").delete().eq("id", row.id);
  if (del.error) throw new Error(del.error.message);
  return { deleted: true };
}

export const actions = {
  getGallery,
  getGalleryUploadUrl,
  confirmGalleryUpload,
  deleteGalleryPhoto,
};
