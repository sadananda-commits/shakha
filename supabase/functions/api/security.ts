// security.ts - forgot password, reset link, change password. Open to everyone; each action proves itself
// with an email link token or the current password.
import bcrypt from 'npm:bcryptjs@2.4.3';
import { sb, one, update, userByEmail } from './lib.ts';
import { sendMail, esc } from './mail.ts';
import { isSuperEmail, ensureSuperAdmin } from './super_core.ts';

const portalUrl = () => (Deno.env.get('PORTAL_URL') || 'https://shakha-gamma.vercel.app').replace(/\/+$/, '');
const LINK_HOURS = 1;

export function checkPassword(pw: unknown): string {
  const s = String(pw ?? '');
  if (s.length < 8) throw new Error('The new password must be at least 8 characters.');
  if (s.length > 100) throw new Error('The new password is too long (100 characters at most).');
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) throw new Error('The new password needs at least one letter and one number.');
  return s;
}

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const hashToken = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

/** Creates a one-hour, single-use link and emails it to the account's address. Throws if the email cannot be sent. */
export async function sendResetLink(u: any) {
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await sb.from('password_resets').select('id', { count: 'exact', head: true }).eq('user_id', u.user_id).gte('created_at', since);
  if ((count ?? 0) >= 3) throw new Error('Too many reset links were requested for this account. Please wait an hour.');

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const ins = await sb.from('password_resets').insert({
    user_id: u.user_id, token_hash: await hashToken(token), expires_at: new Date(Date.now() + LINK_HOURS * 3600_000).toISOString(),
  });
  if (ins.error) throw new Error(ins.error.message);

  const link = `${portalUrl()}/reset-password?token=${token}`;
  try {
    await sendMail(
      u.email, 'Reset your HSS Denmark portal password',
      `<p>Hello ${esc(u.full_name)},</p><p>Use the button below to choose a new password. The link works once and expires in ${LINK_HOURS} hour.</p>` +
      `<p><a href="${link}" style="padding:10px 18px;background:#F28C28;color:#16213E;text-decoration:none;border-radius:6px;font-weight:bold">Choose a new password</a></p>` +
      `<p>If you did not ask for this, you can ignore this email. Your password stays as it is.</p>`,
      `Hello ${u.full_name},\n\nChoose a new password: ${link}\n\nThe link works once and expires in ${LINK_HOURS} hour. If you did not ask for this, ignore this email.`);
  } catch (e) {
    await sb.from('password_resets').delete().eq('token_hash', await hashToken(token));
    throw e;
  }
}

export const actions: Record<string, (p: any) => Promise<any>> = {
  /** Always answers the same way, so nobody can use it to find out which emails have accounts. */
  async requestPasswordReset(p) {
    const generic = { message: 'If an account with this email exists, a password reset link has been sent. The link works for 1 hour.' };
    const email = String(p.email ?? '').trim();
    if (!email) throw new Error('Please enter your email address.');
    try {
      if (isSuperEmail(email)) await ensureSuperAdmin();
      const u = await userByEmail(email);
      if (u && u.account_status === 'Active') await sendResetLink(u);
    } catch (e) { console.log('Password reset request failed:', (e as Error).message); }
    return generic;
  },

  async resetPassword(p) {
    const token = String(p.token ?? '').trim();
    const pw = checkPassword(p.newPassword);
    if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('This reset link is not valid.');
    const { data } = await sb.from('password_resets').select('*').eq('token_hash', await hashToken(token)).limit(1);
    const r = data?.[0];
    if (!r || r.used_at || new Date(r.expires_at).getTime() < Date.now()) throw new Error('This reset link has expired or was already used. Please request a new one.');
    const u = await one('users', (q) => q.eq('user_id', r.user_id));
    if (!u || u.account_status !== 'Active') throw new Error('This account cannot sign in. Please contact the portal administrator.');

    // claim the link first, so two clicks cannot both succeed
    const claim = await sb.from('password_resets').update({ used_at: new Date().toISOString() }).eq('id', r.id).is('used_at', null).select('id');
    if (claim.error || !claim.data?.length) throw new Error('This reset link has expired or was already used. Please request a new one.');
    await update('users', 'user_id', u.user_id, { password_hash: await bcrypt.hash(pw, 10), must_change_password: false });
    await sb.from('password_resets').delete().eq('user_id', u.user_id).is('used_at', null);
    return { changed: true };
  },

  /** For a signed-in person: proves who they are with the current password. Also used for the first-sign-in change. */
  async changePassword(p) {
    const email = String(p.email ?? '').trim();
    if (!email || !p.currentPassword) throw new Error('Email and current password are required.');
    const pw = checkPassword(p.newPassword);
    const u = await userByEmail(email);
    if (!u || !u.password_hash || !(await bcrypt.compare(String(p.currentPassword), u.password_hash))) throw new Error('The current password is not correct.');
    if (u.account_status !== 'Active') throw new Error('This account cannot sign in. Please contact the portal administrator.');
    if (pw === String(p.currentPassword)) throw new Error('Choose a password that is different from the current one.');
    await update('users', 'user_id', u.user_id, { password_hash: await bcrypt.hash(pw, 10), must_change_password: false });
    return { changed: true };
  },
};
