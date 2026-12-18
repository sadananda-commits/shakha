// links_rules.ts - checks for Useful Links, free of imports so they can be tested on their own.

export const clip = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

/** Accepts https/http links, bare domains (www.example.org) and internal paths (/gallery). Everything else is refused. */
export function cleanUrl(input: unknown): string {
  let s = clip(input, 600);
  if (!s) throw new Error('Please enter the link address.');
  if (/^\/(?!\/)[^\s]*$/.test(s)) return s;                                 // internal page, e.g. /gallery
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[\w-]+(\.[\w-]+)+(\/|\?|#|$)/.test(s)) s = 'https://' + s;
  let u: URL;
  try { u = new URL(s); } catch { throw new Error('That does not look like a valid link.'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Only http(s) links or pages of this site (starting with /) are allowed.');
  return u.href;
}
