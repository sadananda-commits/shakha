// links.ts - Useful Links: everyone can read, coordinators and admins can add, edit and remove.
// Uses the existing utility_links table. Removed links are marked Inactive, like other removals in the portal.
import { sb, rows, one, insert, update } from './lib.ts';
import { identify } from './access.ts';
import { clip, cleanUrl } from './links_rules.ts';

/** Admin, or a coordinator with at least one Shakha. Anyone else (including visitors) may only read. */
async function canManage(p: any, strict: boolean): Promise<boolean> {
  try {
    if (!p?.userId && !p?.adminEmail) throw new Error('Please sign in.');
    const who = await identify(p);
    return who.admin || who.coordShakhas.length > 0;
  } catch (e) {
    if (strict) throw e;
    return false;
  }
}

const shape = (r: any) => ({
  id: r.link_id, title: String(r.title || ''), description: String(r.description || ''),
  url: String(r.url || ''), category: String(r.category || '') || 'General', displayOrder: Number(r.display_order || 0),
});

export const actions: Record<string, (p: any) => Promise<any>> = {
  async getUsefulLinks(p) {
    const list = await rows('utility_links', (q) => q.eq('active_status', 'Active'));
    return {
      links: list.filter((r) => String(r.url || '').trim()).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)).map(shape),
      canManage: await canManage(p, false),
    };
  },

  async saveUsefulLink(p) {
    if (!(await canManage(p, true))) throw new Error('Only coordinators and admins can manage links.');
    const title = clip(p.title, 120); if (!title) throw new Error('Please enter a title.');
    const fields = { title, url: cleanUrl(p.url), category: clip(p.category, 60) || 'General', description: clip(p.description, 300) || null };

    if (p.linkId) {
      const row = await one('utility_links', (q) => q.eq('link_id', p.linkId).eq('active_status', 'Active'));
      if (!row) throw new Error('This link no longer exists. Reload the page.');
      await update('utility_links', 'link_id', p.linkId, fields);
      return shape({ ...row, ...fields });
    }
    const all = await rows('utility_links', undefined, 'display_order');
    const next = all.reduce((m, r) => Math.max(m, Number(r.display_order || 0)), 0) + 1;
    return shape(await insert('utility_links', { ...fields, display_order: next, active_status: 'Active' }));
  },

  async deleteUsefulLink(p) {
    if (!(await canManage(p, true))) throw new Error('Only coordinators and admins can manage links.');
    if (!p.linkId) throw new Error('linkId is required.');
    const row = await one('utility_links', (q) => q.eq('link_id', p.linkId));
    if (!row) throw new Error('Link not found.');
    await update('utility_links', 'link_id', p.linkId, { active_status: 'Inactive' });
    return { linkId: p.linkId, removed: true };
  },
};
