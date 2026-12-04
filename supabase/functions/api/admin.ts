// Admin dashboard actions.
import {
  sb, rows, one, insert, update, remove, S, SL, D, allShakhas, getShakha, scheduleSheet, participantSheets, activeTypes, typeKeys, classifyParticipantType,
  ageOnDate, todayIso, dateOnly, uniq, requireAdmin, resetCache, num0, needs,
} from './lib.ts';
import { pick } from './public.ts';
import { buildParticipationStats } from './coordinator.ts';
import { reportSheet } from './coordinator.ts';

const freshAge = (p: any): number | null => (p.date_of_birth ? ageOnDate(p.date_of_birth, todayIso()) : null) ?? (p.age ?? null);

/** Next published, upcoming schedule per Shakha in ONE query. */
async function nextByShakha(ids: string[]) {
  const list = await rows('shakha_schedule', (q) => q.in('shakha_id', ids).in('status', ['Scheduled', 'Special Event'])
    .or('publish_status.eq.Published,publish_status.is.null').gte('date', todayIso()).order('date'));
  const out: Record<string, any> = {};
  for (const r of list) if (!out[r.shakha_id]) out[r.shakha_id] = r;
  return out;
}
const activeShakhas = async () => [...(await allShakhas()).values()].filter((s) => s['Active Status'] === 'Active');
async function tally(scheduleIds: string[]) {
  const t = { Yes: 0, No: 0, 'Not Sure': 0, other: 0 } as any;
  if (!scheduleIds.length) return t;
  (await rows('attendance', (q) => q.in('schedule_id', scheduleIds), 'attendance_response')).forEach((a) => {
    if (a.attendance_response in t) t[a.attendance_response]++; else t.other++;
  });
  return t;
}
async function syncCoordinators(shakhaId: string, value: any) {
  const ids = String(value || '').split(',').map((x) => x.trim()).filter(Boolean);
  const valid = ids.length ? (await rows('users', (q) => q.in('user_id', ids), 'user_id')).map((u) => u.user_id) : [];
  await sb.from('shakha_coordinators').delete().eq('shakha_id', shakhaId);
  if (valid.length) { const { error } = await sb.from('shakha_coordinators').insert(valid.map((u) => ({ shakha_id: shakhaId, user_id: u }))); if (error) throw new Error(error.message); }
  resetCache();
}

export const adminActions: Record<string, (p: any) => Promise<any>> = {
  async getAdminSummary(p) {
    await requireAdmin(p.adminEmail);
    const [users, parts, shakhas] = await Promise.all([rows('users', undefined, 'user_id'), rows('participants', (q) => q.eq('active_status', 'Active'), 'participant_id'), activeShakhas()]);
    const next = await nextByShakha(shakhas.map((s) => s['Shakha ID']));
    const t = await tally(Object.values(next).map((r: any) => r.schedule_id));
    return {
      totalUsers: users.length, totalParticipants: parts.length, totalShakhas: shakhas.length, totalAreas: uniq(shakhas, 'Area').length,
      confirmedForNextShakha: t.Yes, notAttending: t.No, notSure: t['Not Sure'], noResponse: t.other,
    };
  },

  async getShakhaOverviewCards(p) {
    await requireAdmin(p.adminEmail);
    const shakhas = await activeShakhas(); const year = todayIso().slice(0, 4);
    const [parts, reports, next] = await Promise.all([
      rows('participants', (q) => q.eq('active_status', 'Active'), 'shakha_id'),
      rows('participation_reports', (q) => q.gte('report_date', year + '-01-01').lte('report_date', year + '-12-31'), 'shakha_id,total'),
      nextByShakha(shakhas.map((s) => s['Shakha ID'])),
    ]);
    const reg: any = {}; parts.forEach((x) => (reg[x.shakha_id] = (reg[x.shakha_id] || 0) + 1));
    const att: any = {}; reports.forEach((r) => { const a = (att[r.shakha_id] ||= { total: 0, n: 0 }); a.total += num0(r.total); a.n++; });
    return shakhas.map((s) => {
      const n = next[s['Shakha ID']]; const a = att[s['Shakha ID']];
      return {
        shakhaId: s['Shakha ID'], shakhaName: s['Shakha Name'], area: s['Area'], dayOfWeek: s['Day of Week'], nextDate: n ? dateOnly(n.date) : null,
        nextStatus: n ? n.status : null, registeredCount: reg[s['Shakha ID']] || 0, avgWeeklyAttendanceYTD: a && a.n > 0 ? Math.round((a.total / a.n) * 10) / 10 : null,
      };
    });
  },

  async getShakhaParticipantSummary(p) {
    await requireAdmin(p.adminEmail);
    if (!p.shakhaId) throw new Error('shakhaId is required.');
    const list = await rows('participants', (q) => q.eq('shakha_id', p.shakhaId).eq('active_status', 'Active'));
    const types = await activeTypes(); const count: any = {}, label: any = {};
    types.forEach((t) => { label[t['Type Key']] = t['Label']; count[t['Type Key']] = 0; });
    let unclassified = 0;
    const participants = list.map((r) => {
      const age = freshAge(r); const key = classifyParticipantType(age ?? '', r.gender, types);
      if (key && key in count) count[key]++; else unclassified++;
      return { participantId: r.participant_id, name: r.participant_name, age: age ?? '', gender: r.gender || '', typeKey: key || '', typeLabel: key ? label[key] || key : 'Unclassified' };
    });
    const composition: any[] = types.map((t) => ({ key: t['Type Key'], label: t['Label'], count: count[t['Type Key']] })).filter((c) => c.count > 0);
    if (unclassified > 0) composition.push({ key: '', label: 'Unclassified', count: unclassified });
    return { shakhaId: p.shakhaId, total: list.length, composition, participants };
  },

  async getAreaOverview(p) {
    await requireAdmin(p.adminEmail);
    const shakhas = await activeShakhas();
    const [parts, next] = await Promise.all([rows('participants', (q) => q.eq('active_status', 'Active'), 'shakha_id'), nextByShakha(shakhas.map((s) => s['Shakha ID']))]);
    const yes: any = {};
    const ids = Object.values(next).map((r: any) => r.schedule_id);
    if (ids.length) (await rows('attendance', (q) => q.in('schedule_id', ids).eq('attendance_response', 'Yes'), 'schedule_id')).forEach((a) => (yes[a.schedule_id] = (yes[a.schedule_id] || 0) + 1));
    return uniq(shakhas, 'Area').map((area) => {
      const mine = shakhas.filter((s) => s['Area'] === area); const mineIds = mine.map((s) => s['Shakha ID']);
      return {
        area, shakhas: mine.length, participants: parts.filter((x) => mineIds.includes(x.shakha_id)).length,
        confirmed: mine.reduce((sum, s) => sum + (next[s['Shakha ID']] ? yes[next[s['Shakha ID']].schedule_id] || 0 : 0), 0),
      };
    });
  },

  async searchParticipants(p) {
    await requireAdmin(p.adminEmail);
    let list = await participantSheets(await rows('participants', (q) => q.order('participant_id')));
    if (p.query) { const q = String(p.query).toLowerCase(); list = list.filter((r) => String(r['Participant Name']).toLowerCase().includes(q) || String(r['Participant ID']).toLowerCase().includes(q)); }
    if (p.shakhaId) list = list.filter((r) => r['Shakha ID'] === p.shakhaId);
    if (p.area) list = list.filter((r) => r['Area'] === p.area);
    if (p.participantType) list = list.filter((r) => r['Participant Type'] === p.participantType);
    if (p.activeStatus) list = list.filter((r) => r['Active Status'] === p.activeStatus);
    if (p.minAge) list = list.filter((r) => Number(r['Age']) >= Number(p.minAge));
    if (p.maxAge) list = list.filter((r) => Number(r['Age']) <= Number(p.maxAge));
    return list;
  },

  async upsertShakha(p) {
    await requireAdmin(p.adminEmail);
    const cols = ['Shakha Name', 'Area', 'City', 'Address', 'Day of Week', 'Start Time', 'End Time', 'Coordinator Name', 'Coordinator Contact', 'Active Status'];
    if (p.shakhaId) {
      if (!(await one('shakhas', (q) => q.eq('shakha_id', p.shakhaId)))) throw new Error('Shakha not found: ' + p.shakhaId);
      await update('shakhas', 'shakha_id', p.shakhaId, D('shakhas', pick(p, cols)));
      if (p['Coordinator User ID'] !== undefined) await syncCoordinators(p.shakhaId, p['Coordinator User ID']);
      resetCache();
      return { shakhaId: p.shakhaId, updated: true };
    }
    const row = await insert('shakhas', D('shakhas', {
      'Shakha Name': p['Shakha Name'] || '', 'Area': p['Area'] || '', 'City': p['City'] || '', 'Address': p['Address'] || '', 'Day of Week': p['Day of Week'] || '',
      'Start Time': p['Start Time'] || '', 'End Time': p['End Time'] || '', 'Coordinator Name': p['Coordinator Name'] || '', 'Coordinator Contact': p['Coordinator Contact'] || '',
      'Active Status': p['Active Status'] || 'Active',
    }));
    await syncCoordinators(row.shakha_id, p['Coordinator User ID']);
    return getShakha(row.shakha_id);
  },

  async upsertScheduleEntry(p) {
    await requireAdmin(p.adminEmail);
    if (p.scheduleId) {
      if (!(await one('shakha_schedule', (q) => q.eq('schedule_id', p.scheduleId)))) throw new Error('Schedule entry not found: ' + p.scheduleId);
      await update('shakha_schedule', 'schedule_id', p.scheduleId, D('shakha_schedule', pick(p, ['Date', 'Day', 'Start Time', 'End Time', 'Location', 'Status', 'Notes', 'Day Schedule'])));
      return { scheduleId: p.scheduleId, updated: true };
    }
    if (!p.shakhaId) throw new Error('shakhaId is required to create a schedule entry.');
    const shakha = await getShakha(p.shakhaId);
    if (!shakha) throw new Error('Invalid Shakha.');
    if (!p['Date']) throw new Error('Date is required.');
    const row = await insert('shakha_schedule', D('shakha_schedule', {
      'Shakha ID': shakha['Shakha ID'], 'Date': p['Date'], 'Day': p['Day'] || shakha['Day of Week'], 'Start Time': p['Start Time'] || shakha['Start Time'],
      'End Time': p['End Time'] || shakha['End Time'], 'Location': p['Location'] || shakha['Address'], 'Status': p['Status'] || 'Scheduled', 'Notes': p['Notes'] || '',
      'Day Schedule': p['Day Schedule'] || '', 'Publish Status': 'Published',   // old sheet: blank = visible
    }));
    return scheduleSheet(row);
  },

  async getCountryParticipationStats(p) {
    await requireAdmin(p.adminEmail);
    const year = String(p.year || todayIso().slice(0, 4)); const keys = await typeKeys(); const sm = await allShakhas();
    const list = await rows('participation_reports', (q) => {
      q = q.gte('report_date', year + '-01-01').lte('report_date', year + '-12-31');
      return p.shakhaId ? q.eq('shakha_id', p.shakhaId) : q;
    });
    const flat = (await Promise.all(list.map((r) => reportSheet(r, keys)))).filter((r) => !p.area || sm.get(r['Shakha ID'])?.['Area'] === p.area);
    const base: any = buildParticipationStats(flat, year, keys);
    const by: any = {};
    flat.forEach((r) => { const b = (by[r['Shakha ID']] ||= { shakhaId: r['Shakha ID'], shakhaName: r['Shakha Name'], total: 0, reports: 0 }); b.total += num0(r['Total']); b.reports++; });
    base.byShakha = Object.values(by).sort((a: any, b: any) => b.total - a.total);
    return base;
  },
};
