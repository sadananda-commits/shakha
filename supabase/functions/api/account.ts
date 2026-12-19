// Accounts, approval, participants, attendance (RSVP).
import bcrypt from 'npm:bcryptjs@2.4.3';
import {
  sb, rows, one, insert, update, remove, S, SL, D, getShakha, userByEmail, userSheet, userSheetFull, participantSheet, participantSheets,
  scheduleSheet, calculateAge, todayIso, nowTs, needs, isTrue, asArray, withShakha,
} from './lib.ts';
import { nextScheduleRow, publicActions, pick } from './public.ts';
import { sendMail, esc } from './mail.ts';
import { signSession } from './session.ts';
import { isSuperEmail, ensureSuperAdmin, isAdminRole } from './super_core.ts';

export { sendMail };

/** Same person = same name (ignoring case, extra spaces and accents) and same date of birth. */
const normName = (s: any) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Refuses a participant who already exists on the platform, whether registered as an account holder
 * (Self) or added as a family member. Removed (Inactive) people and participants of rejected accounts
 * do not count. excludeId lets an edit keep its own row.
 */
async function assertNotDuplicate(name: any, dob: any, excludeId?: string) {
  const day = String(dob ?? '').slice(0, 10);
  const same = (await rows('participants', (q) => q.eq('date_of_birth', day).eq('active_status', 'Active')))
    .filter((r) => r.participant_id !== excludeId && normName(r.participant_name) === normName(name));
  if (!same.length) return;
  const owners = await rows('users', (q) => q.in('user_id', same.map((r) => r.primary_user_id)), 'user_id,account_status');
  const live = same.filter((r) => { const o = owners.find((u) => u.user_id === r.primary_user_id); return !o || o.account_status !== 'Rejected'; });
  if (!live.length) return;
  throw new Error(
    `${String(name).trim()} (date of birth ${day}) already exists on the platform` +
    (live[0].participant_kind === 'Family' ? ' as a family member of another account.' : ' as a registered participant.') +
    ' If this is a mistake, the existing entry must be removed first.');
}

const APPROVER_EMAIL = Deno.env.get('APPROVER_EMAIL') || 'khel.hss@gmail.com';
async function sendApprovalEmail(userId: string, token: string, p: any, shakha: any) {
  const base = Deno.env.get('SUPABASE_URL') + '/functions/v1/api';
  const q = '?userId=' + encodeURIComponent(userId) + '&token=' + encodeURIComponent(token);
  const approve = base + q + '&action=approveRegistration', reject = base + q + '&action=rejectRegistration';
  const row = (k: string, v: any) => `<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`;
  const html = '<p>A new registration is waiting for approval on the HSS Denmark portal.</p><table cellpadding="4">' +
    row('Name', p.fullName) + row('Email', p.email) + row('Phone', p.phone) + row('Shakha', shakha['Shakha Name']) +
    row('Date of birth', p.dateOfBirth) + row('Gender', p.gender) + row('User ID', userId) + '</table><p>' +
    `<a href="${approve}" style="padding:10px 18px;background:#2e7d32;color:#fff;text-decoration:none;border-radius:4px">Approve</a> &nbsp; ` +
    `<a href="${reject}" style="padding:10px 18px;background:#c62828;color:#fff;text-decoration:none;border-radius:4px">Reject</a></p>`;
  await sendMail(APPROVER_EMAIL, `New HSS portal registration: ${p.fullName} (${shakha['Shakha Name']})`, html,
    `New registration: ${p.fullName} (${p.email}).\nApprove: ${approve}\nReject: ${reject}`);
}

async function decideRegistration(p: any, newStatus: 'Active' | 'Rejected') {
  const text = (t: string) => ({ __text: t });
  try {
    if (!p.userId || !p.token) return text('Invalid link: this link is incomplete.');
    const u = await one('users', (q) => q.eq('user_id', p.userId));
    if (!u) return text('Not found: this registration could not be found.');
    if (u.account_status !== 'Pending') return text(`Already processed: ${u.full_name} is already ${u.account_status}.`);
    if (!u.approval_token || u.approval_token !== String(p.token)) return text('Invalid link: this approval link is not valid.');
    await update('users', 'user_id', u.user_id, { account_status: newStatus, approval_token: null });
    if (newStatus === 'Active') {
      try { await sendMail(u.email, 'Your HSS Denmark portal account is approved', `<p>Hello ${esc(u.full_name)},</p><p>Your registration has been approved. You can now log in to the portal.</p>`, `Hello ${u.full_name},\n\nYour registration has been approved. You can now log in to the portal.`); } catch { /* optional */ }
      return text(`Approved: ${u.full_name} can now log in.`);
    }
    return text(`Rejected: ${u.full_name}'s registration was rejected.`);
  } catch (e) { return text('Error: ' + ((e as Error).message || String(e))); }
}

function statusError(status: string) {
  if (status === 'Pending') return 'Your registration request is under review. You will be able to log in once it has been approved.';
  if (status === 'Rejected') return 'Your registration request was not approved. Please contact your Shakha coordinator.';
  if (status === 'Disabled') return 'This account has been disabled. Please contact the portal administrator.';
  return 'This account is not active. Contact your Shakha coordinator.';
}

/**
 * What a successful sign-in returns. An account marked "must change password" gets no last-login stamp and no
 * session token yet; the page asks for a new password first. Only the Super Admin gets a signed token.
 */
async function signInResult(u: any) {
  const mustChange = !!u.must_change_password;
  if (!mustChange) await update('users', 'user_id', u.user_id, { last_login: nowTs() });
  const out: any = { ...(await userSheetFull({ ...u, last_login: nowTs() })), mustChangePassword: mustChange };
  if (u.role === 'Super Admin' && !mustChange) out.sessionToken = await signSession(u.user_id);
  return out;
}

export const accountActions: Record<string, (p: any) => Promise<any>> = {
  async registerUser(p) {
    needs(p, ['fullName', 'email', 'phone', 'password', 'shakhaId', 'dateOfBirth', 'gender']);
    if (!isTrue(p.gdprConsent)) throw new Error('GDPR consent is required to create an account.');
    const existing = await userByEmail(p.email);
    if (existing) {
      if (existing.account_status === 'Pending') throw new Error('A registration request for this email is already under review.');
      throw new Error('An account with this email already exists.');
    }
    const shakha = await getShakha(p.shakhaId);
    if (!shakha) throw new Error('Invalid Shakha selected.');
    await assertNotDuplicate(p.fullName, p.dateOfBirth);
    const age = calculateAge(p.dateOfBirth);
    const token = crypto.randomUUID();
    const today = todayIso();

    const user = await insert('users', {
      full_name: p.fullName, email: String(p.email).trim(), phone: p.phone, shakha_id: shakha['Shakha ID'], registration_date: today,
      account_status: 'Pending', approval_token: token, address: p.address || '', country: p.country || '', emergency_contact: p.emergencyContact || '',
      gdpr_consent: 'Yes', consent_date: today, role: 'Participant', password_hash: await bcrypt.hash(String(p.password), 10),
    });
    try {
      await insert('participants', {
        primary_user_id: user.user_id, participant_name: p.fullName, age, date_of_birth: String(p.dateOfBirth).slice(0, 10), participant_kind: 'Primary',
        relationship: 'Self', gender: p.gender, shakha_id: shakha['Shakha ID'], active_status: 'Active', created_date: today,
        address: p.address || '', phone: p.phone || '', email: p.email || '', emergency_contact: p.emergencyContact || '', gdpr_consent: 'Yes', consent_date: today,
      });
    } catch (e) { await remove('users', 'user_id', user.user_id); throw e; }   // no half-created accounts

    let emailSent = true;
    try { await sendApprovalEmail(user.user_id, token, p, shakha); } catch (e) { emailSent = false; console.log('Approval email failed for', user.user_id, (e as Error).message); }
    return {
      userId: user.user_id, shakhaId: shakha['Shakha ID'], shakhaName: shakha['Shakha Name'], pendingApproval: true,
      message: 'Thank you for registering. Your request is under review; you will be able to log in once it is approved.', approvalEmailSent: emailSent,
    };
  },

  async login(p) {
    if (!p.email || !p.password) throw new Error('Email and password are required.');
    if (isSuperEmail(p.email)) await ensureSuperAdmin();
    const u = await userByEmail(p.email);
    if (!u || !u.password_hash || !(await bcrypt.compare(String(p.password), u.password_hash))) throw new Error('Invalid email or password.');
    if (u.account_status !== 'Active') throw new Error(statusError(u.account_status));
    return signInResult(u);
  },
  async adminLogin(p) {
    if (!p.email || !p.password) throw new Error('Email and password are required.');
    if (isSuperEmail(p.email)) await ensureSuperAdmin();
    const u = await userByEmail(p.email);
    if (!u || !isAdminRole(u.role)) throw new Error('Invalid email or password.');
    if (!u.password_hash || !(await bcrypt.compare(String(p.password), u.password_hash))) throw new Error('Invalid email or password.');
    if (u.account_status !== 'Active') throw new Error(u.account_status === 'Disabled' ? statusError('Disabled') : 'This admin account is not active.');
    return signInResult(u);
  },
  approveRegistration: (p) => decideRegistration(p, 'Active'),
  rejectRegistration: (p) => decideRegistration(p, 'Rejected'),

  async updateProfile(p) {
    if (!p.userId) throw new Error('userId is required.');
    const u = await one('users', (q) => q.eq('user_id', p.userId));
    if (!u) throw new Error('User not found.');
    const map: any = { fullName: 'Full Name', phone: 'Phone', address: 'Address', country: 'Country', emergencyContact: 'Emergency Contact' };
    const patch: any = {};
    for (const k of Object.keys(map)) if (p[k] !== undefined) patch[map[k]] = p[k];
    await update('users', 'user_id', p.userId, D('users', patch));
    if (patch['Full Name']) {
      const self = await one('participants', (q) => q.eq('primary_user_id', p.userId).eq('relationship', 'Self'));
      if (self) await assertNotDuplicate(patch['Full Name'], self.date_of_birth, self.participant_id);
      if (self) await update('participants', 'participant_id', self.participant_id, { participant_name: patch['Full Name'] });
    }
    return { userId: p.userId, updated: true };
  },

  async getMyDashboard(p) {
    if (!p.userId) throw new Error('userId is required.');
    const u = await one('users', (q) => q.eq('user_id', p.userId));
    if (!u) throw new Error('User not found.');
    const [shakha, next, participants] = await Promise.all([getShakha(u.shakha_id), nextScheduleRow(u.shakha_id), accountActions.getMyParticipants({ userId: p.userId })]);
    let attendance: any[] = [], scheduleActivities: any[] = [];
    if (next) {
      [attendance, scheduleActivities] = await Promise.all([
        accountActions.getAttendanceForSchedule({ scheduleId: next.schedule_id, userId: p.userId }),
        publicActions.getScheduleActivities({ scheduleId: next.schedule_id }),
      ]);
    }
    return {
      user: await userSheetFull(u), shakha, nextSchedule: next ? await scheduleSheet(next) : null, scheduleActivities, participants, attendance,
      isCoordinator: u.role === 'Shakha Coordinator', isAdmin: isAdminRole(u.role), isSuperAdmin: u.role === 'Super Admin',
    };
  },

  // ---- participants
  async getMyParticipants(p) {
    if (!p.userId) throw new Error('userId is required.');
    return participantSheets(await rows('participants', (q) => q.eq('primary_user_id', p.userId).eq('active_status', 'Active').order('participant_id')));
  },
  async addParticipant(p) {
    needs(p, ['userId', 'name', 'relationship', 'dateOfBirth', 'gender']);
    if (!isTrue(p.gdprConsent)) throw new Error('GDPR consent is required to add a participant.');
    const user = await one('users', (q) => q.eq('user_id', p.userId));
    if (!user) throw new Error('User not found.');
    const shakha = await getShakha(p.shakhaId || user.shakha_id);
    if (!shakha) throw new Error('Invalid Shakha.');
    await assertNotDuplicate(p.name, p.dateOfBirth);
    const today = todayIso();
    const row = await insert('participants', {
      primary_user_id: p.userId, participant_name: p.name, age: calculateAge(p.dateOfBirth), date_of_birth: String(p.dateOfBirth).slice(0, 10),
      participant_kind: 'Family', relationship: p.relationship, gender: p.gender, shakha_id: shakha['Shakha ID'], active_status: 'Active', created_date: today,
      address: p.address || user.address || '', phone: p.phone || '', email: p.email || '', emergency_contact: p.emergencyContact || user.emergency_contact || '',
      gdpr_consent: 'Yes', consent_date: today,
    });
    return participantSheet(row);
  },
  async updateParticipant(p) {
    if (!p.participantId) throw new Error('participantId is required.');
    const row = await one('participants', (q) => q.eq('participant_id', p.participantId));
    if (!row) throw new Error('Participant not found.');
    const map: any = { name: 'Participant Name', dateOfBirth: 'Date of Birth', relationship: 'Relationship', gender: 'Gender', address: 'Address', phone: 'Phone', email: 'Email', emergencyContact: 'Emergency Contact' };
    const patch: any = {};
    for (const k of Object.keys(map)) if (p[k] !== undefined) patch[map[k]] = p[k];
    if (p.name !== undefined || p.dateOfBirth !== undefined)
      await assertNotDuplicate(p.name ?? row.participant_name, p.dateOfBirth ?? row.date_of_birth, row.participant_id);
    const db = D('participants', patch);
    if (p.dateOfBirth !== undefined) db.age = calculateAge(p.dateOfBirth);
    await update('participants', 'participant_id', p.participantId, db);
    return { participantId: p.participantId, updated: true };
  },
  async removeParticipant(p) {
    needs(p, ['userId', 'participantId']);
    const row = await one('participants', (q) => q.eq('participant_id', p.participantId));
    if (!row) throw new Error('Participant not found.');
    if (row.primary_user_id !== p.userId) throw new Error('You can only remove members of your own family.');
    if (row.relationship === 'Self') throw new Error('You cannot remove yourself. Ask an admin to close your account.');
    await update('participants', 'participant_id', p.participantId, { active_status: 'Inactive' });
    return { participantId: p.participantId, removed: true };
  },

  // ---- attendance (RSVP)
  async submitAttendance(p) {
    if (!p.scheduleId) throw new Error('scheduleId is required.');
    const responses = asArray(p.responses, 'responses');
    if (!responses.length) throw new Error('responses array is required.');
    const schedule = await one('shakha_schedule', (q) => q.eq('schedule_id', p.scheduleId));
    if (!schedule) throw new Error('Schedule entry not found.');
    const valid = ['Yes', 'No', 'Not Sure', 'No Response'];
    const out: any[] = [];
    for (const r of responses) {
      if (!valid.includes(r.response)) throw new Error('Invalid attendance response: ' + r.response);
      const part = await one('participants', (q) => q.eq('participant_id', r.participantId));
      if (!part) throw new Error('Participant not found: ' + r.participantId);
      const existing = await one('attendance', (q) => q.eq('schedule_id', p.scheduleId).eq('participant_id', r.participantId));
      const ts = nowTs();
      if (existing) {
        await update('attendance', 'attendance_id', existing.attendance_id, { attendance_response: r.response, last_updated: ts });
        out.push({ attendanceId: existing.attendance_id, participantId: r.participantId, response: r.response, updated: true });
      } else {
        const row = await insert('attendance', { schedule_id: p.scheduleId, participant_id: r.participantId, primary_user_id: p.userId || part.primary_user_id,
          attendance_response: r.response, response_at: ts, last_updated: ts });
        out.push({ attendanceId: row.attendance_id, participantId: r.participantId, response: r.response, updated: false });
      }
    }
    return out;
  },
  async getAttendanceForSchedule(p) {
    if (!p.scheduleId) throw new Error('scheduleId is required.');
    const list = await rows('attendance', (q) => {
      q = q.eq('schedule_id', p.scheduleId).order('attendance_id');
      return p.userId ? q.eq('primary_user_id', p.userId) : q;
    }, '*, shakha_schedule(shakha_id,date), participants(participant_name)');
    return Promise.all(list.map(attendanceSheet));
  },
};

export async function attendanceSheet(r: any) {
  const o = S('attendance', r);
  o['Shakha ID'] = r.shakha_schedule?.shakha_id ?? ''; o['Shakha Date'] = r.shakha_schedule?.date ?? ''; o['Participant Name'] = r.participants?.participant_name ?? '';
  return withShakha(o, r.shakha_schedule?.shakha_id, false);
}
