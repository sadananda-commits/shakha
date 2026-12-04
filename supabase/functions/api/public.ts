// Public / read-mostly actions: Shakhas, content, schedule, leaders, visit requests.
import {
  sb, rows, one, insert, update, S, SL, D, allShakhas, getShakha, scheduleSheet, activeTypes, todayIso, nowTs, dateOnly,
  requireCoordinatorOrAdmin, withShakha, needs, isTrue,
} from './lib.ts';

export async function nextScheduleRow(shakhaId: string) {
  return one('shakha_schedule', (q) => q.eq('shakha_id', shakhaId).in('status', ['Scheduled', 'Special Event'])
    .or('publish_status.eq.Published,publish_status.is.null').gte('date', todayIso()).order('date', { ascending: true }));
}

export const publicActions: Record<string, (p: any) => Promise<any>> = {
  async getShakhas(p) {
    let list = [...(await allShakhas()).values()];
    if (!isTrue(p.includeInactive)) list = list.filter((s) => s['Active Status'] === 'Active');
    return list;
  },
  async getShakhaById(p) {
    if (!p.shakhaId) throw new Error('shakhaId is required.');
    const s = await getShakha(p.shakhaId);
    if (!s) throw new Error('Shakha not found: ' + p.shakhaId);
    return s;
  },
  async getParticipantTypes() { return activeTypes(); },

  async getAnnouncements() {
    const today = todayIso();
    const list = await rows('announcements', (q) => q.eq('active_status', 'Active'));
    return list
      .filter((r) => String(r.message || '').trim() && !(r.start_date && today < dateOnly(r.start_date)) && !(r.end_date && today > dateOnly(r.end_date)))
      .sort((a, b) => (a.priority || 0) - (b.priority || 0))
      .map((r) => ({ id: r.announcement_id, message: String(r.message), linkUrl: String(r.link_url || ''), linkLabel: String(r.link_label || '') }));
  },
  async getUtilityLinks() {
    const list = await rows('utility_links', (q) => q.eq('active_status', 'Active'));
    return list.filter((r) => String(r.url || '').trim()).sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
      .map((r) => ({ id: r.link_id, title: String(r.title || ''), description: String(r.description || ''), url: String(r.url), category: String(r.category || '') }));
  },

  async getShakhaPreview(p) {
    if (!p.shakhaId) throw new Error('shakhaId is required.');
    const shakha = await getShakha(p.shakhaId);
    if (!shakha) throw new Error('Shakha not found.');
    if (shakha['Active Status'] !== 'Active') throw new Error('This Shakha is not currently active.');
    const next = await nextScheduleRow(shakha['Shakha ID']);
    const nextSchedule = next ? await scheduleSheet(next) : null;
    return {
      shakha, nextSchedule,
      scheduleActivities: next ? await publicActions.getScheduleActivities({ scheduleId: next.schedule_id }) : [],
    };
  },

  async getShakhaLeaders(p) {
    if (!p.shakhaId) throw new Error('shakhaId is required.');
    const list = await rows('shakha_leaders', (q) => q.eq('shakha_id', p.shakhaId).eq('active_status', 'Active').order('display_order', { nullsFirst: true }));
    return list.filter((r) => String(r.name || '').trim()).map((r) => ({
      leaderId: r.leader_id, shakhaId: r.shakha_id, role: String(r.role || ''), name: String(r.name || ''), contact: String(r.contact || ''),
    }));
  },
  async upsertShakhaLeader(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    if (p.leaderId) {
      const row = await one('shakha_leaders', (q) => q.eq('leader_id', p.leaderId));
      if (!row) throw new Error('Leader not found.');
      if (String(row.shakha_id) !== String(shakha['Shakha ID'])) throw new Error('This leader entry does not belong to your Shakha.');
      await update('shakha_leaders', 'leader_id', p.leaderId, D('shakha_leaders', pick(p, ['Role', 'Name', 'Contact', 'Display Order', 'Active Status'])));
      return { leaderId: p.leaderId, updated: true };
    }
    if (!p['Role'] || !p['Name']) throw new Error('Role and Name are required.');
    const existing = await rows('shakha_leaders', (q) => q.eq('shakha_id', shakha['Shakha ID']), 'leader_id');
    const row = await insert('shakha_leaders', D('shakha_leaders', {
      'Shakha ID': shakha['Shakha ID'], 'Role': p['Role'], 'Name': p['Name'], 'Contact': p['Contact'] || '',
      'Display Order': p['Display Order'] || existing.length + 1, 'Active Status': 'Active',
    }));
    return S('shakha_leaders', row);
  },

  async submitVisitRequest(p) {
    needs(p, ['shakhaId', 'name']);
    if (!p.email && !p.phone) throw new Error('Please provide either an email or a phone number so the Shakha can reach you.');
    const shakha = await getShakha(p.shakhaId);
    if (!shakha) throw new Error('Invalid Shakha.');
    const next = await nextScheduleRow(shakha['Shakha ID']);
    const row = await insert('visit_requests', {
      shakha_id: shakha['Shakha ID'], schedule_id: next ? next.schedule_id : null, session_date: next ? next.date : null,
      name: p.name, email: p.email || '', phone: p.phone || '', attendee_count: Number(p.attendeeCount) || 1, message: p.message || '', created_at: nowTs(),
    });
    return { requestId: row.request_id, shakhaName: shakha['Shakha Name'], sessionDate: row.session_date ? dateOnly(row.session_date) : '' };
  },
  async getVisitRequests(p) {
    const shakha = await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const list = await rows('visit_requests', (q) => q.eq('shakha_id', shakha['Shakha ID']).order('created_at', { ascending: false }));
    return Promise.all(list.map((r) => withShakha(S('visit_requests', r), r.shakha_id, false)));
  },

  async getNextSchedule(p) {
    if (!p.shakhaId) throw new Error('shakhaId is required.');
    const r = await nextScheduleRow(p.shakhaId);
    return r ? scheduleSheet(r) : null;
  },
  async getScheduleForShakha(p) {
    if (!p.shakhaId) throw new Error('shakhaId is required.');
    if (isTrue(p.includeDrafts)) await requireCoordinatorOrAdmin(p.userId, p.shakhaId);
    const list = await rows('shakha_schedule', (q) => {
      q = q.eq('shakha_id', p.shakhaId).order('date', { ascending: true });
      return isTrue(p.includeDrafts) ? q : q.or('publish_status.eq.Published,publish_status.is.null');
    });
    return Promise.all(list.map(scheduleSheet));
  },
  async getScheduleActivities(p) {
    if (!p.scheduleId) throw new Error('scheduleId is required.');
    return SL('schedule_activities', await rows('schedule_activities', (q) => q.eq('schedule_id', p.scheduleId).order('sequence')));
  },

  async getActivities() { return SL('home_activities', await rows('home_activities', (q) => q.eq('active_status', 'Active').order('display_order'))); },
  async getRepository(p) {
    return SL('repository', await rows('repository', (q) => {
      q = q.eq('active_status', 'Active').order('display_order');
      return p.category ? q.eq('category', p.category) : q;
    }));
  },
};

export function pick(src: any, keys: string[]) { const o: any = {}; for (const k of keys) if (src[k] !== undefined) o[k] = src[k]; return o; }
