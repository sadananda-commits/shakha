// polls.ts - community polls. Permission rules live in polls_rules.ts.
// Same trust model as the rest of the API: the browser sends userId or adminEmail and the server checks it
// against the database. A visitor with neither is a guest.
import { sb, rows, requireAdmin, escLike } from './lib.ts';
import {
  type Viewer, AUDIENCES, NAMES_LEVELS, RESULTS_LEVELS, CAN_CREATE, roleOf,
  isHost, isOpen, canSeePoll, canVotePoll, canSeeResults, canSeeNames, canManagePoll,
} from './polls_rules.ts';

const clip = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const fail = (e: any) => { if (e) throw new Error(e.message || String(e)); };

async function viewer(p: any, lenient = false): Promise<Viewer> {
  try {
    const userId = clip(p?.userId, 40), adminEmail = clip(p?.adminEmail, 200);
    if (userId) {
      const { data, error } = await sb.from('users').select('user_id,full_name,account_status,role').eq('user_id', userId).limit(1);
      const u = data?.[0];
      if (error || !u) throw new Error('Please sign in again.');
      if (u.account_status !== 'Active') throw new Error('Your account is not active.');
      return { role: roleOf(u.role), id: u.user_id, name: u.full_name || u.user_id };
    }
    if (adminEmail) {
      await requireAdmin(adminEmail);
      const { data } = await sb.from('users').select('user_id,full_name').ilike('email', escLike(adminEmail)).limit(1);
      const u = data?.[0];
      return { role: 'admin', id: u?.user_id ?? adminEmail, name: u?.full_name ?? adminEmail };
    }
  } catch (e) { if (!lenient) throw e; }
  return { role: 'guest', id: null, name: '' };
}

/** Turns poll rows into what this viewer may see: counts and names only where the rules allow. */
async function build(polls: any[], v: Viewer, guestKey: string) {
  if (!polls.length) return [];
  const ids = polls.map((x) => x.id);
  const [options, votes] = await Promise.all([
    rows('poll_options', (q) => q.in('poll_id', ids).order('sort_order')),
    rows('poll_votes', (q) => q.in('poll_id', ids).order('voted_at')),
  ]);
  return polls.map((poll) => {
    const opts = options.filter((o) => o.poll_id === poll.id);
    const vs = votes.filter((x) => x.poll_id === poll.id);
    const results = canSeeResults(poll, v), names = canSeeNames(poll, v);
    const mine = vs.find((x) => (v.id && x.user_id === v.id) || (!v.id && guestKey && x.guest_key === guestKey));
    const open = isOpen(poll);
    return {
      id: poll.id, title: poll.title, description: poll.description ?? '',
      audience: poll.audience, namesVisibility: poll.names_visibility, resultsVisibility: poll.results_visibility,
      createdBy: poll.created_by, createdByName: poll.created_by_name ?? '', createdAt: poll.created_at, expiresAt: poll.expires_at,
      isActive: poll.is_active, isOpen: open,
      status: open ? 'open' : poll.is_active ? 'expired' : 'closed',
      isHost: isHost(poll, v), canManage: canManagePoll(poll, v),
      canVote: open && canVotePoll(poll, v) && !mine,
      hasVoted: !!mine, myOptionId: mine?.option_id ?? null,
      canSeeResults: results, canSeeNames: names,
      totalVotes: results ? vs.length : null,
      options: opts.map((o) => {
        const n = vs.filter((x) => x.option_id === o.id).length;
        return { id: o.id, text: o.option_text, votes: results ? n : null, percent: results ? (vs.length ? Math.round((n / vs.length) * 100) : 0) : null };
      }),
      voters: names ? vs.map((x) => ({ name: x.voter_name, optionId: x.option_id, votedAt: x.voted_at, signedIn: !!x.user_id })) : null,
    };
  });
}

async function loadPoll(id: any) {
  const { data, error } = await sb.from('polls').select('*').eq('id', clip(id, 60)).limit(1);
  if (error) throw new Error('Poll not found.');
  if (!data?.[0]) throw new Error('Poll not found.');
  return data[0];
}

export const actions: Record<string, (p: any) => Promise<any>> = {
  /** scope "active" (default): open polls this person may take, plus their own closed ones. scope "public": open polls for everyone. */
  async getPolls(p) {
    const v = await viewer(p, true);
    const guestKey = clip(p.guestKey, 64);
    let q = sb.from('polls').select('*').order('created_at', { ascending: false }).limit(80);
    const publicOnly = p.scope === 'public';
    if (publicOnly) q = q.eq('audience', 'all');
    const { data, error } = await q; fail(error);
    const list = (data ?? []).filter((x: any) =>
      publicOnly ? isOpen(x) : (isOpen(x) && canSeePoll(x, v)) || (!isOpen(x) && isHost(x, v))).slice(0, 40);
    return {
      polls: await build(list, v, guestKey),
      viewer: { role: v.role, name: v.name, canCreate: CAN_CREATE[v.role] },
    };
  },

  async createPoll(p) {
    const v = await viewer(p);
    if (v.role === 'guest') throw new Error('Please sign in to create a poll.');
    const title = clip(p.title, 200); if (!title) throw new Error('Please give the poll a title.');
    const description = clip(p.description, 1000) || null;
    const audience = String(p.audience || ''), names = String(p.namesVisibility || 'host_only'), results = String(p.resultsVisibility || 'all');
    if (!AUDIENCES.includes(audience)) throw new Error('Choose who the poll is for.');
    if (!CAN_CREATE[v.role].includes(audience)) throw new Error('Your role cannot create a poll for that audience.');
    if (!NAMES_LEVELS.includes(names)) throw new Error('Invalid setting for who sees voter names.');
    if (!RESULTS_LEVELS.includes(results)) throw new Error('Invalid setting for who sees the results.');

    const seen = new Set<string>(), texts: string[] = [];
    for (const raw of Array.isArray(p.options) ? p.options : []) {
      const t = clip(raw, 120), k = t.toLowerCase();
      if (t && !seen.has(k)) { seen.add(k); texts.push(t); }
    }
    if (texts.length < 2) throw new Error('A poll needs at least two different options.');
    if (texts.length > 10) throw new Error('A poll can have at most 10 options.');

    const hours = Number(p.durationHours);
    const expires = hours > 0 && hours <= 24 * 90 ? new Date(Date.now() + hours * 3600_000).toISOString() : null;

    const ins = await sb.from('polls').insert({
      title, description, created_by: v.id, created_by_name: v.name, audience, names_visibility: names, results_visibility: results, expires_at: expires,
    }).select().single();
    fail(ins.error);
    const opt = await sb.from('poll_options').insert(texts.map((option_text, i) => ({ poll_id: ins.data.id, option_text, sort_order: i })));
    if (opt.error) { await sb.from('polls').delete().eq('id', ins.data.id); throw new Error(opt.error.message); }
    return (await build([ins.data], v, ''))[0];
  },

  async votePoll(p) {
    const v = await viewer(p);               // a bad userId fails here; no identity at all means a guest
    const poll = await loadPoll(p.pollId);
    if (!isOpen(poll)) throw new Error('This poll is closed.');
    if (!canVotePoll(poll, v)) throw new Error(v.role === 'guest' ? 'Please sign in to vote in this poll.' : 'This poll is not open to your role.');
    const { data: opt } = await sb.from('poll_options').select('id').eq('id', clip(p.optionId, 60)).eq('poll_id', poll.id).limit(1);
    if (!opt?.[0]) throw new Error('Please choose one of the options.');

    let row: any;
    const guestKey = clip(p.guestKey, 64);
    if (v.role === 'guest') {
      const name = clip(p.voterName, 60);
      if (name.length < 2) throw new Error('Please enter your name (at least 2 letters).');
      if (guestKey.length < 16) throw new Error('Your browser could not be identified. Reload the page and try again.');
      row = { poll_id: poll.id, option_id: p.optionId, guest_key: guestKey, voter_name: name };
    } else {
      row = { poll_id: poll.id, option_id: p.optionId, user_id: v.id, voter_name: v.name };
    }
    const r = await sb.from('poll_votes').insert(row);
    if (r.error) throw new Error(r.error.code === '23505' ? 'You have already voted in this poll.' : r.error.message);
    return (await build([poll], v, guestKey))[0];
  },

  /** Host or admin: close (active = false) or reopen (active = true; an expired poll loses its end time). */
  async setPollActive(p) {
    const v = await viewer(p);
    const poll = await loadPoll(p.pollId);
    if (!canManagePoll(poll, v)) throw new Error('Only the person who created the poll, or an admin, can do this.');
    const patch: any = { is_active: p.active === true || p.active === 'true' };
    if (patch.is_active) patch.expires_at = null;
    const r = await sb.from('polls').update(patch).eq('id', poll.id).select().single(); fail(r.error);
    return (await build([r.data], v, ''))[0];
  },

  async deletePoll(p) {
    const v = await viewer(p);
    const poll = await loadPoll(p.pollId);
    if (!canManagePoll(poll, v)) throw new Error('Only the person who created the poll, or an admin, can do this.');
    fail((await sb.from('polls').delete().eq('id', poll.id)).error);
    return { deleted: true };
  },
};
