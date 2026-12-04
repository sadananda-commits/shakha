// Community activities (Reading / Exercise / Event) and the admin statistics built on them.
import {
  rows, one, insert, update, S, SL, activitySheet, decorateActivity, computeActivityStatus, assertOngoing, todayIso, nowTs, toTs, fmtTs, dateOnly,
  requireAdmin, allShakhas, participantSheet, activeTypes, typeKeys, classifyParticipantType, needs,
} from './lib.ts';

async function byIds(table: string, col: string, ids: string[], select = '*') {
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 150) out.push(...(await rows(table, (q) => q.in(col, ids.slice(i, i + 150)), select)));
  return out;
}
const sortDesc = (key: string) => (a: any, b: any) => (String(a[key]) < String(b[key]) ? 1 : -1);
async function getActivityOrThrow(id: string) {
  const a = await one('community_activities', (q) => q.eq('activity_id', id));
  if (!a) throw new Error('Activity not found.');
  return a;
}

export const activityActions: Record<string, (p: any) => Promise<any>> = {
  async getActivityList(p) {
    const today = todayIso(); const wanted = p.status || 'Ongoing';
    const list = (await rows('community_activities')).map(activitySheet).filter((r) => wanted === 'All' || computeActivityStatus(r, today) === wanted);
    return list.sort(sortDesc('Start Date')).map((r) => decorateActivity(r, today));
  },
  async getActivityDetail(p) {
    if (!p.activityId) throw new Error('activityId is required.');
    const a = await getActivityOrThrow(p.activityId);
    const books = await rows('community_activity_books', (q) => q.eq('activity_id', p.activityId).order('book_id'));
    return { activity: decorateActivity(activitySheet(a)), books: SL('community_activity_books', books) };
  },
  async addActivityBook(p) {
    needs(p, ['activityId', 'bookName', 'userId']);
    await getActivityOrThrow(p.activityId);
    return S('community_activity_books', await insert('community_activity_books', {
      activity_id: p.activityId, book_name: p.bookName, author: p.author || '', total_pages: p.totalPages ? Number(p.totalPages) : null, added_by_user_id: p.userId,
    }));
  },
  async logActivityEntry(p) {
    needs(p, ['activityId', 'userId', 'participantId', 'bookId', 'pagesRead']);
    assertOngoing(activitySheet(await getActivityOrThrow(p.activityId)));
    if (!(await one('participants', (q) => q.eq('participant_id', p.participantId)))) throw new Error('Participant not found.');
    if (!(await one('community_activity_books', (q) => q.eq('book_id', p.bookId)))) throw new Error('Book not found.');
    return S('community_activity_log', await insert('community_activity_log', {
      activity_id: p.activityId, user_id: p.userId, participant_id: p.participantId, logged_at: toTs(p.dateTime), book_id: p.bookId,
      chapter: p.chapter ? Number(p.chapter) : null, pages_read: Number(p.pagesRead), created_at: nowTs(),
    }));
  },
  async getMyActivityLog(p) { return myLog('community_activity_log', p); },
  async logExerciseEntry(p) {
    needs(p, ['activityId', 'userId', 'participantId', 'exerciseType', 'distanceKm']);
    assertOngoing(activitySheet(await getActivityOrThrow(p.activityId)));
    if (!(await one('participants', (q) => q.eq('participant_id', p.participantId)))) throw new Error('Participant not found.');
    if (!['Running', 'Cycling', 'Walking', 'Swimming'].includes(p.exerciseType)) throw new Error('Invalid exercise type: ' + p.exerciseType);
    return S('community_exercise_log', await insert('community_exercise_log', {
      activity_id: p.activityId, user_id: p.userId, participant_id: p.participantId, logged_at: toTs(p.dateTime), exercise_type: p.exerciseType,
      distance_km: Number(p.distanceKm), created_at: nowTs(),
    }));
  },
  async getMyExerciseLog(p) { return myLog('community_exercise_log', p); },
  async submitActivityRsvp(p) {
    needs(p, ['activityId', 'userId', 'participantId', 'response']);
    if (!['Yes', 'No', 'Not Sure'].includes(p.response)) throw new Error('Invalid response: ' + p.response);
    assertOngoing(activitySheet(await getActivityOrThrow(p.activityId)));
    if (!(await one('participants', (q) => q.eq('participant_id', p.participantId)))) throw new Error('Participant not found.');
    const existing = await one('community_activity_rsvp', (q) => q.eq('activity_id', p.activityId).eq('participant_id', p.participantId));
    const ts = nowTs();
    if (existing) {
      await update('community_activity_rsvp', 'rsvp_id', existing.rsvp_id, { response: p.response, last_updated: ts });
      return { rsvpId: existing.rsvp_id, participantId: p.participantId, response: p.response, updated: true };
    }
    const row = await insert('community_activity_rsvp', { activity_id: p.activityId, user_id: p.userId, participant_id: p.participantId, response: p.response, created_at: ts, last_updated: ts });
    return { rsvpId: row.rsvp_id, participantId: p.participantId, response: p.response, updated: false };
  },
  async getMyActivityRsvp(p) {
    if (!p.activityId || !p.userId) throw new Error('activityId and userId are required.');
    return SL('community_activity_rsvp', await rows('community_activity_rsvp', (q) => q.eq('activity_id', p.activityId).eq('user_id', p.userId)));
  },

  async getActivityStats(p) {
    if (!p.activityId) throw new Error('activityId is required.');
    const activity = await getActivityOrThrow(p.activityId);
    const logs = await rows('community_activity_log', (q) => q.eq('activity_id', p.activityId));
    const sm = await allShakhas();
    const parts = await byIds('participants', 'participant_id', [...new Set(logs.map((l) => l.participant_id).filter(Boolean))], 'participant_id,shakha_id');
    const shakhaOf: any = {}; parts.forEach((x) => (shakhaOf[x.participant_id] = x.shakha_id));
    const by: any = {}; const op: any = {}, ob: any = {}; let pages = 0;
    logs.forEach((l) => {
      const sid = shakhaOf[l.participant_id] || 'Unknown';
      const b = (by[sid] ||= { ps: {}, bs: {}, pages: 0, entries: 0 }); const n = Number(l.pages_read) || 0;
      b.ps[l.participant_id] = 1; b.bs[l.book_id] = 1; b.pages += n; b.entries++;
      op[l.participant_id] = 1; ob[l.book_id] = 1; pages += n;
    });
    const byShakha = Object.keys(by).map((sid) => ({
      shakhaId: sid, shakhaName: sm.get(sid)?.['Shakha Name'] || 'Unknown Shakha', participants: Object.keys(by[sid].ps).length,
      books: Object.keys(by[sid].bs).length, pagesRead: by[sid].pages, entries: by[sid].entries,
    })).sort((a, b) => b.pagesRead - a.pagesRead);
    return {
      activity: decorateActivity(activitySheet(activity)),
      overall: { totalParticipants: Object.keys(op).length, totalBooks: Object.keys(ob).length, totalPagesRead: pages, totalEntries: logs.length, totalShakhas: byShakha.length },
      byShakha,
    };
  },

  // ---------------------------------------------------------------- admin stats
  async listActivitiesForStats(p) {
    await requireAdmin(p.adminEmail);
    const today = todayIso(); const sm = await allShakhas();
    return (await rows('community_activities')).map(activitySheet).map((a) => ({
      activityId: a['Activity ID'], activityName: a['Activity Name'], type: a['Type'], description: a['Description'],
      startDate: dateOnly(a['Start Date']), endDate: dateOnly(a['End Date']), status: computeActivityStatus(a, today),
      shakhaId: a['Shakha ID'] || '', shakhaName: sm.get(a['Shakha ID'])?.['Shakha Name'] || '',
    })).sort((x, y) => (x.startDate < y.startDate ? 1 : -1));
  },

  async getActivityStatsDetailed(p) {
    await requireAdmin(p.adminEmail);
    if (!p.activityId) throw new Error('activityId is required.');
    const activity = await getActivityOrThrow(p.activityId); const type = String(activity.type || '');
    const entries = await collectEntries(p.activityId, type);
    const [types, sm] = await Promise.all([activeTypes(), allShakhas()]);
    const parts = await byIds('participants', 'participant_id', [...new Set(entries.map((e) => e.participantId).filter(Boolean))]);
    const pMap: any = {}; for (const x of parts) pMap[x.participant_id] = await participantSheet(x);

    const enriched: any[] = [];
    for (const e of entries) {
      const pr = pMap[e.participantId]; if (!pr) continue;            // orphaned log row: skip rather than mis-attribute
      const age = Number(pr['Age']); const gender = String(pr['Gender'] || ''); const shakhaId = String(pr['Shakha ID'] || '');
      const sh = sm.get(shakhaId); const ptype = classifyParticipantType(age, gender, types); const d = e.date;
      if (p.shakhaId && shakhaId !== String(p.shakhaId)) continue;
      if (p.area && (!sh || sh['Area'] !== p.area)) continue;
      if (p.participantType && ptype !== p.participantType) continue;
      if (p.gender && gender !== p.gender) continue;
      if (p.minAge && !(age >= Number(p.minAge))) continue;
      if (p.maxAge && !(age <= Number(p.maxAge))) continue;
      if (p.fromDate && d && d < String(p.fromDate)) continue;
      if (p.toDate && d && d > String(p.toDate)) continue;
      enriched.push({ participantId: e.participantId, participantName: pr['Participant Name'], shakhaId, shakhaName: sh ? sh['Shakha Name'] : '', area: sh ? sh['Area'] : '',
        age: isNaN(age) || pr['Age'] === '' ? null : age, gender, participantType: ptype || 'Unclassified', value: e.value });
    }
    const groupSum = (keyFn: (e: any) => any, labelFn?: (e: any) => string) => {
      const b: any = {};
      enriched.forEach((e) => {
        let k = keyFn(e); if (k === null || k === undefined || k === '') k = 'Unspecified';
        const x = (b[k] ||= { key: String(k), label: labelFn ? labelFn(e) : String(k), total: 0, entries: 0, ps: {} });
        x.total += Number(e.value) || 0; x.entries++; x.ps[e.participantId] = 1;
      });
      return Object.values(b).map((x: any) => ({ key: x.key, label: x.label, total: x.total, entries: x.entries, participants: Object.keys(x.ps).length })).sort((a: any, b: any) => b.total - a.total);
    };
    const up: any = {}, us: any = {}; let grand = 0;
    enriched.forEach((e) => { up[e.participantId] = 1; if (e.shakhaId) us[e.shakhaId] = 1; grand += Number(e.value) || 0; });
    const order = types.map((t) => t['Type Key']);
    const byType = groupSum((e) => e.participantType).sort((a: any, b: any) => {
      const ai = order.indexOf(a.key), bi = order.indexOf(b.key); if (ai === -1) return 1; if (bi === -1) return -1; return ai - bi;
    });
    return {
      activity: { activityId: activity.activity_id, activityName: activity.activity_name, type, description: activity.description, startDate: dateOnly(activity.start_date), endDate: dateOnly(activity.end_date) },
      valueLabel: type === 'Exercise Marathon' ? 'Distance (km)' : type === 'Event' ? 'RSVPs' : 'Pages Read',
      overall: { totalValue: grand, totalEntries: enriched.length, totalParticipants: Object.keys(up).length, totalShakhas: Object.keys(us).length },
      byShakha: groupSum((e) => e.shakhaId, (e) => e.shakhaName || e.shakhaId), byArea: groupSum((e) => e.area), byParticipantType: byType,
      byGender: groupSum((e) => e.gender), byAgeBand: groupSum((e) => ageBand(e.age)),
      topParticipants: groupSum((e) => e.participantId, (e) => e.participantName).slice(0, 20),
    };
  },
};

async function myLog(table: string, p: any) {
  if (!p.activityId || !p.userId) throw new Error('activityId and userId are required.');
  const list = await rows(table, (q) => {
    q = q.eq('activity_id', p.activityId).eq('user_id', p.userId).order('logged_at', { ascending: false });
    return p.participantId ? q.eq('participant_id', p.participantId) : q;
  });
  return SL(table, list);
}

async function collectEntries(activityId: string, type: string) {
  const pull = async (table: string, valueCol: string | null) =>
    (await rows(table, (q) => q.eq('activity_id', activityId))).map((r) => ({
      participantId: r.participant_id, userId: r.user_id, date: fmtTs(r.logged_at || r.created_at).slice(0, 10), value: valueCol ? Number(r[valueCol]) || 0 : 1,
    }));
  if (type === 'Exercise Marathon') return pull('community_exercise_log', 'distance_km');
  if (type === 'Event') return (await rows('community_activity_rsvp', (q) => q.eq('activity_id', activityId))).map((r) => ({ participantId: r.participant_id, userId: r.user_id, date: fmtTs(r.created_at).slice(0, 10), value: 1 }));
  return pull('community_activity_log', 'pages_read');
}

function ageBand(age: any) {
  if (age === null || age === undefined || isNaN(Number(age))) return 'Unspecified';
  const a = Number(age);
  if (a < 10) return 'Under 10'; if (a < 14) return '10–13'; if (a < 18) return '14–17'; if (a < 25) return '18–24'; if (a < 40) return '25–39'; if (a < 55) return '40–54'; return '55+';
}
