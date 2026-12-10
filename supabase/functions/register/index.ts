// Public registration endpoint. Deploy with:  supabase functions deploy register --no-verify-jwt
// Actions: info, lookup (JSON)  |  submit, pay (multipart form with a photo)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readId, MODELS } from '../_shared/vision.mjs';
import { makeMailer } from '../_shared/mail.mjs';
import { parseVision, needsStronger, judge, normId, normName, hmacHex, sniffImage, validEmail } from '../_shared/idcheck.mjs';
import { receivedEmail, organizerEmail, entryLabel } from '../_shared/emails.mjs';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const env = (k: string) => Deno.env.get(k) || '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const BUCKET = 'reg-files', MAX_BYTES = 8 * 1024 * 1024;
const siteUrl = () => (env('SITE_URL') || 'https://challengematchday.vercel.app').replace(/\/$/, '');
const mail = makeMailer(env);
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const ext = (t: string) => t === 'image/png' ? 'png' : t === 'image/webp' ? 'webp' : 'jpg';
const clean = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

async function getEvent(slug: string) {
  const { data } = await db.from('reg_events').select('*').eq('slug', clean(slug, 40).toLowerCase()).maybeSingle();
  return data;
}
async function readImage(f: unknown) {
  if (!(f instanceof File) || !f.size) return null;
  if (f.size > MAX_BYTES) throw new Error('That photo is too large. Please use one under 8 MB.');
  const bytes = new Uint8Array(await f.arrayBuffer()), type = sniffImage(bytes);
  if (!type) throw new Error('Please upload a JPG, PNG or WEBP photo.');
  return { bytes, type };
}

async function info(slug: string) {
  const ev = await getEvent(slug); if (!ev) return json({ error: 'not_found' }, 404);
  const { count } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).neq('status', 'rejected');
  return json({ name: ev.name, event_date: ev.event_date, categories: ev.categories, fee_note: ev.fee_note, instructions: ev.instructions, open: ev.open,
    full: ev.max_entries ? (count || 0) >= ev.max_entries : false, delete_ids_after: ev.delete_ids_after });
}

async function findEntry(ev: any, no: unknown, email: unknown) {
  const n = parseInt(String(no ?? '').replace(/\D/g, ''), 10), em = clean(email, 200).toLowerCase();
  if (!n || !validEmail(em)) return null;
  const { data } = await db.from('reg_entries').select('*').eq('event_id', ev.id).eq('entry_no', n).eq('email', em).maybeSingle();
  return data;
}
const qrOf = (ev: any) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(ev.pay_qr || '') ? ev.pay_qr : '';
const publicEntry = (e: any, ev: any) => ({ entry_no: e.entry_no, label: entryLabel(e.entry_no), official_name: e.official_name, categories: e.categories, status: e.status,
  reject_reason: e.status === 'rejected' ? e.reject_reason : '', pay_status: e.pay_status, pay_reject_reason: e.pay_status === 'rejected' ? e.pay_reject_reason : '',
  payment_info: ev.payment_info, pay_qr: qrOf(ev), fee_note: ev.fee_note, event_name: ev.name });

async function lookup(b: any) {
  const ev = await getEvent(b.slug); if (!ev) return json({ error: 'not_found' }, 404);
  const e = await findEntry(ev, b.entry_no, b.email);
  return e ? json({ ok: true, entry: publicEntry(e, ev) }) : json({ error: 'no_match', message: 'We could not find that entry number with that email.' }, 404);
}

async function submit(fd: FormData) {
  if (clean(fd.get('website'), 50)) return json({ ok: true });                                   // honeypot: bots fill the hidden field
  const ev = await getEvent(String(fd.get('slug') || '')); if (!ev) return json({ error: 'not_found', message: 'This registration page was not found.' }, 404);
  if (!ev.open) return json({ error: 'closed', message: 'Registration is closed.' }, 409);
  const typed = clean(fd.get('typed_name'), 100), display = clean(fd.get('display_name'), 60), email = clean(fd.get('email'), 200).toLowerCase(), phone = clean(fd.get('phone'), 40);
  let cats: string[] = []; try { cats = JSON.parse(String(fd.get('categories') || '[]')); } catch { /* ignore */ }
  cats = (Array.isArray(cats) ? cats : []).map((c) => clean(c, 80)).filter((c) => (ev.categories || []).includes(c)).slice(0, 6);
  if (typed.length < 2) return json({ error: 'bad', message: 'Please type your full name.' }, 400);
  if (!validEmail(email)) return json({ error: 'bad', message: 'Please check your email address.' }, 400);
  if (String(fd.get('consent')) !== '1') return json({ error: 'bad', message: 'Please tick the consent box.' }, 400);
  if ((ev.categories || []).length && !cats.length) return json({ error: 'bad', message: 'Please choose at least one category.' }, 400);

  const { count: total } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).neq('status', 'rejected');
  if (ev.max_entries && (total || 0) >= ev.max_entries) return json({ error: 'full', message: 'This tournament is full.' }, 409);
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();                          // flood guard: one page cannot take more than 40 entries in 10 minutes
  const { count: recent } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).gt('created_at', since);
  if ((recent || 0) >= 40) return json({ error: 'busy', message: 'Lots of people are registering right now. Please try again in a few minutes.' }, 429);
  const { count: mine } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).eq('email', email).neq('status', 'rejected');
  if ((mine || 0) >= 3) return json({ error: 'limit', message: 'That email already has 3 entries.' }, 429);

  let img; try { img = await readImage(fd.get('id_file')); } catch (e) { return json({ error: 'bad', message: (e as Error).message }, 400); }
  if (!img) return json({ error: 'bad', message: 'Please upload a photo of your ID.' }, 400);
  const pepper = env('ID_HASH_PEPPER'); if (!pepper) return json({ error: 'server', message: 'Registration is not set up yet (missing ID_HASH_PEPPER).' }, 500);

  const entryId = crypto.randomUUID(), idPath = `${ev.id}/${entryId}/id.${ext(img.type)}`;
  const up = await db.storage.from(BUCKET).upload(idPath, img.bytes, { contentType: img.type, upsert: false });
  if (up.error) return json({ error: 'server', message: 'Could not save the photo. Please try again.' }, 500);

  // read the ID: the fast model first, then the stronger one only when the first was unsure
  let ocr: any = null, model = '';
  const key = env('ANTHROPIC_API_KEY');
  if (key && img.bytes.length < 4_900_000) {
    for (const m of [MODELS.fast, MODELS.strong]) {
      try { const r = parseVision(await readId({ apiKey: key, model: m, b64: b64(img.bytes), mediaType: img.type })); if (r && (!ocr || !needsStronger(r) || m === MODELS.strong)) { ocr = r; model = m; } if (r && !needsStronger(r)) break; } catch { /* try the next model */ }
    }
  }
  const verdict = judge({ typed, ocr, expiredToday: new Date().toISOString().slice(0, 10) });
  const idHash = ocr && ocr.id_number ? await hmacHex(pepper, 'id|' + normId(ocr.id_number)) : null;
  const ndHash = ocr && ocr.name && ocr.birthdate ? await hmacHex(pepper, 'nd|' + normName(ocr.name) + '|' + ocr.birthdate) : null;

  let dupOf: string | null = null;
  const ors = [idHash && `id_hash.eq.${idHash}`, ndHash && `name_dob_hash.eq.${ndHash}`].filter(Boolean).join(',');
  if (ors) { const { data: d } = await db.from('reg_entries').select('id').eq('event_id', ev.id).neq('status', 'rejected').or(ors).order('created_at').limit(1); if (d && d[0]) { dupOf = d[0].id; verdict.flags.push('duplicate_id'); verdict.status = 'needs_review'; } }

  const n = await db.rpc('reg_next_no', { p_event: ev.id });
  if (n.error || !n.data) { await db.storage.from(BUCKET).remove([idPath]); return json({ error: 'server', message: 'Could not create your entry number. Please try again.' }, 500); }
  const row = { id: entryId, event_id: ev.id, entry_no: n.data, typed_name: typed, display_name: display || typed, official_name: verdict.official, id_name: ocr ? ocr.name : '', id_type: ocr ? ocr.id_type : '',
    id_hash: idHash, name_dob_hash: ndHash, dob: ocr && ocr.birthdate ? ocr.birthdate : null, id_expiry: ocr && ocr.expiry ? ocr.expiry : null, email, phone, categories: cats,
    status: verdict.status, flags: verdict.flags, duplicate_of: dupOf, ocr_model: model, ocr_confidence: ocr ? ocr.confidence : null, id_path: idPath };
  const ins = await db.from('reg_entries').insert(row);
  if (ins.error) { await db.storage.from(BUCKET).remove([idPath]); return json({ error: 'server', message: 'Could not save your entry. Please try again.' }, 500); }

  const link = `${siteUrl()}/register.html?e=${ev.slug}&tab=pay&n=${row.entry_no}`;
  const sent = await mail(email, verdict.official, receivedEmail({ ev, e: row, differs: normName(typed) !== normName(verdict.official) && !!ocr, link }), ev.notify_email);
  if (!sent) await db.from('reg_entries').update({ mail_note: 'Confirmation email not sent' }).eq('id', entryId);
  if (ev.notify_email) await mail(ev.notify_email, '', organizerEmail({ ev, e: row }));
  return json({ ok: true, entry_no: row.entry_no, label: entryLabel(row.entry_no), official_name: row.official_name, needs_review: row.status === 'needs_review',
    name_changed: !!ocr && normName(typed) !== normName(row.official_name), unreadable: verdict.flags.includes('unreadable'), payment_info: ev.payment_info, pay_qr: qrOf(ev), fee_note: ev.fee_note });
}

async function pay(fd: FormData) {
  const ev = await getEvent(String(fd.get('slug') || '')); if (!ev) return json({ error: 'not_found' }, 404);
  const e = await findEntry(ev, fd.get('entry_no'), fd.get('email'));
  if (!e) return json({ error: 'no_match', message: 'We could not find that entry number with that email.' }, 404);
  if (e.status === 'rejected') return json({ error: 'bad', message: 'This entry was not accepted.' }, 409);
  if (e.pay_status === 'confirmed') return json({ error: 'bad', message: 'Your payment is already confirmed.' }, 409);
  let img; try { img = await readImage(fd.get('proof_file')); } catch (x) { return json({ error: 'bad', message: (x as Error).message }, 400); }
  if (!img) return json({ error: 'bad', message: 'Please upload a screenshot or photo of your payment.' }, 400);
  const path = `${ev.id}/${e.id}/pay-${Date.now()}.${ext(img.type)}`;
  const up = await db.storage.from(BUCKET).upload(path, img.bytes, { contentType: img.type, upsert: false });
  if (up.error) return json({ error: 'server', message: 'Could not save the photo. Please try again.' }, 500);
  if (e.pay_path) await db.storage.from(BUCKET).remove([e.pay_path]);
  const amt = parseFloat(String(fd.get('pay_amount') || '').replace(/[^0-9.]/g, ''));
  await db.from('reg_entries').update({ pay_status: 'submitted', pay_path: path, pay_ref: clean(fd.get('pay_ref'), 60), pay_amount: isFinite(amt) ? amt : null, pay_reject_reason: '' }).eq('id', e.id);
  if (ev.notify_email) await mail(ev.notify_email, '', { subject: `Payment proof: ${e.official_name} (${entryLabel(e.entry_no)})`, html: `<p><b>${e.official_name.replace(/</g, '&lt;')}</b> sent payment proof for ${ev.name.replace(/</g, '&lt;')}. Open the registrations page to confirm it.</p>` });
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const ct = req.headers.get('content-type') || '';
    if (ct.includes('multipart/form-data')) {
      const fd = await req.formData(), a = String(fd.get('action') || '');
      return a === 'submit' ? await submit(fd) : a === 'pay' ? await pay(fd) : json({ error: 'bad_action' }, 400);
    }
    const b = await req.json().catch(() => ({}));
    return b.action === 'info' ? await info(b.slug) : b.action === 'lookup' ? await lookup(b) : json({ error: 'bad_action' }, 400);
  } catch (_e) { return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500); }
});
