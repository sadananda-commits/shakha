// Coordinator dashboard, run-of-show, community-activity admin, participation reports, "Record Shakha Numbers".
import {
  rows, one, insert, update, remove, sb, S, SL, D, allShakhas, getShakha, scheduleSheet, participantSheets, activeTypes, typeKeys, ageOnDate,
  todayIso, nowTs, fmtTs, dateOnly, uniq, requireCoordinatorOrAdmin, requireScheduleBelongsToShakha, activitySheet, decorateActivity,
  num0, asArray, needs,
} from './lib.ts';
import { nextScheduleRow, publicActions, pick } from './public.ts';
import { accountActions } from './account.ts';

const OTHERS_KEY = 'Others';
const freshAge = (p: any): number | null => (p.date_of_birth ? ageOnDate(p.date_of_birth, todayIso()) : null) ?? (p.age ?? null);

// ------------------------------------------------------------------ participation helpers
export async function ensureOthersType() {
  if (await one('participant_types', (q) => q.eq('type_key', OTHERS_KEY))) return;
  const all = await rows('participant_types', undefined, 'display_order');
  const max = Math.max(0, ...all.map((r) => r.display_order || 0));
  await insert('participant_types', { type_key: OTHERS_KEY, label: 'Others', age_range_label: 'No age category', display_order: max + 1, active_status: 'Active' });
}

/** Report row flattened to the old one-column-per-type shape. */
export async function reportSheet(r: any, keys: string[]) {
  const sm = await allShakhas(); const c = r.counts || {};
  const o: any = {
    'Report ID': r.report_id, 'Schedule ID': r.schedule_id, 'Shakha ID': r.shakha_id, 'Shakha Name': sm.get(r.shakha_id)?.['Shakha Name'] || '', 'Date': dateOnly(r.report_date),
  };
  for (const k of new Set([...keys, ...Object.keys(c)])) o[k] = num0(c[k]);
  o['Total'] = r.total ?? 0; o['Submitted By User ID'] = r.submitted_by_user_id || ''; o['Submitted Date'] = r.submitted_at ? fmtTs(r.submitted_at) : '';
  return o;
}

export function buildParticipationStats(reports: any[], year: string, keys: string[]) {
  reports.sort((a, b) => (a['Date'] < b['Date'] ? -1 : 1));
  let cumulative = 0;
  const weekly = reports.map((r) => {
    cumulative += num0(r['Total']);
    return { scheduleId: r['Schedule ID'], shakhaId: r['Shakha ID'], shakhaName: r['Shakha Name'], date: r['Date'], total: num0(r['Total']), cumulativeTotal: cumulative };
  });
  const composition: any = {}; keys.forEach((k) => (composition[k] = 0));
  reports.forEach((r) => keys.forEach((k) => (composition[k] += num0(r[k]))));
  return { year, weekly, cumulativeTotal: cumulative, composition };
}

export async function submitReport(p: any) {
  await ensureOthersType();
  const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
  if (!p.scheduleId) throw new Error('scheduleId is required.');
  const schedule = await one('shakha_schedule', (q) => q.eq('schedule_id', p.scheduleId));
  if (!schedule) throw new Error('Schedule entry not found.');
  if (String(schedule.shakha_id) !== String(shakha['Shakha ID'])) throw new Error('This schedule entry does not belong to your Shakha.');
  if (dateOnly(schedule.date) > todayIso()) throw new Error('You can only report participation after the Shakha has taken place.');

  const keys = await typeKeys(); const counts: any = {}; let total = 0;
  keys.forEach((k) => { const n = num0(p[k]); counts[k] = n; total += n; });
  const existing = await one('participation_reports', (q) => q.eq('schedule_id', p.scheduleId));
  const body = { counts, total, submitted_by_user_id: p.userId, submitted_at: nowTs() };
  if (existing) {
    await update('participation_reports', 'report_id', existing.report_id, body);
    return { reportId: existing.report_id, scheduleId: p.scheduleId, total, updated: true };
  }
  const row = await insert('participation_reports', { ...body, schedule_id: p.scheduleId, shakha_id: shakha['Shakha ID'], report_date: dateOnly(schedule.date) });
  return { reportId: row.report_id, scheduleId: p.scheduleId, total, updated: false };
}

const yearRange = (year: string) => (q: any) => q.gte('report_date', year + '-01-01').lte('report_date', year + '-12-31');

// ------------------------------------------------------------------ Record Shakha Numbers
import { classifyParticipantType } from './lib.ts';
const typeOnDate = (p: any, dateIso: string, types: any[]) => {
  let age = ageOnDate(p.date_of_birth, dateIso);
  if (age === null && p.age !== null && p.age !== undefined && !isNaN(Number(p.age))) age = Number(p.age);
  return age === null ? '' : classifyParticipantType(age, p.gender, types) || '';
};

async function loadDayContext(p: any) {
  const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
  if (!p.scheduleId) throw new Error('scheduleId is required.');
  const schedule = await one('shakha_schedule', (q) => q.eq('schedule_id', p.scheduleId));
  if (!schedule) throw new Error('Schedule entry not found.');
  if (String(schedule.shakha_id) !== String(shakha['Shakha ID'])) throw new Error('This schedule entry does not belong to your Shakha.');
  return { shakha, schedule };
}

async function buildShakhaDay(shakha: any, schedule: any) {
  await ensureOthersType();
  const shakhaId = String(shakha['Shakha ID']), scheduleId = schedule.schedule_id, dateIso = dateOnly(schedule.date);
  const [types, att, inShakha, report] = await Promise.all([
    activeTypes(), rows('attendance', (q) => q.eq('schedule_id', scheduleId)),
    rows('participants', (q) => q.eq('shakha_id', shakhaId).eq('active_status', 'Active')),
    one('participation_reports', (q) => q.eq('schedule_id', scheduleId)),
  ]);
  const attByPid: any = {}; att.forEach((a) => (attByPid[a.participant_id] = a));
  const have = new Set(inShakha.map((p) => p.participant_id));
  const missing = att.filter((a) => (a.attendance_response === 'Yes' || a.attended === 'Yes') && !have.has(a.participant_id)).map((a) => a.participant_id);
  const extra = missing.length ? await rows('participants', (q) => q.in('participant_id', missing)) : [];
  const participants = [...inShakha, ...extra];

  const famIds = uniq(participants, 'primary_user_id');
  const fam = famIds.length ? await rows('users', (q) => q.in('user_id', famIds), 'user_id,full_name') : [];
  const nameByUser: any = {}; fam.forEach((u) => (nameByUser[u.user_id] = String(u.full_name || '')));

  const people = participants.map((p) => {
    const a = attByPid[p.participant_id]; const attended = !!a && a.attended === 'Yes';
    let age = ageOnDate(p.date_of_birth, dateIso);
    if (age === null && p.age !== null && p.age !== undefined && !isNaN(Number(p.age))) age = Number(p.age);
    const frozen = attended && a.attended_type && a.attended_type !== OTHERS_KEY ? String(a.attended_type) : '';
    const classified = frozen || typeOnDate(p, dateIso, types);
    return {
      participantId: p.participant_id, name: String(p.participant_name || ''), familyId: String(p.primary_user_id || ''), familyName: nameByUser[p.primary_user_id] || '',
      relationship: String(p.relationship || ''), age, typeKey: classified || OTHERS_KEY, noCategory: !classified || classified === OTHERS_KEY,
      rsvp: a ? String(a.attendance_response || '') : '', attended, notAttended: !!a && a.attended === 'No',
    };
  }).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

  const counts: any = {}; types.forEach((t) => (counts[t['Type Key']] = report ? num0(report.counts?.[t['Type Key']]) : 0));
  const total = report ? num0(report.total) : 0;
  return {
    scheduleId, date: dateIso, reported: !!report, headcountOnly: !!report && total > 0 && people.filter((x) => x.attended).length === 0,
    summary: { counts, total }, types: types.map((t) => ({ key: String(t['Type Key']), label: String(t['Label']) })), people,
  };
}

async function saveShakhaDayAttendance(p: any) {
  await ensureOthersType();
  const { shakha, schedule } = await loadDayContext(p);
  const scheduleId = schedule.schedule_id, dateIso = dateOnly(schedule.date);
  if (dateIso > todayIso()) throw new Error('You can only record attendance after the Shakha has taken place.');

  const wanted: any = {}, uniqueIds: string[] = [];
  asArray(p.attendedIds, 'attendedIds').forEach((id) => { const k = String(id); if (!wanted[k]) { wanted[k] = true; uniqueIds.push(k); } });
  const notWanted: any = {};
  asArray(p.notAttendedIds, 'notAttendedIds').forEach((id) => { const k = String(id); if (!wanted[k]) notWanted[k] = true; });

  const existingRows = await rows('attendance', (q) => q.eq('schedule_id', scheduleId));
  const existingByPid: any = {}; existingRows.forEach((a) => (existingByPid[a.participant_id] = a));
  const parts = uniqueIds.length ? await rows('participants', (q) => q.in('participant_id', uniqueIds)) : [];
  const pById: any = {}; parts.forEach((x) => (pById[x.participant_id] = x));

  const types = await activeTypes(); const counts: any = {}; types.forEach((t) => (counts[t['Type Key']] = 0));

  // pass 1: validate + classify, no writes
  const plan = uniqueIds.map((pid) => {
    const part = pById[pid]; if (!part) throw new Error('Participant not found: ' + pid);
    const existing = existingByPid[pid];
    if (String(part.shakha_id) !== String(shakha['Shakha ID']) && !existing) throw new Error(part.participant_name + ' does not belong to this Shakha.');
    const keep = !!existing && existing.attended === 'Yes' && !!existing.attended_type && existing.attended_type !== OTHERS_KEY && counts[existing.attended_type] !== undefined;
    let typeKey = keep ? String(existing.attended_type) : typeOnDate(part, dateIso, types) || OTHERS_KEY;
    if (counts[typeKey] !== undefined) counts[typeKey]++; else typeKey = '';
    return { pid, part, existing, typeKey };
  });

  // pass 2: write
  const ts = nowTs(); const jobs: Promise<any>[] = [];
  for (const it of plan) {
    if (it.existing) {
      const patch: any = { attended: 'Yes', attended_type: it.typeKey };
      if (it.existing.attended !== 'Yes') { patch.confirmed_by = p.userId; patch.confirmed_at = ts; }
      jobs.push(update('attendance', 'attendance_id', it.existing.attendance_id, patch));
    } else {
      jobs.push(insert('attendance', {
        schedule_id: scheduleId, participant_id: it.pid, primary_user_id: it.part.primary_user_id, attendance_response: 'No Response', last_updated: ts,
        attended: 'Yes', attended_type: it.typeKey, confirmed_by: p.userId, confirmed_at: ts,
      }));
    }
  }
  for (const row of existingRows) {
    if (wanted[row.participant_id]) continue;
    if (notWanted[row.participant_id]) {
      if (row.attended !== 'No') jobs.push(update('attendance', 'attendance_id', row.attendance_id, { attended: 'No', attended_type: '', confirmed_by: p.userId, confirmed_at: ts }));
    } else if (row.attended === 'Yes' || row.attended === 'No') {
      jobs.push(update('attendance', 'attendance_id', row.attendance_id, { attended: '', attended_type: '', confirmed_by: null, confirmed_at: null }));
    }
  }
  await Promise.all(jobs);
  await submitReport({ userId: p.userId, shakhaId: shakha['Shakha ID'], scheduleId, ...counts });
  return buildShakhaDay(shakha, schedule);
}

// ------------------------------------------------------------------ actions
export const coordinatorActions: Record<string, (p: any) => Promise<any>> = {
  async getCoordinatorDashboard(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const parts = await rows('participants', (q) => q.eq('shakha_id', shakha['Shakha ID']).eq('active_status', 'Active'));
    const ages = parts.map(freshAge);
    const cutoff = fmtTs(new Date(Date.now() - 30 * 864e5)).slice(0, 10);
    const next = await nextScheduleRow(shakha['Shakha ID']);
    const att: any[] = next ? await accountActions.getAttendanceForSchedule({ scheduleId: next.schedule_id }) : [];
    const all = await publicActions.getScheduleForShakha({ shakhaId: shakha['Shakha ID'], userId: p.userId, includeDrafts: true });
    const today = todayIso();

    // Names behind the Going / Maybe / Not attending numbers. Built from the same
    // attendance rows as the counts, so the two always match.
    const names: Record<string, { participantId: string; name: string; type: string }[]> = { going: [], maybe: [], notGoing: [] };
    if (att.length) {
      const types = await activeTypes();
      const byId: any = {}; parts.forEach((x) => (byId[x.participant_id] = x));
      const missing = att.map((a) => a['Participant ID']).filter((id) => id && !byId[id]);
      if (missing.length) (await rows('participants', (q) => q.in('participant_id', missing))).forEach((x) => (byId[x.participant_id] = x));
      const bucket: any = { 'Yes': 'going', 'Not Sure': 'maybe', 'No': 'notGoing' };
      for (const a of att) {
        const key = bucket[a['Attendance Response']];
        if (!key) continue;
        const part = byId[a['Participant ID']];
        const typeKey = part ? typeOnDate(part, dateOnly(next.date), types) : '';
        const type = types.find((t) => String(t['Type Key']) === typeKey);
        names[key].push({ participantId: String(a['Participant ID']), name: String(a['Participant Name'] || part?.participant_name || ''), type: type ? String(type['Label']) : OTHERS_KEY });
      }
      Object.values(names).forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name)));
    }

    return {
      shakha,
      summary: {
        totalParticipants: parts.length, adults: ages.filter((a) => a !== null && a >= 18).length, children: ages.filter((a) => a !== null && a < 18).length,
        male: parts.filter((x) => x.gender === 'Male').length, female: parts.filter((x) => x.gender === 'Female').length,
        families: uniq(parts, 'primary_user_id').length, newParticipants: parts.filter((x) => x.created_date && dateOnly(x.created_date) >= cutoff).length,
      },
      nextSchedule: next ? await scheduleSheet(next) : null,
      nextShakhaAttendance: {
        going: att.filter((a) => a['Attendance Response'] === 'Yes').length, maybe: att.filter((a) => a['Attendance Response'] === 'Not Sure').length,
        notGoing: att.filter((a) => a['Attendance Response'] === 'No').length, total: att.length, names,
      },
      sessionsConducted: all.filter((s: any) => s['Status'] === 'Completed').length,
      upcomingSessions: all.filter((s: any) => dateOnly(s['Date']) >= today).length,
    };
  },

  async getShakhaParticipants(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    let list = await participantSheets(await rows('participants', (q) => q.eq('shakha_id', shakha['Shakha ID'])));
    if (p.query) { const q = String(p.query).toLowerCase(); list = list.filter((r) => String(r['Participant Name']).toLowerCase().includes(q)); }
    if (p.participantType) list = list.filter((r) => r['Participant Type'] === p.participantType);
    if (p.activeStatus) list = list.filter((r) => r['Active Status'] === p.activeStatus);
    if (p.minAge) list = list.filter((r) => Number(r['Age']) >= Number(p.minAge));
    if (p.maxAge) list = list.filter((r) => Number(r['Age']) <= Number(p.maxAge));
    return list.sort((a, b) => String(a['Participant Name']).localeCompare(String(b['Participant Name'])));
  },

  async coordinatorUpsertSchedule(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (p.scheduleId) {
      const row = await one('shakha_schedule', (q) => q.eq('schedule_id', p.scheduleId));
      if (!row) throw new Error('Schedule entry not found.');
      if (String(row.shakha_id) !== String(shakha['Shakha ID'])) throw new Error('You do not have permission to edit this schedule entry.');
      await update('shakha_schedule', 'schedule_id', p.scheduleId, D('shakha_schedule', pick(p, ['Date', 'Day', 'Start Time', 'End Time', 'Location', 'Status', 'Notes', 'Publish Status', 'Day Schedule'])));
      return { scheduleId: p.scheduleId, updated: true };
    }
    if (!p['Date']) throw new Error('Date is required.');
    const row = await insert('shakha_schedule', D('shakha_schedule', {
      'Shakha ID': shakha['Shakha ID'], 'Date': p['Date'], 'Day': p['Day'] || shakha['Day of Week'], 'Start Time': p['Start Time'] || shakha['Start Time'],
      'End Time': p['End Time'] || shakha['End Time'], 'Location': p['Location'] || shakha['Venue'] || shakha['Address'], 'Status': p['Status'] || 'Scheduled',
      'Notes': p['Notes'] || '', 'Publish Status': 'Draft', 'Day Schedule': p['Day Schedule'] || '',
    }));
    return scheduleSheet(row);
  },
  async publishSchedule(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (!p.scheduleId) throw new Error('scheduleId is required.');
    const row = await one('shakha_schedule', (q) => q.eq('schedule_id', p.scheduleId));
    if (!row) throw new Error('Schedule entry not found.');
    if (String(row.shakha_id) !== String(shakha['Shakha ID'])) throw new Error('You do not have permission to publish this schedule entry.');
    await update('shakha_schedule', 'schedule_id', p.scheduleId, { publish_status: 'Published' });
    return { scheduleId: p.scheduleId, published: true };
  },

  async addScheduleActivity(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    await requireScheduleBelongsToShakha(p.scheduleId, shakha['Shakha ID']);
    const n = (await rows('schedule_activities', (q) => q.eq('schedule_id', p.scheduleId), 'activity_row_id')).length;
    return S('schedule_activities', await insert('schedule_activities', D('schedule_activities', {
      'Schedule ID': p.scheduleId, 'Sequence': p.sequence || n + 1, 'Activity Time': p.activityTime || '', 'Activity Name': p.activityName || '',
      'Responsible Person': p.responsiblePerson || '', 'Remarks': p.remarks || '',
    })));
  },
  async updateScheduleActivity(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (!p.activityRowId) throw new Error('activityRowId is required.');
    const row = await one('schedule_activities', (q) => q.eq('activity_row_id', p.activityRowId));
    if (!row) throw new Error('Activity not found.');
    await requireScheduleBelongsToShakha(row.schedule_id, shakha['Shakha ID']);
    const map: any = { sequence: 'Sequence', activityTime: 'Activity Time', activityName: 'Activity Name', responsiblePerson: 'Responsible Person', remarks: 'Remarks' };
    const patch: any = {}; for (const k of Object.keys(map)) if (p[k] !== undefined) patch[map[k]] = p[k];
    await update('schedule_activities', 'activity_row_id', p.activityRowId, D('schedule_activities', patch));
    return { activityRowId: p.activityRowId, updated: true };
  },
  async removeScheduleActivity(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (!p.activityRowId) throw new Error('activityRowId is required.');
    const row = await one('schedule_activities', (q) => q.eq('activity_row_id', p.activityRowId));
    if (!row) throw new Error('Activity not found.');
    await requireScheduleBelongsToShakha(row.schedule_id, shakha['Shakha ID']);
    await remove('schedule_activities', 'activity_row_id', p.activityRowId);
    return { activityRowId: p.activityRowId, removed: true };
  },
  async copyPreviousWeekActivities(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (!p.fromScheduleId || !p.toScheduleId) throw new Error('fromScheduleId and toScheduleId are required.');
    await requireScheduleBelongsToShakha(p.fromScheduleId, shakha['Shakha ID']);
    await requireScheduleBelongsToShakha(p.toScheduleId, shakha['Shakha ID']);
    const src = await rows('schedule_activities', (q) => q.eq('schedule_id', p.fromScheduleId).order('sequence'));
    const out: any[] = [];
    for (const a of src) {
      out.push(S('schedule_activities', await insert('schedule_activities', {
        schedule_id: p.toScheduleId, sequence: a.sequence, activity_time: a.activity_time, activity_name: a.activity_name, responsible_person: a.responsible_person, remarks: a.remarks,
      })));
    }
    return out;
  },

  async coordinatorUpsertActivity(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (p.activityId) {
      const row = await one('community_activities', (q) => q.eq('activity_id', p.activityId));
      if (!row) throw new Error('Activity not found.');
      if (String(row.shakha_id || 'ALL') !== String(shakha['Shakha ID'])) throw new Error('You do not have permission to edit this activity.');
      await update('community_activities', 'activity_id', p.activityId, D('community_activities',
        pick(p, ['Activity Name', 'Type', 'Description', 'Start Date', 'End Date', 'Event Time', 'Location', 'Dress Code', 'Day Schedule'])));
      return { activityId: p.activityId, updated: true };
    }
    const row = await insert('community_activities', D('community_activities', {
      'Activity Name': p['Activity Name'] || '', 'Type': p['Type'] || '', 'Description': p['Description'] || '', 'Start Date': p['Start Date'] || '', 'End Date': p['End Date'] || '',
      'Shakha ID': shakha['Shakha ID'], 'Event Time': p['Event Time'] || '', 'Location': p['Location'] || '', 'Dress Code': p['Dress Code'] || '', 'Day Schedule': p['Day Schedule'] || '',
    }));
    return activitySheet(row);
  },
  async getMyCoordinatorActivities(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const list = await rows('community_activities', (q) => q.eq('shakha_id', shakha['Shakha ID']).order('start_date', { ascending: false }));
    const today = todayIso();
    return list.map((r) => decorateActivity(activitySheet(r), today));
  },

  async submitParticipationReport(p) { return submitReport(p); },
  async getParticipationReport(p) {
    await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (!p.scheduleId) throw new Error('scheduleId is required.');
    const r = await one('participation_reports', (q) => q.eq('schedule_id', p.scheduleId));
    return r ? reportSheet(r, await typeKeys()) : null;
  },
  async getMyParticipationStats(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const year = String(p.year || todayIso().slice(0, 4)); const keys = await typeKeys();
    const list = await rows('participation_reports', (q) => yearRange(year)(q.eq('shakha_id', shakha['Shakha ID'])));
    return buildParticipationStats(await Promise.all(list.map((r) => reportSheet(r, keys))), year, keys);
  },
  async getShakhaParticipationSchedule(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const year = String(p.year || todayIso().slice(0, 4)); const keys = await typeKeys();
    const [sched, reps] = await Promise.all([
      rows('shakha_schedule', (q) => q.eq('shakha_id', shakha['Shakha ID']).gte('date', year + '-01-01').lte('date', year + '-12-31').order('date')),
      rows('participation_reports', (q) => yearRange(year)(q.eq('shakha_id', shakha['Shakha ID']))),
    ]);
    const bySched: any = {}; reps.forEach((r) => (bySched[r.schedule_id] = r));
    return sched.map((s) => {
      const r = bySched[s.schedule_id]; const o: any = { scheduleId: s.schedule_id, date: dateOnly(s.date), status: s.status, reported: !!r };
      keys.forEach((k) => (o[k] = r ? num0(r.counts?.[k]) : 0)); o['Total'] = r ? num0(r.total) : 0; return o;
    });
  },

  async getShakhaDayAttendance(p) { const c = await loadDayContext(p); return buildShakhaDay(c.shakha, c.schedule); },
  saveShakhaDayAttendance,
};
