/**
 * Gmail relay for the registration system.
 * The Supabase function "register" calls this web app to send each email from YOUR Gmail account.
 *
 * Setup (once):
 *  1. script.google.com > New project > paste this file > save.
 *  2. Run setup() once and allow the permissions it asks for (it creates a secret and checks your email quota).
 *  3. Project Settings > Script properties: copy the value of RELAY_SECRET (you will paste it into Supabase as GMAIL_RELAY_SECRET).
 *  4. Deploy > New deployment > type "Web app" > Execute as: Me > Who has access: Anyone > Deploy. Copy the Web app URL (GMAIL_RELAY_URL).
 * Anyone with the URL still needs the secret, so nobody else can send mail through it.
 * Free Gmail allows 100 email recipients a day through Apps Script (Google Workspace: 1,500). The system marks any entry whose email
 * could not be sent so you can resend it the next day.
 */
const MAX_HTML = 100000;

function doPost(e) {
  try {
    const secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET');
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!secret || d.secret !== secret) return out_({ ok: false, error: 'auth' });
    const to = String(d.to || '').trim(), subject = String(d.subject || '').trim().slice(0, 200), html = String(d.html || '');
    if (!/^[^\s@,;]{1,64}@[^\s@,;]+\.[^\s@,;]{2,}$/.test(to) || !subject || !html || html.length > MAX_HTML) return out_({ ok: false, error: 'bad_request' });
    if (MailApp.getRemainingDailyQuota() < 1) return out_({ ok: false, error: 'quota' });
    const msg = { to: to, subject: subject, htmlBody: html, body: html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, ''), name: String(d.name || 'Registration').slice(0, 80) };
    const rt = String(d.replyTo || '').trim(); if (/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(rt)) msg.replyTo = rt;
    MailApp.sendEmail(msg);
    return out_({ ok: true, left: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err).slice(0, 120) });
  }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run once. Creates the secret (shown in Project Settings > Script properties) and triggers Google's permission prompt.
function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('RELAY_SECRET')) p.setProperty('RELAY_SECRET', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('Email quota left today: ' + MailApp.getRemainingDailyQuota() + '. Copy RELAY_SECRET from Project Settings > Script properties.');
}
