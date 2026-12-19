// polls_rules.ts - the permission rules for polls, kept free of imports so they can be tested on their own.

export type Role = 'guest' | 'member' | 'coordinator' | 'admin';
/** shakhas: home Shakha plus any they coordinate. manages: Shakhas they coordinate (admins manage all). */
export type Viewer = { role: Role; id: string | null; name: string; shakhas: string[]; manages: string[] };

export const AUDIENCES = ['all', 'all_members', 'coordinators_and_admins', 'only_coordinators', 'only_admins'];
export const NAMES_LEVELS = ['all', 'coordinators_and_admins', 'only_coordinators', 'only_admins', 'host_only'];
export const RESULTS_LEVELS = ['all', 'coordinators_and_admins', 'only_coordinators', 'only_admins'];

/** Who may create a poll for which audience. Guests cannot create polls. */
export const CAN_CREATE: Record<Role, string[]> = {
  guest: [],
  member: ['all', 'all_members'],
  coordinator: ['all', 'all_members', 'coordinators_and_admins', 'only_coordinators'],
  admin: ['all', 'all_members', 'coordinators_and_admins', 'only_coordinators', 'only_admins'],
};

export function roleOf(userRole: string): Role {
  return userRole === 'Admin' || userRole === 'Super Admin' ? 'admin' : userRole === 'Shakha Coordinator' ? 'coordinator' : 'member';
}

/** Does this viewer fall inside a visibility level? ('host_only' is decided separately.) */
export function allows(level: string, v: Viewer): boolean {
  switch (level) {
    case 'all': return true;
    case 'all_members': return v.role !== 'guest';
    case 'coordinators_and_admins': return v.role === 'coordinator' || v.role === 'admin';
    case 'only_coordinators': return v.role === 'coordinator';
    case 'only_admins': return v.role === 'admin';
    default: return false;
  }
}

export const isHost = (poll: { created_by: string }, v: Viewer) => v.id !== null && v.id === poll.created_by;

export function isOpen(poll: { is_active: boolean; expires_at: string | null }, now = Date.now()): boolean {
  return !!poll.is_active && (!poll.expires_at || new Date(poll.expires_at).getTime() > now);
}

/** A poll limited to some Shakhas is for people whose home or coordinated Shakha is one of them. Admins and the host are always in scope. */
export function inScope(poll: { shakha_ids?: string[] | null }, v: Viewer): boolean {
  const ids = poll.shakha_ids ?? [];
  if (!ids.length || v.role === 'admin' || isHost(poll as any, v)) return true;
  return v.role !== 'guest' && ids.some((s) => v.shakhas.includes(s));
}

/** Everyone the audience and Shakha list include may see and vote. Admins can always see a poll to moderate it. */
export const canSeePoll = (poll: any, v: Viewer) => v.role === 'admin' || isHost(poll, v) || (allows(poll.audience, v) && inScope(poll, v));
export const canVotePoll = (poll: any, v: Viewer) => allows(poll.audience, v) && inScope(poll, v);
/** The host always sees counts and names of their own poll. */
export const canSeeResults = (poll: any, v: Viewer) => isHost(poll, v) || allows(poll.results_visibility, v);
export const canSeeNames = (poll: any, v: Viewer) => isHost(poll, v) || (poll.names_visibility !== 'host_only' && allows(poll.names_visibility, v));
export const canManagePoll = (poll: any, v: Viewer) => isHost(poll, v) || v.role === 'admin';
