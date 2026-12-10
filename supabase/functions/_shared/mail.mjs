// One place that decides how an email is sent.
//  - GMAIL_RELAY_URL + GMAIL_RELAY_SECRET set  -> your Gmail, through the Apps Script relay (apps-script/MailRelay.gs)
//  - otherwise BREVO_API_KEY + BREVO_SENDER_EMAIL -> Brevo
import { sendMail as brevoSend } from './brevo.mjs';

export async function sendViaRelay({ url, secret, to, toName, subject, html, replyTo, senderName, fetchFn = fetch }) {
  if (!url || !secret || !to) return { ok: false, error: 'not_configured' };
  try {
    const r = await fetchFn(url, { method: 'POST', redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret, to, subject, html, replyTo: replyTo || '', name: senderName || 'Registration' }) });
    const j = await r.json().catch(() => null);
    return j && j.ok ? { ok: true } : { ok: false, error: (j && j.error) || 'http ' + r.status };
  } catch { return { ok: false, error: 'network' }; }
}

// returns mail(to, toName, {subject, html}, replyTo) -> true/false
export function makeMailer(get, fetchFn = fetch) {
  return async (to, toName, m, replyTo = '') => {
    const rt = replyTo || get('BREVO_REPLY_TO') || '';
    if (get('GMAIL_RELAY_URL')) return (await sendViaRelay({ url: get('GMAIL_RELAY_URL'), secret: get('GMAIL_RELAY_SECRET'), to, toName, subject: m.subject, html: m.html, replyTo: rt, senderName: get('BREVO_SENDER_NAME') || 'Challenge Match Day', fetchFn })).ok;
    return brevoSend({ apiKey: get('BREVO_API_KEY'), senderEmail: get('BREVO_SENDER_EMAIL'), senderName: get('BREVO_SENDER_NAME'), replyTo: rt, to, toName, subject: m.subject, html: m.html, fetchFn });
  };
}
