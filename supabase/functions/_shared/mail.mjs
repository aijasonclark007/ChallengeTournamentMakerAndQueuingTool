// One place that sends an email (Brevo). mail(to, toName, {subject, html, fromName?}, replyTo) -> true/false
// fromName (optional) replaces the default sender name, e.g. the tournament's name. The sender address never changes.
import { sendMail as brevoSend } from './brevo.mjs';

export function makeMailer(get, fetchFn = fetch) {
  return async (to, toName, m, replyTo = '') =>
    brevoSend({ apiKey: get('BREVO_API_KEY'), senderEmail: get('BREVO_SENDER_EMAIL'), senderName: m.fromName || get('BREVO_SENDER_NAME'), replyTo: replyTo || get('BREVO_REPLY_TO') || '', to, toName, subject: m.subject, html: m.html, fetchFn });
}
