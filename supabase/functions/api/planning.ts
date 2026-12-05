// supabase/functions/api/planning.ts
// Session frequency, auto-generated placeholders, cancellation, and Admin Shakha cards.
// Register in index.ts (see IMPLEMENTATION_NOTES.md). Needs migration 003_schedule_frequency.sql.
import { sb as db, needs, requireAdmin, requireCoordinatorOrAdmin } from './lib.ts';

const HORIZON = 10;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FREQ_LABEL: Record<number, string> = { 1: 'Weekly', 2: 'Biweekly' };

// ---------- date helpers (all plain 'YYYY-MM-DD' strings, UTC maths, Copenhagen "today") ----------
const todayCph = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen' }).format(new Date());
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => iso(ms(d) + n * DAY_MS);
const weekdayOf = (d: string) => WEEKDAYS[new Date(ms(d)).getUTCDay()];
const nextWeekday = (from: string, weekday: string) =>
  addDays(from, (WEEKDAYS.indexOf(weekday) - new Date(ms(from)).getUTCDay() + 7) % 7);
const hhmm = (t?: string | null) => (t ? String(t).slice(0, 5) : '');
const chk = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); };
const freqLabel = (w: number) => FREQ_LABEL[w] ?? `Every ${w} weeks`;

/** The next `count` session dates of a Shakha's pattern, starting from today. */
export function planDates(sh: any, today = todayCph(), count = HORIZON): string[] {
  if (!WEEKDAYS.includes(sh.day_of_week)) return [];
  const stepDays = 7 * (sh.frequency_weeks || 1);
  let first: string;
  if (sh.schedule_anchor_date) {
    const a = ms(sh.schedule_anchor_date), t = ms(today);
    first = a >= t ? sh.schedule_anchor_date
                   : iso(a + Math.ceil((t - a) / (stepDays * DAY_MS)) * stepDays * DAY_MS);
  } else {
    first = nextWeekday(today, sh.day_of_week);
  }
  return Array.from({ length: count }, (_, i) => addDays(first, i * stepDays));
}

const isActive = (sh: any) => String(sh.active_status ?? 'Active').toLowerCase() !== 'inactive';

// ---------- placeholder generation ----------
/** Make sure every given Shakha has a session row for each of its next 10 pattern dates. */
async function ensureForShakhas(shakhas: any[]) {
  const active = shakhas.filter(isActive);
  if (!active.length) return;
  const today = todayCph();
  const ids = active.map((s) => s.shakha_id);
  const ex = await db.from('shakha_schedule').select('shakha_id,date').in('shakha_id', ids).gte('date', today);
  chk(ex);
  const have = new Set((ex.data ?? []).map((r: any) => `${r.shakha_id}|${r.date}`));
  const rows: any[] = [];
  for (const sh of active) {
    for (const d of planDates(sh, today)) {
      if (have.has(`${sh.shakha_id}|${d}`)) continue;
      rows.push({
        shakha_id: sh.shakha_id, date: d, day: weekdayOf(d),
        start_time: sh.start_time, end_time: sh.end_time,
        location: sh.venue || sh.address || null,
        status: 'Scheduled', publish_status: 'Draft', generated: true,
      });
    }
  }
  if (rows.length) {
    // ignoreDuplicates protects against two requests generating at the same moment
    chk(await db.from('shakha_schedule').upsert(rows, { onConflict: 'shakha_id,date', ignoreDuplicates: true }));
  }
}

/** After a pattern change: drop untouched future auto-placeholders that no longer fit, then refill. */
async function applyScheduleChange(shakhaId: string) {
  const r = await db.from('shakhas').select('*').eq('shakha_id', shakhaId).single();
  chk(r);
  const sh = r.data;
  const today = todayCph();
  const keep = new Set(planDates(sh, today));

  const old = await db.from('shakha_schedule').select('schedule_id,date')
    .eq('shakha_id', shakhaId).eq('generated', true).eq('publish_status', 'Draft')
    .neq('status', 'Cancelled').gte('date', today);
  chk(old);
  const stale = (old.data ?? []).filter((x: any) => !keep.has(x.date)).map((x: any) => x.schedule_id);
  if (stale.length) {
    const [a, b] = await Promise.all([
      db.from('schedule_activities').select('schedule_id').in('schedule_id', stale),
      db.from('attendance').select('schedule_id').in('schedule_id', stale),
    ]);
    const used = new Set([...(a.data ?? []), ...(b.data ?? [])].map((x: any) => x.schedule_id));
    const del = stale.filter((id: string) => !used.has(id));
    if (del.length) chk(await db.from('shakha_schedule').delete().in('schedule_id', del));
  }
  // keep untouched placeholders in step with the Shakha's default time and venue
  chk(await db.from('shakha_schedule')
    .update({ start_time: sh.start_time, end_time: sh.end_time, location: sh.venue || sh.address || null })
    .eq('shakha_id', shakhaId).eq('generated', true).eq('publish_status', 'Draft')
    .neq('status', 'Cancelled').gte('date', today));
  await ensureForShakhas([sh]);
}

/** Start date that fixes which weeks are "on" weeks. Weekly needs none. */
async function resolveAnchor(shakhaId: string | undefined, day: string, weeks: number, input?: string | null) {
  if (weeks === 1) return null;
  if (input) {
    if (weekdayOf(input) !== day) throw new Error(`The start date must be a ${day}`);
    return input;
  }
  const today = todayCph();
  if (shakhaId) {
    const n = await db.from('shakha_schedule').select('date').eq('shakha_id', shakhaId)
      .gte('date', today).neq('status', 'Cancelled').order('date').limit(1);
    const d = n.data?.[0]?.date;
    if (d && weekdayOf(d) === day) return d;      // continue from the existing next session
  }
  return nextWeekday(today, day);
}

// ---------- shaping ----------
const shapeSession = (r: any) => ({
  scheduleId: r.schedule_id, date: r.date, day: r.day || weekdayOf(r.date),
  startTime: hhmm(r.start_time), endTime: hhmm(r.end_time), location: r.location ?? '',
  status: r.status ?? 'Scheduled', cancelReason: r.cancel_reason ?? '', published: r.publish_status === 'Published',
});

async function upcomingFor(sh: any) {
  const plan = planDates(sh);
  if (!plan.length) return [];
  const r = await db.from('shakha_schedule').select('*').eq('shakha_id', sh.shakha_id)
    .gte('date', plan[0]).lte('date', plan[plan.length - 1]).order('date');
  chk(r);
  return (r.data ?? []).map(shapeSession);
}

/** Cards for the Admin dashboard: Shakha details, Pramukhs, coordinators, frequency, next 10 sessions. */
async function loadCards(onlyId?: string) {
  let q = db.from('shakhas').select('*').order('shakha_name');
  if (onlyId) q = q.eq('shakha_id', onlyId);
  const sr = await q; chk(sr);
  const shakhas = sr.data ?? [];
  if (!shakhas.length) return [];
  await ensureForShakhas(shakhas);

  const ids = shakhas.map((s: any) => s.shakha_id);
  const today = todayCph();
  const [lead, coord, sched] = await Promise.all([
    db.from('shakha_leaders').select('*').in('shakha_id', ids).order('display_order'),
    db.from('shakha_coordinators').select('shakha_id,user_id').in('shakha_id', ids),
    db.from('shakha_schedule').select('*').in('shakha_id', ids).gte('date', today)
      .lte('date', addDays(today, 7 * 8 * HORIZON)).order('date'),
  ]);
  chk(lead); chk(coord); chk(sched);
  const uids = [...new Set((coord.data ?? []).map((c: any) => c.user_id))];
  const ur = uids.length ? await db.from('users').select('user_id,full_name,email').in('user_id', uids) : { data: [], error: null };
  chk(ur as any);
  const uMap = new Map((ur.data ?? []).map((u: any) => [u.user_id, u]));

  return shakhas.map((s: any) => {
    const plan = planDates(s);
    const lo = plan[0], hi = plan[plan.length - 1];
    const w = s.frequency_weeks || 1;
    return {
      shakhaId: s.shakha_id, name: s.shakha_name ?? '', area: s.area ?? '', city: s.city ?? '', address: s.address ?? '',
      venue: s.venue ?? '', locationType: s.location_type ?? '', hallRoomDetails: s.hall_room_details ?? '',
      mapLink: s.map_link ?? '', dayOfWeek: s.day_of_week ?? '', startTime: hhmm(s.start_time), endTime: hhmm(s.end_time),
      coordinatorName: s.coordinator_name ?? '', coordinatorContact: s.coordinator_contact ?? '',
      activeStatus: s.active_status ?? 'Active',
      frequencyWeeks: w, frequencyLabel: freqLabel(w), anchorDate: s.schedule_anchor_date ?? '',
      coordinators: (coord.data ?? []).filter((c: any) => c.shakha_id === s.shakha_id).map((c: any) => {
        const u: any = uMap.get(c.user_id) ?? {};
        return { userId: c.user_id, name: u.full_name ?? '', email: u.email ?? '' };
      }),
      leaders: (lead.data ?? [])
        .filter((l: any) => l.shakha_id === s.shakha_id && String(l.active_status ?? 'Active').toLowerCase() !== 'inactive')
        .map((l: any) => ({
        leaderId: l.leader_id, role: l.role ?? '', name: l.name ?? '', contact: l.contact ?? '',
      })),
      upcoming: (sched.data ?? []).filter((r: any) => r.shakha_id === s.shakha_id && lo && r.date >= lo && r.date <= hi)
        .map(shapeSession),
    };
  });
}

async function syncLeaders(shakhaId: string, leaders: any[]) {
  const ex = await db.from('shakha_leaders').select('leader_id').eq('shakha_id', shakhaId); chk(ex);
  const keep = new Set(leaders.filter((l) => l.leaderId).map((l) => l.leaderId));
  // Removed Pramukhs are marked Inactive (history kept), like other removals in the portal.
  const drop = (ex.data ?? []).map((r: any) => r.leader_id).filter((id: string) => !keep.has(id));
  if (drop.length) chk(await db.from('shakha_leaders').update({ active_status: 'Inactive' }).in('leader_id', drop));
  let order = 0;
  for (const l of leaders) {
    if (!String(l.name ?? '').trim()) continue;
    const row = { shakha_id: shakhaId, role: String(l.role ?? '').trim() || 'Pramukh', name: String(l.name).trim(),
                  contact: String(l.contact ?? '').trim() || null, display_order: ++order, active_status: 'Active' };
    if (l.leaderId) chk(await db.from('shakha_leaders').update(row).eq('leader_id', l.leaderId).eq('shakha_id', shakhaId));
    else chk(await db.from('shakha_leaders').insert(row));
  }
}

const TIME_RE = /^\d{2}:\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const nz = (v: any) => (String(v ?? '').trim() || null);

// ---------- actions ----------
export const actions: Record<string, (p: any) => Promise<unknown>> = {

  /** Coordinator or Admin: make sure the next 10 sessions exist, return them. Call before loading the calendar. */
  async getUpcomingSessions(p) {
    needs(p, ['userId', 'shakhaId']);
    await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const r = await db.from('shakhas').select('*').eq('shakha_id', p.shakhaId).single(); chk(r);
    await ensureForShakhas([r.data]);
    return { frequencyWeeks: r.data.frequency_weeks || 1, frequencyLabel: freqLabel(r.data.frequency_weeks || 1),
             sessions: await upcomingFor(r.data) };
  },

  /** Coordinator or Admin: cancel (with reason) or restore one session. */
  async setSessionCancelled(p) {
    needs(p, ['userId', 'scheduleId']);
    const s = await db.from('shakha_schedule').select('schedule_id,shakha_id,date,status').eq('schedule_id', p.scheduleId).single();
    chk(s);
    await requireCoordinatorOrAdmin(p.userId, s.data.shakha_id);
    if (s.data.date < todayCph()) throw new Error('A session in the past cannot be changed here');
    const cancel = p.cancelled === true || p.cancelled === 'true';
    const reason = String(p.reason ?? '').trim();
    if (cancel && !reason) throw new Error('Please give a reason for the cancellation');
    if (reason.length > 300) throw new Error('The reason is too long (300 characters at most)');
    chk(await db.from('shakha_schedule').update(cancel
      ? { status: 'Cancelled', cancel_reason: reason, cancelled_at: new Date().toISOString(), cancelled_by: p.userId }
      : { status: 'Scheduled', cancel_reason: null, cancelled_at: null, cancelled_by: null }
    ).eq('schedule_id', p.scheduleId));
    return { scheduleId: p.scheduleId, status: cancel ? 'Cancelled' : 'Scheduled', cancelReason: cancel ? reason : '' };
  },

  /** Admin: all Shakha cards (details, Pramukhs, coordinators, frequency, next 10 sessions). */
  async getShakhaCards(p) {
    await requireAdmin(p.adminEmail);
    return loadCards();
  },

  /** Admin: quick frequency change from the card. */
  async adminSetFrequency(p) {
    await requireAdmin(p.adminEmail);
    needs(p, ['shakhaId', 'frequencyWeeks']);
    const weeks = Number(p.frequencyWeeks);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 8) throw new Error('Frequency must be between 1 and 8 weeks');
    const r = await db.from('shakhas').select('shakha_id,day_of_week').eq('shakha_id', p.shakhaId).single(); chk(r);
    const anchor = await resolveAnchor(p.shakhaId, r.data.day_of_week, weeks, p.anchorDate || null);
    chk(await db.from('shakhas').update({ frequency_weeks: weeks, schedule_anchor_date: anchor }).eq('shakha_id', p.shakhaId));
    await applyScheduleChange(p.shakhaId);
    return (await loadCards(p.shakhaId))[0];
  },

  /** Admin: create or update a Shakha (all details, frequency) and optionally replace its Pramukh list. */
  async adminSaveShakha(p) {
    await requireAdmin(p.adminEmail);
    const s = p.shakha ?? {};
    if (!String(s.name ?? '').trim()) throw new Error('Shakha name is required');
    if (!WEEKDAYS.includes(s.dayOfWeek)) throw new Error('Choose the weekday of the Shakha');
    if (!TIME_RE.test(s.startTime ?? '') || !TIME_RE.test(s.endTime ?? '')) throw new Error('Start and end time must be HH:MM');
    if (s.startTime >= s.endTime) throw new Error('End time must be after start time');
    const weeks = Number(s.frequencyWeeks ?? 1);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 8) throw new Error('Frequency must be between 1 and 8 weeks');
    if (s.anchorDate && !DATE_RE.test(s.anchorDate)) throw new Error('Start date must be YYYY-MM-DD');
    const anchor = await resolveAnchor(s.shakhaId, s.dayOfWeek, weeks, s.anchorDate || null);

    const row = {
      shakha_name: String(s.name).trim(), area: nz(s.area), city: nz(s.city), address: nz(s.address), venue: nz(s.venue),
      location_type: nz(s.locationType), hall_room_details: nz(s.hallRoomDetails), map_link: nz(s.mapLink),
      day_of_week: s.dayOfWeek, start_time: s.startTime, end_time: s.endTime,
      coordinator_name: nz(s.coordinatorName), coordinator_contact: nz(s.coordinatorContact),
      active_status: s.activeStatus === 'Inactive' ? 'Inactive' : 'Active',
      frequency_weeks: weeks, schedule_anchor_date: anchor,
    };
    let id = s.shakhaId as string | undefined;
    if (id) {
      chk(await db.from('shakhas').update(row).eq('shakha_id', id));
    } else {
      const ins = await db.from('shakhas').insert(row).select('shakha_id').single(); chk(ins);
      id = ins.data.shakha_id;
    }
    if (Array.isArray(p.leaders)) await syncLeaders(id!, p.leaders);
    await applyScheduleChange(id!);
    return (await loadCards(id))[0];
  },
};
