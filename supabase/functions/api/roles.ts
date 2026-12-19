// Admin: find users and change their role (Participant / Shakha Coordinator / Admin).
import { sb, rows, one, update, requireAdmin, resetCache, needs, escLike } from './lib.ts';

const ROLES = ['Participant', 'Shakha Coordinator', 'Admin'];

export const roleActions: Record<string, (p: any) => Promise<any>> = {
  async searchUsers(p) {
    await requireAdmin(p.adminEmail);
    let qb = sb.from('users').select('user_id,full_name,email,shakha_id,account_status,role').order('full_name').limit(50);
    if (p.role && ROLES.includes(p.role)) qb = qb.eq('role', p.role);
    const text = String(p.query || '').replace(/[,()]/g, ' ').trim();
    if (text) { const s = escLike(text); qb = qb.or(`full_name.ilike.%${s}%,email.ilike.%${s}%`); }
    const { data, error } = await qb;
    if (error) throw new Error(error.message);
    const list = data || [];
    const links = list.length ? await rows('shakha_coordinators', (q) => q.in('user_id', list.map((u: any) => u.user_id))) : [];
    return list.map((u: any) => ({
      'User ID': u.user_id, 'Full Name': u.full_name, 'Email': u.email, 'Shakha ID': u.shakha_id,
      'Account Status': u.account_status, 'Role': u.role,
      'Coordinator Shakhas': links.filter((l: any) => l.user_id === u.user_id).map((l: any) => l.shakha_id),
    }));
  },

  async setUserRole(p) {
    const admin = await requireAdmin(p.adminEmail);
    needs(p, ['userId', 'role']);
    if (!ROLES.includes(p.role)) throw new Error('Invalid role.');
    const u = await one('users', (q) => q.eq('user_id', p.userId));
    if (!u) throw new Error('User not found.');
    if (u.role === 'Super Admin') throw new Error('The Super Admin account is fixed and cannot be changed.');
    if (p.role !== 'Participant' && u.account_status !== 'Active')
      throw new Error('Only Active accounts can be made Admin or Coordinator. Approve the account first.');
    if (String(u.email).toLowerCase() === String(admin['Email']).toLowerCase() && p.role !== 'Admin')
      throw new Error('You cannot remove your own Admin access.');

    let ids: string[] = Array.isArray(p.shakhaIds) ? p.shakhaIds : String(p.shakhaIds || '').split(',');
    ids = ids.map((s) => String(s).trim()).filter(Boolean);
    if (p.role === 'Shakha Coordinator') {
      if (!ids.length) throw new Error('Choose at least one Shakha for a coordinator.');
      const valid = await rows('shakhas', (q) => q.in('shakha_id', ids), 'shakha_id');
      if (valid.length !== ids.length) throw new Error('One or more Shakhas were not found.');
    }
    await update('users', 'user_id', u.user_id, { role: p.role });
    const del = await sb.from('shakha_coordinators').delete().eq('user_id', u.user_id);
    if (del.error) throw new Error(del.error.message);
    if (p.role === 'Shakha Coordinator') {
      const ins = await sb.from('shakha_coordinators').insert(ids.map((s) => ({ shakha_id: s, user_id: u.user_id })));
      if (ins.error) throw new Error(ins.error.message);
    }
    resetCache();
    return { userId: u.user_id, role: p.role, shakhaIds: p.role === 'Shakha Coordinator' ? ids : [] };
  },
};