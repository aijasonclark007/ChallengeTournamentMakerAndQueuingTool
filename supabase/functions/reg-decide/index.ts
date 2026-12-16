// Organizer actions. Deploy with:  supabase functions deploy reg-decide
// Actions: decide (approve / reject / set back to review, emails the player), pay (confirm or refuse a payment, emails the player), purge (delete ID photos)
// The daily clean-up can also call it with header  x-cron-secret: <CRON_SECRET>  and body {"action":"purge","event_id":"expired"}.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { makeMailer } from '../_shared/mail.mjs';
import { hmacHex } from '../_shared/idcheck.mjs';
import { approvedEmail, rejectedEmail, paymentEmail, receivedEmail } from '../_shared/emails.mjs';
import { usageCached, alertAdmin, checkAndAlert } from '../_shared/usage.mjs';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-cron-secret', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const env = (k: string) => Deno.env.get(k) || '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const BUCKET = 'reg-files';
const mail0 = makeMailer(env);
// a team entry emails Player 1 and, when given, Player 2 too
const mailTeam = async (e: any, m: any, replyTo: string) => {
  const ok = await mail0(e.email, e.official_name, m, replyTo);
  if (e.p2_email && e.p2_email !== e.email) await mail0(e.p2_email, e.p2_official_name || '', m, replyTo);
  return ok;
};
const entryKey = async (id: string) => (await hmacHex(env('ID_HASH_PEPPER'), 'link|' + id)).slice(0, 32);
const clean = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

async function whoAmI(req: Request) {
  const auth = req.headers.get('authorization') || ''; if (!auth) return null;
  const c = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await c.auth.getUser(); return data && data.user ? data.user.id : null;
}
async function emailOf(req: Request) {
  const auth = req.headers.get('authorization') || ''; if (!auth) return '';
  const c = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await c.auth.getUser(); return data && data.user && data.user.email ? data.user.email.toLowerCase() : '';
}
const usageCtx = { db, get: env, mail: mail0 };
const later = (p: Promise<unknown>) => { try { (globalThis as any).EdgeRuntime.waitUntil(p); } catch { /* no background support: the work simply finishes with the request */ } };

async function purge(eventId: string, owner: string | null) {                   // owner = null means the scheduled clean-up (all expired events)
  let q = db.from('reg_events').select('id, delete_ids_after, owner');
  if (eventId === 'expired') q = q.lt('delete_ids_after', new Date().toISOString().slice(0, 10)); else q = q.eq('id', eventId);
  if (owner) q = q.eq('owner', owner);
  const { data: evs } = await q; let files = 0, entries = 0;
  for (const ev of evs || []) {
    const { data: rows } = await db.from('reg_entries').select('id, id_path, p2_id_path, pay_path').eq('event_id', ev.id).or('id_path.not.is.null,p2_id_path.not.is.null,pay_path.not.is.null');
    const paths = (rows || []).flatMap((r: any) => [r.id_path, r.p2_id_path, r.pay_path]).filter(Boolean);
    for (let i = 0; i < paths.length; i += 100) { const rm = await db.storage.from(BUCKET).remove(paths.slice(i, i + 100)); if (rm.error) return { error: 'storage' }; }
    if (rows && rows.length) { await db.from('reg_entries').update({ id_path: null, p2_id_path: null, pay_path: null, ids_deleted_at: new Date().toISOString() }).eq('event_id', ev.id).or('id_path.not.is.null,p2_id_path.not.is.null,pay_path.not.is.null'); }
    files += paths.length; entries += (rows || []).length;
  }
  return { ok: true, files, entries };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const cron = env('CRON_SECRET') && req.headers.get('x-cron-secret') === env('CRON_SECRET');
    const uid = cron ? null : await whoAmI(req);
    if (!cron && !uid) return json({ error: 'auth', message: 'Please sign in again.' }, 401);

    if (b.action === 'purge') {
      const r = await purge(String(b.event_id || ''), cron ? null : uid); return json(r, (r as any).error ? 500 : 200);
    }
    if (cron) return json({ error: 'bad_action' }, 400);

    if (b.action === 'usage') {                                                  // emails left today (everyone) and Supabase size (admin only)
      const u = await usageCached(usageCtx, true); await alertAdmin(usageCtx, u).catch(() => 0);
      const admin = !!env('ADMIN_EMAIL') && (await emailOf(req)) === env('ADMIN_EMAIL').trim().toLowerCase();
      return json({ ok: true, email: u.email, admin, supabase: admin ? u.supabase : null });
    }

    const { data: e } = await db.from('reg_entries').select('*').eq('id', String(b.id || '')).maybeSingle();
    if (!e) return json({ error: 'not_found' }, 404);
    const { data: ev } = await db.from('reg_events').select('*').eq('id', e.event_id).maybeSingle();
    if (!ev || ev.owner !== uid) return json({ error: 'forbidden' }, 403);

    if (b.action === 'sign') {                                                   // a short-lived link to one private photo of this entry (owner only)
      const which = String(b.which || 'id'), path = which === 'id2' ? e.p2_id_path : which === 'proof' ? e.pay_path : e.id_path;
      if (!path) return json({ error: 'gone', message: 'This photo has been deleted or was never saved.' }, 404);
      const s = await db.storage.from(BUCKET).createSignedUrl(path, 120);
      if (s.error || !s.data) return json({ error: 'gone', message: 'The photo file is missing in storage (' + (s.error ? s.error.message : 'no link') + ').' }, 404);
      return json({ ok: true, url: s.data.signedUrl });
    }
    if (b.action === 'decide') {
      const status = String(b.status); if (!['approved', 'rejected', 'needs_review', 'pending'].includes(status)) return json({ error: 'bad' }, 400);
      const reason = clean(b.reason, 300), official = clean(b.official_name, 120) || e.official_name;
      const official2 = e.p2_typed_name != null ? (clean(b.p2_official_name, 120) || e.p2_official_name) : null;
      const upd: Record<string, unknown> = { status, reviewed_at: new Date().toISOString(), official_name: official, reject_reason: status === 'rejected' ? reason : '' };
      if (official2 !== null) upd.p2_official_name = official2;
      const { error } = await db.from('reg_entries').update(upd).eq('id', e.id); if (error) return json({ error: 'server' }, 500);
      const row = { ...e, ...upd }; let emailed = false;
      if (status === 'approved' && e.status !== 'approved') emailed = await mailTeam(row, approvedEmail({ ev, e: row, link: `${(env('SITE_URL') || 'https://challengematchday.com').replace(/\/$/, '')}/register.html?e=${ev.slug}&tab=pay&n=${row.entry_no}&k=${await entryKey(row.id)}` }), ev.notify_email);
      if (status === 'rejected' && e.status !== 'rejected') emailed = await mailTeam(row, rejectedEmail({ ev, e: row, reason }), ev.notify_email);
      if ((status === 'approved' && e.status !== 'approved') || (status === 'rejected' && e.status !== 'rejected')) await db.from('reg_entries').update({ mail_note: emailed ? '' : 'Email not sent' }).eq('id', e.id);
      later(checkAndAlert(usageCtx));
      return json({ ok: true, emailed });
    }
    if (b.action === 'resend') {                                                  // send the email that matches the entry's current state again
      const siteUrl = (env('SITE_URL') || 'https://challengematchday.com').replace(/\/$/, '');
      const m = e.status === 'approved' ? approvedEmail({ ev, e, link: `${siteUrl}/register.html?e=${ev.slug}&tab=pay&n=${e.entry_no}&k=${await entryKey(e.id)}` }) : e.status === 'rejected' ? rejectedEmail({ ev, e, reason: e.reject_reason })
        : receivedEmail({ ev, e, differs: false, link: `${siteUrl}/register.html?e=${ev.slug}&tab=pay&n=${e.entry_no}&k=${await entryKey(e.id)}` });
      const emailed = await mailTeam(e, m, ev.notify_email);
      if (emailed) await db.from('reg_entries').update({ mail_note: '' }).eq('id', e.id);
      return json({ ok: true, emailed });
    }
    if (b.action === 'pay') {
      const ok = b.ok === true, reason = clean(b.reason, 300);
      const upd = ok ? { pay_status: 'confirmed', paid_at: new Date().toISOString(), pay_reject_reason: '' } : { pay_status: 'rejected', pay_reject_reason: reason };
      const { error } = await db.from('reg_entries').update(upd).eq('id', e.id); if (error) return json({ error: 'server' }, 500);
      const emailed = await mailTeam(e, paymentEmail({ ev, e, ok, reason }), ev.notify_email);
      if (!emailed) await db.from('reg_entries').update({ mail_note: 'Payment email not sent' }).eq('id', e.id);
      later(checkAndAlert(usageCtx));
      return json({ ok: true, emailed });
    }
    return json({ error: 'bad_action' }, 400);
  } catch (_e) { return json({ error: 'server' }, 500); }
});
