// session.ts - signed session tokens for Super Admin actions (HMAC-SHA256).
// Needs the Supabase secret SESSION_SECRET (at least 32 random characters). Only the Super Admin gets a token.
const enc = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function hmacKey() {
  const s = Deno.env.get('SESSION_SECRET') ?? '';
  if (s.length < 32) throw new Error('Server setting SESSION_SECRET is missing or shorter than 32 characters.');
  return crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signSession(userId: string, hours = 8): Promise<string> {
  const payload = b64u(enc.encode(JSON.stringify({ u: userId, exp: Math.floor(Date.now() / 1000) + hours * 3600 })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(payload)));
  return payload + '.' + b64u(sig);
}

/** Returns the user id inside a valid, unexpired token. Throws otherwise. */
export async function verifySession(token: unknown): Promise<string> {
  const bad = new Error('Super Admin session required. Please sign in again.');
  const [payload, sig] = String(token ?? '').split('.');
  if (!payload || !sig) throw bad;
  let ok = false, data: any;
  try {
    ok = await crypto.subtle.verify('HMAC', await hmacKey(), fromB64u(sig), enc.encode(payload));
    data = JSON.parse(new TextDecoder().decode(fromB64u(payload)));
  } catch (e) { if ((e as Error).message.includes('SESSION_SECRET')) throw e; throw bad; }
  if (!ok || !data?.u) throw bad;
  if (Number(data.exp) < Date.now() / 1000) throw new Error('Your session has expired. Please sign in again.');
  return String(data.u);
}
