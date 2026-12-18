// lib/polls.ts - types, labels and helpers shared by the poll components
import { callHssApi } from '@/lib/hssApi';
import type { Auth } from '@/lib/media';

export type Audience = 'all' | 'all_members' | 'coordinators_and_admins' | 'only_coordinators' | 'only_admins';
export type NamesLevel = 'all' | 'coordinators_and_admins' | 'only_coordinators' | 'only_admins' | 'host_only';
export type ResultsLevel = 'all' | 'coordinators_and_admins' | 'only_coordinators' | 'only_admins';

export type PollOption = { id: string; text: string; votes: number | null; percent: number | null };
export type Poll = {
  id: string;
  title: string;
  description: string;
  audience: Audience;
  namesVisibility: NamesLevel;
  resultsVisibility: ResultsLevel;
  shakhaIds: string[];
  shakhaNames: string[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string | null;
  isOpen: boolean;
  status: 'open' | 'closed' | 'expired';
  isHost: boolean;
  canManage: boolean;
  canVote: boolean;
  canChangeVote: boolean;
  hasVoted: boolean;
  myOptionId: string | null;
  canSeeResults: boolean;
  canSeeNames: boolean;
  totalVotes: number | null;
  options: PollOption[];
  voters: { name: string; optionId: string; votedAt: string; signedIn: boolean }[] | null;
};
export type PollsPayload = {
  polls: Poll[];
  viewer: {
    role: 'guest' | 'member' | 'coordinator' | 'admin';
    name: string;
    canCreate: Audience[];
    shakhaChoices: { id: string; name: string }[];
  };
};

export const AUDIENCE_LABEL: Record<Audience, string> = {
  all: 'Everyone (public)',
  all_members: 'All members',
  coordinators_and_admins: 'Coordinators & Admins',
  only_coordinators: 'Only Coordinators',
  only_admins: 'Only Admins',
};
export const NAMES_LABEL: Record<NamesLevel, string> = {
  all: 'Everyone who can see the poll',
  coordinators_and_admins: 'Coordinators & Admins',
  only_coordinators: 'Only Coordinators',
  only_admins: 'Only Admins',
  host_only: 'Host only',
};
export const RESULTS_LABEL: Record<ResultsLevel, string> = {
  all: 'Everyone who can see the poll',
  coordinators_and_admins: 'Coordinators & Admins',
  only_coordinators: 'Only Coordinators',
  only_admins: 'Only Admins',
};
export const KEEP_END = -1; // edit form: leave the end date as it is
export const DURATIONS: { label: string; hours: number }[] = [
  { label: 'No end date', hours: 0 },
  { label: '1 day', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '1 week', hours: 168 },
  { label: '2 weeks', hours: 336 },
  { label: '1 month', hours: 720 },
];

/** A random key kept in this browser so a guest cannot vote twice from it. */
export function getGuestKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    let k = window.localStorage.getItem('hss_guest_key');
    if (!k || k.length < 16) {
      k = (window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
      window.localStorage.setItem('hss_guest_key', k);
    }
    return k;
  } catch {
    return '';
  }
}

export async function fetchPolls(auth: Auth | null, scope: 'active' | 'public'): Promise<PollsPayload> {
  return callHssApi<PollsPayload>('getPolls', { ...(auth ?? {}), scope, guestKey: getGuestKey() });
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  return exactTime(iso, false);
}

export function exactTime(iso: string, withTime = true): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Europe/Copenhagen',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function closesIn(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'ended';
  const h = Math.round(ms / 3600000);
  if (h < 1) return 'closes in under an hour';
  if (h < 48) return `closes in ${h} h`;
  return `closes in ${Math.round(h / 24)} days`;
}
