// Sends one email through Brevo's API. Returns true/false and never throws (an email problem must not lose a registration).
export async function sendMail({ apiKey, senderEmail, senderName, replyTo, to, toName, subject, html, fetchFn = fetch }) {
  if (!apiKey || !senderEmail || !to) return false;
  try {
    const r = await fetchFn('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { email: senderEmail, name: senderName || 'Challenge Match Day' }, to: [{ email: to, name: toName || undefined }],
        replyTo: replyTo ? { email: replyTo } : undefined, subject, htmlContent: html }),
    });
    return r.ok;
  } catch { return false; }
}
