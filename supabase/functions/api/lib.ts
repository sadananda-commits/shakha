// Shared helpers: database client, sheet-compatible row shaping, auth checks.
// The old Apps Script API returned rows keyed by the Google Sheet headers ("Shakha ID", "Participant Name" ...).
// The frontend depends on those names, so every row is converted back to that shape here.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const sb = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
export const TZ = 'Europe/Copenhagen';

// ---------------------------------------------------------------- time
const tsFmt = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export const fmtTs = (v: any) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : tsFmt.format(d); };
export const todayIso = () => fmtTs(new Date()).slice(0, 10);
export const nowIso = () => fmtTs(new Date());              // 'yyyy-MM-dd HH:mm' Copenhagen, display only
export const nowTs = () => new Date().toISOString();        // what gets stored in timestamptz columns
export const toTs = (input: any) => {                       // browser ISO string (or blank) -> storable instant
  const d = input ? new Date(input) : new Date();
  return (isNaN(d.getTime()) ? new Date() : d).toISOString();
};
export const dateOnly = (v: any) => (v ? String(v).slice(0, 10) : '');

export function calculateAge(dob: any, on?: any): number {
  const [y, m, d] = ymd(dob); const [ry, rm, rd] = on ? ymd(on) : ymd(todayIso());
  if (!y) throw new Error('Invalid Date of Birth.');
  let age = ry - y; if (rm < m || (rm === m && rd < d)) age--; return age;
}
export function ymd(v: any): number[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ''));
  if (m) return [+m[1], +m[2], +m[3]];
  const d = new Date(v); return isNaN(d.getTime()) ? [0, 0, 0] : [d.getFullYear(), d.getMonth() + 1, d.getDate()];
}
export function ageOnDate(dob: any, on: any): number | null {
  if (!dob) return null;
  try { const a = calculateAge(dob, on); return a < 0 ? null : a; } catch { return null; }
}

// ---------------------------------------------------------------- column maps  (db column | sheet header | kind)
// kinds: t text (default) · d date · tm time · ts timestamp · n number
const DEF: Record<string, string[]> = {
  shakhas: ['shakha_id|Shakha ID', 'shakha_name|Shakha Name', 'area|Area', 'city|City', 'address|Address', 'day_of_week|Day of Week',
    'start_time|Start Time|tm', 'end_time|End Time|tm', 'coordinator_name|Coordinator Name', 'coordinator_contact|Coordinator Contact',
    'active_status|Active Status', 'venue|Venue', 'location_type|Location Type', 'hall_room_details|Hall/Room Details', 'map_link|Map Link'],
  users: ['user_id|User ID', 'full_name|Full Name', 'email|Email', 'phone|Phone', 'shakha_id|Shakha ID', 'registration_date|Registration Date|d',
    'last_login|Last Login|ts', 'account_status|Account Status', 'address|Address', 'country|Country', 'emergency_contact|Emergency Contact',
    'gdpr_consent|GDPR Consent', 'consent_date|Consent Date|d', 'role|Role'],
  participants: ['participant_id|Participant ID', 'primary_user_id|Primary User ID', 'participant_name|Participant Name', 'age|Age|n',
    'date_of_birth|Date of Birth|d', 'participant_kind|Participant Type', 'relationship|Relationship', 'gender|Gender', 'shakha_id|Shakha ID',
    'active_status|Active Status', 'created_date|Created Date|d', 'address|Address', 'phone|Phone', 'email|Email',
    'emergency_contact|Emergency Contact', 'gdpr_consent|GDPR Consent', 'consent_date|Consent Date|d'],
  participant_types: ['type_key|Type Key', 'label|Label', 'age_range_label|Age Range Label', 'min_age|Min Age|n', 'max_age|Max Age|n',
    'gender|Gender', 'display_order|Display Order|n', 'active_status|Active Status'],
  shakha_schedule: ['schedule_id|Schedule ID', 'shakha_id|Shakha ID', 'date|Date|d', 'day|Day', 'start_time|Start Time|tm', 'end_time|End Time|tm',
    'location|Location', 'status|Status', 'notes|Notes', 'day_schedule|Day Schedule', 'publish_status|Publish Status', 'remarks|Remarks',
    'cancel_reason|Cancel Reason', 'generated|Generated'],
  schedule_activities: ['activity_row_id|Activity Row ID', 'schedule_id|Schedule ID', 'sequence|Sequence|n', 'activity_time|Activity Time',
    'activity_name|Activity Name', 'responsible_person|Responsible Person', 'remarks|Remarks'],
  attendance: ['attendance_id|Attendance ID', 'schedule_id|Schedule ID', 'participant_id|Participant ID', 'primary_user_id|Primary User ID',
    'attendance_response|Attendance Response', 'response_at|Response Date/Time|ts', 'last_updated|Last Updated|ts', 'attended|Attended',
    'attended_type|Attended Type', 'confirmed_by|Attendance Confirmed By', 'confirmed_at|Attendance Confirmed Date|ts'],
  shakha_leaders: ['leader_id|Leader ID', 'shakha_id|Shakha ID', 'role|Role', 'name|Name', 'contact|Contact', 'display_order|Display Order|n', 'active_status|Active Status'],
  visit_requests: ['request_id|Request ID', 'shakha_id|Shakha ID', 'schedule_id|Schedule ID', 'session_date|Session Date|d', 'name|Name', 'email|Email',
    'phone|Phone', 'attendee_count|Attendee Count|n', 'message|Message', 'created_at|Created Date|ts'],
  home_activities: ['activity_id|Activity ID', 'activity_name|Activity Name', 'description|Description', 'category|Category', 'image_url|Image/Thumbnail URL',
    'repository_link|Repository Link', 'display_order|Display Order|n', 'active_status|Active Status'],
  repository: ['resource_id|Resource ID', 'resource_name|Resource Name', 'category|Category', 'description|Description', 'resource_type|Resource Type',
    'url|URL', 'age_group|Age Group', 'language|Language', 'display_order|Display Order|n', 'active_status|Active Status'],
  community_activities: ['activity_id|Activity ID', 'activity_name|Activity Name', 'type|Type', 'description|Description', 'start_date|Start Date|d',
    'end_date|End Date|d', 'shakha_id|Shakha ID', 'event_time|Event Time|tm', 'location|Location', 'dress_code|Dress Code', 'day_schedule|Day Schedule', 'remarks|Remarks'],
  community_activity_books: ['book_id|Book ID', 'activity_id|Activity ID', 'book_name|Book Name', 'author|Author', 'total_pages|Total Pages|n', 'added_by_user_id|Added By User ID'],
  community_activity_log: ['log_id|Log ID', 'activity_id|Activity ID', 'user_id|User ID', 'participant_id|Participant ID', 'logged_at|Date/Time|ts',
    'book_id|Book ID', 'chapter|Chapter|n', 'pages_read|Pages Read|n', 'created_at|Created Date|ts'],
  community_exercise_log: ['log_id|Log ID', 'activity_id|Activity ID', 'user_id|User ID', 'participant_id|Participant ID', 'logged_at|Date/Time|ts',
    'exercise_type|Exercise Type', 'distance_km|Distance KM|n', 'created_at|Created Date|ts'],
  community_activity_rsvp: ['rsvp_id|RSVP ID', 'activity_id|Activity ID', 'user_id|User ID', 'participant_id|Participant ID', 'response|Response',
    'created_at|Created Date|ts', 'last_updated|Last Updated|ts'],
};
type Col = { col: string; head: string; kind: string };
const MAP: Record<string, Col[]> = {};
for (const t of Object.keys(DEF)) MAP[t] = DEF[t].map((s) => { const [col, head, kind] = s.split('|'); return { col, head, kind: kind || 't' }; });

function fmt(kind: string, v: any) {
  if (v === null || v === undefined) return '';
  if (kind === 'd') return String(v).slice(0, 10);
  if (kind === 'tm') return String(v).slice(0, 5);
  if (kind === 'ts') return fmtTs(v);
  if (kind === 'n') return Number(v);
  return v;
}
/** DB row -> sheet-shaped object ('' for blanks, like the Sheet). */
export function S(table: string, r: any): any {
  if (!r) return r;
  const o: any = {};
  for (const c of MAP[table]) if (c.col in r) o[c.head] = fmt(c.kind, r[c.col]);
  return o;
}
export const SL = (table: string, list: any[]) => list.map((r) => S(table, r));

/** Sheet-header patch -> DB patch (unknown headers ignored, '' -> null for non-text columns). */
export function D(table: string, patch: any): any {
  const o: any = {};
  for (const c of MAP[table]) {
    if (!(c.head in patch)) continue;
    let v = patch[c.head];
    if (c.kind !== 't') {
      if (v === '' || v === null || v === undefined) { o[c.col] = null; continue; }
      if (c.kind === 'n') { const n = Number(v); v = isNaN(n) ? null : n; }
      else if (c.kind === 'd') v = String(v).slice(0, 10);
      else if (c.kind === 'tm') v = String(v).slice(0, 5);
      else if (c.kind === 'ts') v = toTs(v);
    }
    o[c.col] = v;
  }
  return o;
}

// ---------------------------------------------------------------- queries
function chk<T>(res: { data: T; error: any }): T { if (res.error) throw new Error(res.error.message); return res.data; }

/** All rows (pages past PostgREST's 1000-row cap). */
export async function rows(table: string, f?: (q: any) => any, select = '*'): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q: any = sb.from(table).select(select); if (f) q = f(q);
    const data: any[] = chk(await q.range(from, from + 999));
    out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
export async function one(table: string, f: (q: any) => any, select = '*'): Promise<any | null> {
  return chk(await f(sb.from(table).select(select)).limit(1).maybeSingle());
}
export async function insert(table: string, row: any): Promise<any> {
  return chk(await sb.from(table).insert(row).select().single());
}
export async function update(table: string, idCol: string, id: any, patch: any): Promise<void> {
  if (!Object.keys(patch).length) return;
  chk(await sb.from(table).update(patch).eq(idCol, id));
}
export async function remove(table: string, idCol: string, id: any): Promise<void> { chk(await sb.from(table).delete().eq(idCol, id)); }
export const escLike = (s: string) => s.replace(/[\\%_]/g, (m) => '\\' + m);
export const userByEmail = (email: string) => one('users', (q) => q.ilike('email', escLike(String(email).trim())));

// ---------------------------------------------------------------- per-request caches
let shakhaCache: Map<string, any> | null = null;
export function resetCache() { shakhaCache = null; }

/** Shakha as a sheet row, including the virtual "Coordinator User ID" ("U006, U009"). */
function shakhaRow(r: any, coords: any[]) {
  const o = S('shakhas', r);
  o['Coordinator User ID'] = coords.filter((c) => c.shakha_id === r.shakha_id).map((c) => c.user_id).join(', ');
  return o;
}
export async function allShakhas(): Promise<Map<string, any>> {
  if (!shakhaCache) {
    const [list, coords] = await Promise.all([rows('shakhas', (q) => q.order('shakha_id')), rows('shakha_coordinators')]);
    shakhaCache = new Map(list.map((r) => [r.shakha_id, shakhaRow(r, coords)]));
  }
  return shakhaCache;
}
export const getShakha = async (id: any) => (await allShakhas()).get(String(id)) || null;

/** Adds the virtual "Shakha Name" / "Area" the old sheets stored redundantly. */
export async function withShakha<T extends Record<string, any>>(o: T, shakhaId?: any, area = true): Promise<T> {
  const s = await getShakha(shakhaId ?? o['Shakha ID']);
  (o as any)['Shakha Name'] = s ? s['Shakha Name'] : '';
  if (area) (o as any)['Area'] = s ? s['Area'] : '';
  return o;
}
export async function scheduleSheet(r: any) { return withShakha(S('shakha_schedule', r), r.shakha_id, false); }

/** Participant row with a fresh Age (from Date of Birth) and Shakha Name/Area. */
export async function participantSheet(r: any) {
  const o = S('participants', r);
  if (r.date_of_birth) { const a = ageOnDate(r.date_of_birth, todayIso()); if (a !== null) o['Age'] = a; }
  return withShakha(o, r.shakha_id);
}
export async function participantSheets(list: any[]) { return Promise.all(list.map(participantSheet)); }

export function userSheet(r: any) { const o = S('users', r); return o; }
export async function userSheetFull(r: any) { return withShakha(userSheet(r), r.shakha_id); }

/** Community activity row; a NULL shakha_id means "ALL" (as in the sheet). */
export function activitySheet(r: any) { const o = S('community_activities', r); if (!r.shakha_id) o['Shakha ID'] = 'ALL'; return o; }

export function computeActivityStatus(a: any, today: string) {
  const start = a['Start Date'] ? dateOnly(a['Start Date']) : null;
  const end = a['End Date'] ? dateOnly(a['End Date']) : null;
  if (start && start > today) return 'Upcoming';
  if (end && end < today) return 'Historical';
  return 'Ongoing';
}
export function decorateActivity(a: any, today = todayIso()) { a['Status'] = computeActivityStatus(a, today); return a; }
export function assertOngoing(sheetActivity: any) {
  if (computeActivityStatus(sheetActivity, todayIso()) !== 'Ongoing')
    throw new Error('This activity is not currently open — it is either upcoming or has already ended.');
}

// ---------------------------------------------------------------- participant types
export async function activeTypes(): Promise<any[]> {
  const list = await rows('participant_types', (q) => q.eq('active_status', 'Active').order('display_order'));
  return SL('participant_types', list);
}
export const typeKeys = async () => (await activeTypes()).map((t) => String(t['Type Key']));

export function classifyParticipantType(age: any, gender: any, types: any[]): string | null {
  if (age === '' || age === null || age === undefined || isNaN(Number(age))) return null;
  const a = Number(age); const g = String(gender || '').trim().toLowerCase();
  for (const t of types) {
    const min = t['Min Age'] === '' ? null : Number(t['Min Age']);
    const max = t['Max Age'] === '' ? null : Number(t['Max Age']);
    const tg = String(t['Gender'] || '').trim().toLowerCase();
    if (min !== null && a < min) continue;
    if (max !== null && a > max) continue;
    if (tg && tg !== g) continue;
    return String(t['Type Key']);
  }
  return null;
}
export const uniq = (list: any[], key: string) => [...new Set(list.map((r) => r[key]).filter(Boolean))];

// ---------------------------------------------------------------- authorisation
export async function requireAdmin(email: any) {
  if (!email) throw new Error('Admin session required. Please sign in again.');
  const u = await userByEmail(email);
  if (!u) throw new Error('Admin session required. Please sign in again.');
  if (u.role !== 'Admin' && u.role !== 'Super Admin') throw new Error('You do not have Admin access.');
  if (u.account_status !== 'Active') throw new Error('This admin account is not active.');
  return userSheet(u);
}
export async function requireCoordinator(userId: any, shakhaId: any) {
  if (!userId) throw new Error('userId is required.');
  if (!shakhaId) throw new Error('shakhaId is required.');
  const u = await one('users', (q) => q.eq('user_id', userId));
  if (!u) throw new Error('User not found.');
  if (u.role !== 'Shakha Coordinator') throw new Error('You do not have Shakha Coordinator access.');
  const s = await getShakha(shakhaId);
  if (!s) throw new Error('Shakha not found.');
  const ids = String(s['Coordinator User ID']).split(',').map((x) => x.trim()).filter(Boolean);
  if (!ids.includes(String(userId))) throw new Error('You are not a coordinator for this Shakha.');
  return s;
}
export async function requireCoordinatorOrAdmin(userId: any, shakhaId: any) {
  const u = userId ? await one('users', (q) => q.eq('user_id', userId)) : null;
  if (u && (u.role === 'Admin' || u.role === 'Super Admin')) {
    if (u.account_status !== 'Active') throw new Error('This account is not active.');
    const s = await getShakha(shakhaId);
    if (!s) throw new Error('Invalid Shakha.');
    return s;
  }
  return requireCoordinator(userId, shakhaId);
}
export async function requireScheduleBelongsToShakha(scheduleId: any, shakhaId: any) {
  const s = await one('shakha_schedule', (q) => q.eq('schedule_id', scheduleId));
  if (!s) throw new Error('Schedule entry not found.');
  if (String(s.shakha_id) !== String(shakhaId)) throw new Error('This schedule entry does not belong to your Shakha.');
  return s;
}

// ---------------------------------------------------------------- misc
export const asArray = (v: any, label: string): any[] => {
  if (typeof v === 'string') v = v ? JSON.parse(v) : [];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error(label + ' must be an array.');
  return v;
};
export const isTrue = (v: any) => v === true || v === 'true';
export const needs = (p: any, fields: string[]) => { for (const f of fields) if (!p[f] && p[f] !== 0) throw new Error('Missing required field: ' + f); };
export const num0 = (v: any) => Number(v) || 0;
