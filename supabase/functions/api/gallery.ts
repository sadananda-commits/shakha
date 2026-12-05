// supabase/functions/api/gallery.ts
// Photo Gallery on a private Supabase Storage bucket ("gallery", see 004_gallery_bucket.sql).
// Folder layout:  common/   and   shakha-<ShakhaID>/   (e.g. shakha-S001/)
// Photos can also simply be dropped into those folders in the Supabase dashboard (Storage > gallery).
import { sb, needs, one, requireAdmin, requireCoordinatorOrAdmin, allShakhas } from './lib.ts';

const BUCKET = 'gallery';
const IMG = /\.(jpe?g|png|webp|gif)$/i;
const MAX_BYTES = 3 * 1024 * 1024;           // the browser shrinks photos to ~0.5 MB before upload
const folderOf = (album: string) => (album === 'common' ? 'common' : `shakha-${album}`);

type Who = { admin: boolean; viewable: Set<string> };   // viewable = shakha ids this person may see

async function whoIs(p: any): Promise<Who> {
  if (p.adminEmail) { await requireAdmin(p.adminEmail); return { admin: true, viewable: new Set() }; }
  needs(p, ['userId']);
  const u = await one('users', (q: any) => q.eq('user_id', p.userId));
  if (!u) throw new Error('Please sign in to view the gallery.');
  if (String(u.role) === 'Admin') return { admin: true, viewable: new Set() };
  if (String(u.account_status ?? '').toLowerCase() !== 'active') throw new Error('Your account is not active yet.');
  const viewable = new Set<string>();
  if (u.shakha_id) viewable.add(String(u.shakha_id));
  const { data } = await sb.from('shakha_coordinators').select('shakha_id').eq('user_id', p.userId);
  (data ?? []).forEach((r: any) => viewable.add(String(r.shakha_id)));
  return { admin: false, viewable };
}

const canSee = (w: Who, album: string) => album === 'common' || w.admin || w.viewable.has(album);

async function canManage(p: any, w: Who, album: string): Promise<boolean> {
  if (w.admin) return true;
  if (album === 'common') return false;                       // only Admins add to the common gallery
  try { await requireCoordinatorOrAdmin(p.userId, album); return true; } catch { return false; }
}

export const actions: Record<string, (p: any) => Promise<unknown>> = {
  async getGallery(p) {
    const w = await whoIs(p);
    const shakhaMap = await allShakhas();
    const albums = [{ key: 'common', label: 'Common gallery' }];
    const ids = w.admin ? [...shakhaMap.keys()] : [...w.viewable];
    ids.forEach((id) => albums.push({ key: id, label: String((shakhaMap.get(id) as any)?.['Shakha Name'] ?? id) }));
    albums.sort((a, b) => (a.key === 'common' ? -1 : b.key === 'common' ? 1 : a.label.localeCompare(b.label)));

    const album = String(p.album || 'common');
    if (!canSee(w, album)) throw new Error('You do not have access to this gallery.');

    const folder = folderOf(album);
    const { data, error } = await sb.storage.from(BUCKET)
      .list(folder, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) throw new Error(error.message);
    const files = (data ?? []).filter((f: any) => f.id && IMG.test(f.name));
    let photos: any[] = [];
    if (files.length) {
      const paths = files.map((f: any) => `${folder}/${f.name}`);
      const signed = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
      if (signed.error) throw new Error(signed.error.message);
      photos = (signed.data ?? []).map((s: any, i: number) => ({
        path: s.path, name: files[i]?.name ?? '', url: s.signedUrl, createdAt: files[i]?.created_at ?? '',
      })).filter((x: any) => x.url);
    }
    const manage = await canManage(p, w, album);
    return { albums, album, photos, canUpload: manage, canDelete: manage };
  },

  async uploadGalleryPhoto(p) {
    needs(p, ['album', 'dataUrl']);
    const w = await whoIs(p);
    const album = String(p.album);
    if (!(await canManage(p, w, album))) throw new Error('You do not have permission to add photos here.');
    const m = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(String(p.dataUrl));
    if (!m) throw new Error('Unsupported image. Please use JPG, PNG or WebP.');
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    if (bytes.length > MAX_BYTES) throw new Error('This photo is too large (3 MB at most).');
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const path = `${folderOf(album)}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: `image/${m[1]}`, upsert: false });
    if (error) throw new Error(error.message);
    return { path };
  },

  async deleteGalleryPhoto(p) {
    needs(p, ['path']);
    const w = await whoIs(p);
    const path = String(p.path);
    const album = path.startsWith('common/') ? 'common' : path.startsWith('shakha-') ? path.slice(7, path.indexOf('/')) : '';
    if (!album || path.includes('..')) throw new Error('Invalid photo.');
    if (!(await canManage(p, w, album))) throw new Error('You do not have permission to delete this photo.');
    const { error } = await sb.storage.from(BUCKET).remove([path]);
    if (error) throw new Error(error.message);
    return { path };
  },
};
