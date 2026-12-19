// super_core.ts - the fixed Super Admin account and the check every Super Admin action starts with.
import bcrypt from 'npm:bcryptjs@2.4.3';
import { sb, one, insert, update, userByEmail, todayIso } from './lib.ts';
import { verifySession } from './session.ts';

export const SUPER_ADMIN_EMAIL = 'khel.hss@gmail.com';
const DEFAULT_PASSWORD = '112233';   // works once: the account must choose a new password at first sign-in

export const isSuperEmail = (e: unknown) => String(e ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
export const isAdminRole = (role: unknown) => role === 'Admin' || role === 'Super Admin';

/** Creates the Super Admin account on first use, or restores its role and status if they were changed. */
export async function ensureSuperAdmin() {
  const u = await userByEmail(SUPER_ADMIN_EMAIL);
  if (u) {
    if (u.role !== 'Super Admin' || u.account_status !== 'Active')
      await update('users', 'user_id', u.user_id, { role: 'Super Admin', account_status: 'Active' });
    return;
  }
  const row = {
    full_name: 'Super Admin', email: SUPER_ADMIN_EMAIL, phone: '', registration_date: todayIso(), account_status: 'Active',
    address: '', country: '', emergency_contact: '', gdpr_consent: 'Yes', consent_date: todayIso(), role: 'Super Admin',
    password_hash: await bcrypt.hash(DEFAULT_PASSWORD, 10), must_change_password: true,
  };
  try { await insert('users', row); }
  catch {
    // some installs require a Shakha on every user: retry with the first one
    const { data } = await sb.from('shakhas').select('shakha_id').order('shakha_id').limit(1);
    await insert('users', { ...row, shakha_id: data?.[0]?.shakha_id ?? null });
  }
}

/** Every Super Admin action starts here: a valid signed token AND the Super Admin account in the database. */
export async function requireSuperAdmin(p: any, opts: { allowMustChange?: boolean } = {}) {
  const userId = await verifySession(p?.sessionToken);
  const u = await one('users', (q) => q.eq('user_id', userId));
  if (!u || u.role !== 'Super Admin' || !isSuperEmail(u.email) || u.account_status !== 'Active')
    throw new Error('Super Admin access required.');
  if (u.must_change_password && !opts.allowMustChange) throw new Error('Please set a new password first.');
  return u;
}
