// mail.ts - email through Resend (https://resend.com). Needs the secrets RESEND_API_KEY and MAIL_FROM.
export const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function sendMail(to: string, subject: string, html: string, text: string) {
  const key = Deno.env.get('RESEND_API_KEY'); const from = Deno.env.get('MAIL_FROM');
  if (!key || !from) throw new Error('Email is not configured (RESEND_API_KEY / MAIL_FROM).');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });
  if (!r.ok) throw new Error('Email provider error: ' + (await r.text()));
}
