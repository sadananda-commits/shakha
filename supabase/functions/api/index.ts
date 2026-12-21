// HSS Denmark Portal API — Supabase Edge Function.
// Same contract as the old Apps Script web app: POST/GET with an "action" field, answers {success, data} or {success:false, error}.
import { actions as directory } from './directory.ts';
import { actions as gallery } from './gallery.ts';
import { resetCache, sb } from './lib.ts';
import { publicActions } from './public.ts';
import { accountActions } from './account.ts';
import { coordinatorActions } from './coordinator.ts';
import { activityActions } from './activities.ts';
import { adminActions } from './admin.ts';
import { roleActions } from './roles.ts';
import { actions as planning } from './planning.ts';
import { actions as documentsActions } from "./documents.ts";
import { actions as pollActions } from "./polls.ts";
import { actions as linkActions } from "./links.ts";
import { actions as securityActions } from "./security.ts";
import { actions as superAdminActions } from "./superadmin.ts";
import { actions as visitActions } from './visits.ts';


const registry: Record<string, (p: any) => Promise<any>> = {
  ...publicActions, ...accountActions, ...coordinatorActions, ...activityActions, ...adminActions, ...roleActions,
  ...planning, ...directory, ...gallery, ...documentsActions, ...pollActions, ...linkActions, ...securityActions, ...superAdminActions,
  ...visitActions,
};

// For these actions userId names the person being changed, not the caller.
const USERID_IS_TARGET = new Set(['setUserRole', 'approveRegistration', 'rejectRegistration']);

/** A disabled account stops working at once, even in a browser that is still signed in. */
async function assertNotDisabled(action: string, p: any) {
  const id = String(p.userId ?? '').trim();
  if (!id || USERID_IS_TARGET.has(action) || action.startsWith('sa')) return;
  const { data } = await sb.from('users').select('account_status').eq('user_id', id).limit(1);
  if (data?.[0]?.account_status === 'Disabled') throw new Error('Your account has been disabled. Please contact the portal administrator.');
}
const CORS = {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  resetCache();
  try {
    let params: any = {};
    if (req.method === 'POST') { const t = await req.text(); params = t ? JSON.parse(t) : {}; }
    else params = Object.fromEntries(new URL(req.url).searchParams);
    if (!params.action) return json({ success: false, error: 'Missing "action" parameter.' });
    const handler = registry[params.action];
    if (!handler) return json({ success: false, error: 'Unknown action: ' + params.action });
    await assertNotDisabled(params.action, params);
    const result = await handler(params);
    if (result && typeof result === 'object' && '__text' in result)               // approve / reject pages
      return new Response(result.__text, { headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
    return json({ success: true, data: result });
  } catch (e) {
    return json({ success: false, error: (e as Error).message || String(e) });
  }
});
