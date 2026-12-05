// supabase/functions/api/directory.ts
// Participant directory for the Admin "Search Participants" tab and the coordinator Participants tab.
import { sb, needs, requireAdmin, requireCoordinatorOrAdmin, activeTypes, classifyParticipantType,
         allShakhas, calculateAge, dateOnly } from './lib.ts';

const PAGE = 1000;   // Supabase returns at most 1000 rows per request, so page through.

async function fetchAll(table: string, build: (q: any) => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(sb.from(table).select('*')).range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  return out;
}

async function usersByIds(ids: string[]): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await sb.from('users').select('user_id,full_name,email,phone')
      .in('user_id', ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    (data ?? []).forEach((u: any) => map.set(u.user_id, u));
  }
  return map;
}

export const actions: Record<string, (p: any) => Promise<unknown>> = {
  /**
   * Admin: { adminEmail, shakhaId? }  (blank shakhaId = every Shakha)
   * Coordinator (or Admin acting as one): { userId, shakhaId }
   */
  async getParticipantDirectory(p) {
    const shakhaId = String(p.shakhaId ?? '');
    if (p.adminEmail) {
      await requireAdmin(p.adminEmail);
    } else {
      needs(p, ['userId', 'shakhaId']);
      await requireCoordinatorOrAdmin(p.userId, shakhaId);
    }

    const [parts, shakhaMap, types] = await Promise.all([
      fetchAll('participants', (q) => { let x = q.order('participant_id'); if (shakhaId) x = x.eq('shakha_id', shakhaId); return x; }),
      allShakhas(),
      activeTypes(),
    ]);
    const typeLabel = new Map<string, string>(types.map((t: any) => [String(t['Type Key']), String(t['Label'] ?? t['Type Key'])]));
    const users = await usersByIds([...new Set(parts.map((r) => r.primary_user_id).filter(Boolean))]);

    const participants = parts.map((r) => {
      const sh: any = shakhaMap.get(String(r.shakha_id)) ?? {};
      const u: any = users.get(r.primary_user_id) ?? {};
      const age = r.date_of_birth ? calculateAge(r.date_of_birth) : (r.age ?? null);
      const catKey = classifyParticipantType(age, r.gender, types) ?? '';
      return {
        participantId: r.participant_id, name: r.participant_name ?? '', kind: r.participant_kind ?? '',
        relationship: r.relationship ?? '', gender: r.gender ?? '', age, dob: dateOnly(r.date_of_birth),
        categoryKey: catKey, category: catKey ? (typeLabel.get(catKey) ?? catKey) : '',
        shakhaId: r.shakha_id ?? '', shakhaName: sh['Shakha Name'] ?? '', area: sh['Area'] ?? '',
        status: r.active_status ?? '', registered: dateOnly(r.created_date),
        phone: r.phone || u.phone || '', email: r.email || u.email || '', address: r.address ?? '',
        emergencyContact: r.emergency_contact ?? '', gdprConsent: r.gdpr_consent ?? '', consentDate: dateOnly(r.consent_date),
        primaryUserId: r.primary_user_id ?? '', primaryName: u.full_name ?? '', primaryEmail: u.email ?? '', primaryPhone: u.phone ?? '',
      };
    }).sort((a, b) => a.name.localeCompare(b.name));

    return {
      participants,
      categories: types.map((t: any) => ({ key: String(t['Type Key']), label: String(t['Label'] ?? t['Type Key']) })),
      shakhas: [...shakhaMap.entries()]
        .map(([id, s]: [string, any]) => ({ id, name: s['Shakha Name'] ?? id, area: s['Area'] ?? '' }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  },
};
