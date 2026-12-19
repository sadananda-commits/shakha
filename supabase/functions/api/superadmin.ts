// superadmin.ts - actions only the Super Admin can use. Every one starts with requireSuperAdmin (signed token).
import bcrypt from 'npm:bcryptjs@2.4.3';
import { sb, rows, one, update, escLike, resetCache } from './lib.ts';
import { sendMail, esc } from './mail.ts';
import { requireSuperAdmin, isSuperEmail } from './super_core.ts';
import { checkPassword, sendResetLink } from './security.ts';
import { roleActions } from './roles.ts';

const STATUSES = ['Pending', 'Active', 'Rejected', 'Inactive', 'Disabled'];
const ROLE_FILTER = ['Participant', 'Shakha Coordinator', 'Admin', 'Super Admin'];

async function target(userId: unknown) {
  const u = userId ? await one('users', (q) => q.eq('user_id', String(userId))) : null;
  if (!u) throw new Error('User not found.');
  if (u.role === 'Super Admin' || isSuperEmail(u.email)) throw new Error('The Super Admin account is fixed and cannot be changed here. Use "My password" for your own password.');
  return u;
}

export const actions: Record<string, (p: any) => Promise<any>> = {
  async saListUsers(p) {
    await requireSuperAdmin(p);
    let qb = sb.from('users').select('user_id,full_name,email,shakha_id,account_status,role,last_login,registration_date,must_change_password').order('full_name').limit(100);
    if (STATUSES.includes(p.status)) qb = qb.eq('account_status', p.status);
    if (ROLE_FILTER.includes(p.role)) qb = qb.eq('role', p.role);
    const text = String(p.query || '').replace(/[,()]/g, ' ').trim();
    if (text) { const s = escLike(text); qb = qb.or(`full_name.ilike.%${s}%,email.ilike.%${s}%`); }
    const { data, error } = await qb;
    if (error) throw new Error(error.message);
    const list = data || [];
    const links = list.length ? await rows('shakha_coordinators', (q) => q.in('user_id', list.map((u: any) => u.user_id))) : [];
    const pending = await sb.from('users').select('user_id', { count: 'exact', head: true }).eq('account_status', 'Pending');
    return {
      pendingCount: pending.count ?? 0,
      users: list.map((u: any) => ({
        userId: u.user_id, fullName: u.full_name, email: u.email, shakhaId: u.shakha_id, status: u.account_status, role: u.role,
        lastLogin: u.last_login, registeredOn: u.registration_date, mustChangePassword: !!u.must_change_password,
        coordinatorShakhas: links.filter((l: any) => l.user_id === u.user_id).map((l: any) => l.shakha_id),
        isSuperAdmin: u.role === 'Super Admin',
      })),
    };
  },

  /** Allocate or change a role (Participant, Shakha Coordinator, Admin). Same rules as the Admin screen. */
  async saSetUserRole(p) {
    const me = await requireSuperAdmin(p);
    await target(p.userId);
    return roleActions.setUserRole({ ...p, adminEmail: me.email });
  },

  /** Disable or re-enable an account. A disabled user cannot sign in, and their open sessions stop working. */
  async saSetUserStatus(p) {
    await requireSuperAdmin(p);
    const u = await target(p.userId);
    const status = String(p.status);
    if (status !== 'Active' && status !== 'Disabled') throw new Error('Status must be Active or Disabled.');
    if (u.account_status === 'Pending' || u.account_status === 'Rejected') throw new Error('This registration has not been approved. Approve or reject it instead.');
    await update('users', 'user_id', u.user_id, { account_status: status });
    if (status === 'Disabled') await sb.from('password_resets').delete().eq('user_id', u.user_id);
    resetCache();
    return { userId: u.user_id, status };
  },

  /** mode "link": email a reset link to the user. mode "set": set a temporary password; the user must change it at next sign-in. */
  async saResetPassword(p) {
    await requireSuperAdmin(p);
    const u = await target(p.userId);
    if (u.account_status === 'Disabled') throw new Error('Enable this account first.');
    if (u.account_status !== 'Active') throw new Error('Only approved accounts can have their password reset.');
    if (p.mode === 'link') {
      await sendResetLink(u);
      return { sent: true, email: u.email };
    }
    if (p.mode === 'set') {
      const pw = checkPassword(p.newPassword);
      await update('users', 'user_id', u.user_id, { password_hash: await bcrypt.hash(pw, 10), must_change_password: true });
      await sb.from('password_resets').delete().eq('user_id', u.user_id);
      return { set: true };
    }
    throw new Error('Choose "link" or "set".');
  },

  /** Approve or reject a new registration from the portal (the email links keep working too). */
  async saDecideRegistration(p) {
    await requireSuperAdmin(p);
    const u = await target(p.userId);
    if (u.account_status !== 'Pending') throw new Error(`${u.full_name} is already ${u.account_status}.`);
    const approve = p.decision === 'approve';
    if (!approve && p.decision !== 'reject') throw new Error('Choose approve or reject.');
    await update('users', 'user_id', u.user_id, { account_status: approve ? 'Active' : 'Rejected', approval_token: null });
    if (approve) {
      try { await sendMail(u.email, 'Your HSS Denmark portal account is approved', `<p>Hello ${esc(u.full_name)},</p><p>Your registration has been approved. You can now log in to the portal.</p>`, `Hello ${u.full_name},\n\nYour registration has been approved. You can now log in to the portal.`); } catch { /* optional */ }
    }
    return { userId: u.user_id, status: approve ? 'Active' : 'Rejected' };
  },
};
