// Public registration endpoint. Deploy with:  supabase functions deploy register --no-verify-jwt
// Actions: info, lookup (JSON)  |  submit, pay (multipart form with a photo)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readId, MODELS } from '../_shared/vision.mjs';
import { makeMailer } from '../_shared/mail.mjs';
import { checkAndAlert } from '../_shared/usage.mjs';
import { parseVision, needsStronger, judge, normId, normName, hmacHex, sniffImage, validEmail } from '../_shared/idcheck.mjs';
import { receivedEmail, organizerEmail, entryLabel, currencyOf } from '../_shared/emails.mjs';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const env = (k: string) => Deno.env.get(k) || '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const BUCKET = 'reg-files', MAX_BYTES = 8 * 1024 * 1024;
const siteUrl = () => (env('SITE_URL') || 'https://challengematchday.com').replace(/\/$/, '');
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

const checkOf = (ev: any) => { const v = ev && ev.cat_fees ? ev.cat_fees._ai : ''; return v === 'on' ? 'ai' : v === 'basic' ? 'basic' : 'off'; };   // how IDs are checked: AI reads them, Basic = the player's phone says if it looks readable, Off = the organizer looks
const hintOf = (v: any) => { const t = String(v || ''); return t === 'ok' || t === 'unclear' ? t : ''; };
const aiOf = (ev: any) => !!(ev && ev.cat_fees && ev.cat_fees._ai === 'on');   // AI reads the ID photos (default: off, the organizer checks the photos by eye)
const singleOf = (ev: any) => !!(ev && ev.cat_fees && ev.cat_fees._mode === 'single');   // blind pairing: one player per entry
const feesOf = (ev: any) => { const o: Record<string, number> = {}, f = ev.cat_fees && typeof ev.cat_fees === 'object' ? ev.cat_fees : {}; for (const c of ev.categories || []) { const n = Number(f[c]); if (isFinite(n) && n > 0) o[c] = n; } return o; };
async function info(slug: string) {
  const ev = await getEvent(slug); if (!ev) return json({ error: 'not_found' }, 404);
  const { count } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).neq('status', 'rejected');
  return json({ name: ev.name, event_date: ev.event_date, categories: ev.categories, cat_fees: feesOf(ev), currency: currencyOf(ev), mode: singleOf(ev) ? 'single' : 'teams', ai: aiOf(ev), check: checkOf(ev), fee_note: ev.fee_note, instructions: ev.instructions, open: ev.open,
    full: ev.max_entries ? (count || 0) >= ev.max_entries : false, delete_ids_after: ev.delete_ids_after });
}

// the private link in the player's email carries a key made from the entry id, so the page can open the entry without typing the email again
const entryKey = async (id: string) => (await hmacHex(env('ID_HASH_PEPPER'), 'link|' + id)).slice(0, 32);
async function findEntry(ev: any, no: unknown, email: unknown, key: unknown = '') {
  const n = parseInt(String(no ?? '').replace(/\D/g, ''), 10), em = clean(email, 200).toLowerCase(), k = clean(key, 64);
  if (!n) return null;
  if (k) {
    const { data: byKey } = await db.from('reg_entries').select('*').eq('event_id', ev.id).eq('entry_no', n).maybeSingle();
    return byKey && k === await entryKey(byKey.id) ? byKey : null;
  }
  if (!validEmail(em)) return null;
  const { data } = await db.from('reg_entries').select('*').eq('event_id', ev.id).eq('entry_no', n).eq('email', em).maybeSingle();
  if (data) return data;
  const { data: d2 } = await db.from('reg_entries').select('*').eq('event_id', ev.id).eq('entry_no', n).eq('p2_email', em).maybeSingle();      // Player 2 can look the team up too
  return d2;
}
const qrOf = (ev: any) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(ev.pay_qr || '') ? ev.pay_qr : '';
const publicEntry = (e: any, ev: any) => ({ entry_no: e.entry_no, label: entryLabel(e.entry_no), official_name: e.official_name, p2_official_name: e.p2_official_name || '', categories: e.categories, fee_due: e.fee_due, status: e.status,
  reject_reason: e.status === 'rejected' ? e.reject_reason : '', pay_status: e.pay_status, pay_reject_reason: e.pay_status === 'rejected' ? e.pay_reject_reason : '',
  payment_info: ev.payment_info, pay_qr: qrOf(ev), fee_note: ev.fee_note, currency: currencyOf(ev), event_name: ev.name });

async function lookup(b: any) {
  const ev = await getEvent(b.slug); if (!ev) return json({ error: 'not_found' }, 404);
  const e = await findEntry(ev, b.entry_no, b.email, b.key);
  return e ? json({ ok: true, entry: publicEntry(e, ev) }) : json({ error: 'no_match', message: 'We could not find that entry number with that email.' }, 404);
}

async function scan(typed: string, img: { bytes: Uint8Array; type: string }, pepper: string, useAi: boolean, hint = '') {
  if (!useAi) { const flag = hint === 'ok' ? 'phone_ok' : hint === 'unclear' ? 'phone_unclear' : 'manual'; return { ocr: null, model: '', verdict: { flags: [flag], status: flag === 'phone_unclear' ? 'needs_review' : 'pending', official: String(typed || '').trim(), relation: 'none' }, idHash: null, ndHash: null }; }   // AI off: nothing is sent anywhere, the organizer looks at the photo
  // read the ID: the fast model first, then the stronger one only when the first was unsure
  let ocr: any = null, model = '';
  const key = env('ANTHROPIC_API_KEY'), t0 = Date.now();
  if (key && img.bytes.length < 4_900_000) {
    for (const m of [MODELS.fast, MODELS.strong]) {
      if (m === MODELS.strong && (Date.now() - t0 > 25_000 || (ocr && ocr.legible && ocr.is_government_id === false))) break;   // out of time, or clearly not an ID (a t-shirt): a second look will not change that
      try { const r = parseVision(await readId({ apiKey: key, model: m, b64: b64(img.bytes), mediaType: img.type })); if (r && (!ocr || !needsStronger(r) || m === MODELS.strong)) { ocr = r; model = m; } if (r && !needsStronger(r)) break; } catch { /* try the next model */ }
    }
  }
  const verdict = judge({ typed, ocr, expiredToday: new Date().toISOString().slice(0, 10) });
  const idHash = ocr && ocr.id_number ? await hmacHex(pepper, 'id|' + normId(ocr.id_number)) : null;
  const ndHash = ocr && ocr.name && ocr.birthdate ? await hmacHex(pepper, 'nd|' + normName(ocr.name) + '|' + ocr.birthdate) : null;
  return { ocr, model, verdict, idHash, ndHash };
}
// someone with the same ID already in the SAME category (a person may enter other categories with other partners)
async function sameCategoryDup(ev: any, cat: string, idHash: string | null, ndHash: string | null) {
  const ors = [idHash && `id_hash.eq.${idHash}`, idHash && `p2_id_hash.eq.${idHash}`, ndHash && `name_dob_hash.eq.${ndHash}`, ndHash && `p2_name_dob_hash.eq.${ndHash}`].filter(Boolean).join(',');
  if (!ors) return null;
  let q = db.from('reg_entries').select('id').eq('event_id', ev.id).neq('status', 'rejected').or(ors);
  if (cat) q = q.contains('categories', [cat]);
  const { data } = await q.order('created_at').limit(1); return data && data[0] ? data[0].id : null;
}

// What the player sees after registering (also used when a retry finds the entry that was already saved)
function doneBody(row: any, ev: any) {
  const differs1 = !!row.id_name && normName(row.typed_name) !== normName(row.official_name), differs2 = !!row.p2_id_name && normName(row.p2_typed_name || '') !== normName(row.p2_official_name || '');
  return { ok: true, entry_no: row.entry_no, label: entryLabel(row.entry_no), official_name: row.official_name, p2_official_name: row.p2_official_name, needs_review: row.status === 'needs_review',
    name_changed: differs1, name_changed2: differs2, unreadable: (row.flags || []).includes('unreadable') || (row.p2_flags || []).includes('unreadable'), fee_due: row.fee_due, payment_info: ev.payment_info, pay_qr: qrOf(ev), fee_note: ev.fee_note, currency: currencyOf(ev) };
}

async function submit(fd: FormData) {
  if (clean(fd.get('website'), 50)) return json({ ok: true });                                   // honeypot: bots fill the hidden field
  const ev = await getEvent(String(fd.get('slug') || '')); if (!ev) return json({ error: 'not_found', message: 'This registration page was not found.' }, 404);
  if (!ev.open) return json({ error: 'closed', message: 'Registration is closed.' }, 409);
  const typed = clean(fd.get('typed_name'), 100), display = clean(fd.get('display_name'), 60), email = clean(fd.get('email'), 200).toLowerCase(), phone = clean(fd.get('phone'), 40);
  const typed2 = clean(fd.get('p2_typed_name'), 100), email2 = clean(fd.get('p2_email'), 200).toLowerCase(), phone2 = clean(fd.get('p2_phone'), 40);
  let cat = clean(fd.get('category'), 80);
  if (!cat) { try { const a = JSON.parse(String(fd.get('categories') || '[]')); if (Array.isArray(a) && a[0]) cat = clean(a[0], 80); } catch { /* ignore */ } }
  if ((ev.categories || []).length && !(ev.categories || []).includes(cat)) return json({ error: 'bad', message: 'Please choose one category.' }, 400);
  if (typed.length < 2) return json({ error: 'bad', message: 'Please type Player 1\'s full name.' }, 400);
  const single = singleOf(ev);
  if (!single && typed2.length < 2) return json({ error: 'bad', message: 'Please type Player 2\'s full name.' }, 400);
  if (!validEmail(email)) return json({ error: 'bad', message: 'Please check your email address.' }, 400);
  if (email2 && !validEmail(email2)) return json({ error: 'bad', message: 'Please check Player 2\'s email address, or leave it empty.' }, 400);
  if (String(fd.get('consent')) !== '1') return json({ error: 'bad', message: 'Please tick the consent box.' }, 400);

  // Retry guard: if the phone gave up waiting (or the player tapped Register twice) the first try may already have been saved.
  // Same email + same typed name(s) + same category within 10 minutes = the same entry: give back that one instead of making (and scanning) a second.
  { let q = db.from('reg_entries').select('*').eq('event_id', ev.id).eq('email', email).eq('typed_name', typed).neq('status', 'rejected').gt('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());
    if (cat) q = q.contains('categories', [cat]);
    if (!single) q = q.eq('p2_typed_name', typed2);
    const { data: again } = await q.order('created_at', { ascending: false }).limit(1);
    if (again && again[0]) return json(doneBody(again[0], ev));
  }
  const { count: total } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).neq('status', 'rejected');
  if (ev.max_entries && (total || 0) >= ev.max_entries) return json({ error: 'full', message: 'This tournament is full.' }, 409);
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();                          // flood guard: one page cannot take more than 40 entries in 10 minutes
  const { count: recent } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).gt('created_at', since);
  if ((recent || 0) >= 40) return json({ error: 'busy', message: 'Lots of people are registering right now. Please try again in a few minutes.' }, 429);
  const { count: mine } = await db.from('reg_entries').select('id', { count: 'exact', head: true }).eq('event_id', ev.id).eq('email', email).neq('status', 'rejected');
  if ((mine || 0) >= 3) return json({ error: 'limit', message: 'That email already has 3 entries.' }, 429);

  let img1, img2; try { img1 = await readImage(fd.get('id_file')); img2 = single ? null : await readImage(fd.get('p2_id_file')); } catch (e) { return json({ error: 'bad', message: (e as Error).message }, 400); }
  if (!img1) return json({ error: 'bad', message: 'Please upload a photo of Player 1\'s ID.' }, 400);
  if (!single && !img2) return json({ error: 'bad', message: 'Please upload a photo of Player 2\'s ID.' }, 400);
  const pepper = env('ID_HASH_PEPPER'); if (!pepper) return json({ error: 'server', message: 'Registration is not set up yet (missing ID_HASH_PEPPER).' }, 500);

  const entryId = crypto.randomUUID(), idPath = `${ev.id}/${entryId}/id.${ext(img1.type)}`, idPath2 = img2 ? `${ev.id}/${entryId}/id2.${ext(img2.type)}` : '';
  const up1 = await db.storage.from(BUCKET).upload(idPath, img1.bytes, { contentType: img1.type, upsert: false });
  const up2 = up1.error || !img2 ? up1 : await db.storage.from(BUCKET).upload(idPath2, img2.bytes, { contentType: img2.type, upsert: false });
  if (up1.error || up2.error) { await db.storage.from(BUCKET).remove([idPath, idPath2].filter(Boolean)); return json({ error: 'server', message: 'Could not save the photos. Please try again.' }, 500); }

  const useAi = aiOf(ev);
  const [p1, p2] = await Promise.all([scan(typed, img1, pepper, useAi, checkOf(ev) === 'basic' ? hintOf(fd.get('ocr_hint')) : ''), single ? Promise.resolve({ verdict: { flags: [] as string[], status: 'ok', official: '' }, ocr: null, idHash: null, ndHash: null, model: '' }) : scan(typed2, img2, pepper, useAi, checkOf(ev) === 'basic' ? hintOf(fd.get('p2_ocr_hint')) : '')]);
  const flags1 = [...p1.verdict.flags], flags2 = [...p2.verdict.flags]; let status = p1.verdict.status === 'needs_review' || p2.verdict.status === 'needs_review' ? 'needs_review' : p1.verdict.status;
  if ((p1.idHash && p1.idHash === p2.idHash) || (p1.ndHash && p1.ndHash === p2.ndHash)) { flags1.push('same_person'); flags2.push('same_person'); status = 'needs_review'; }   // both IDs belong to one person
  const dup1 = await sameCategoryDup(ev, cat, p1.idHash, p1.ndHash), dup2 = single ? null : await sameCategoryDup(ev, cat, p2.idHash, p2.ndHash);
  if (dup1) { flags1.push('duplicate_id'); status = 'needs_review'; } if (dup2) { flags2.push('duplicate_id'); status = 'needs_review'; }

  const n = await db.rpc('reg_next_no', { p_event: ev.id });
  if (n.error || !n.data) { await db.storage.from(BUCKET).remove([idPath, idPath2].filter(Boolean)); return json({ error: 'server', message: 'Could not create your entry number. Please try again.' }, 500); }
  const fee = Number((ev.cat_fees || {})[cat]); 
  const row: any = { id: entryId, event_id: ev.id, entry_no: n.data, typed_name: typed, display_name: display || typed, official_name: p1.verdict.official, id_name: p1.ocr ? p1.ocr.name : '', id_type: p1.ocr ? p1.ocr.id_type : '',
    id_hash: p1.idHash, name_dob_hash: p1.ndHash, dob: p1.ocr && p1.ocr.birthdate ? p1.ocr.birthdate : null, id_expiry: p1.ocr && p1.ocr.expiry ? p1.ocr.expiry : null, email, phone, categories: cat ? [cat] : [],
    status, flags: flags1, duplicate_of: dup1, ocr_model: p1.model, ocr_confidence: p1.ocr ? p1.ocr.confidence : null, id_path: idPath, fee_due: isFinite(fee) && fee > 0 ? fee : null,
    p2_typed_name: typed2, p2_official_name: p2.verdict.official, p2_id_name: p2.ocr ? p2.ocr.name : '', p2_id_type: p2.ocr ? p2.ocr.id_type : '', p2_id_hash: p2.idHash, p2_name_dob_hash: p2.ndHash,
    p2_dob: p2.ocr && p2.ocr.birthdate ? p2.ocr.birthdate : null, p2_id_expiry: p2.ocr && p2.ocr.expiry ? p2.ocr.expiry : null, p2_email: email2 || null, p2_phone: phone2, p2_ocr_model: p2.model,
    p2_ocr_confidence: p2.ocr ? p2.ocr.confidence : null, p2_id_path: idPath2, p2_flags: flags2 };
  if (single) for (const k of Object.keys(row)) if (k.startsWith('p2_')) delete row[k];     // blind pairing: no partner columns
  const ins = await db.from('reg_entries').insert(row);
  if (ins.error) { await db.storage.from(BUCKET).remove([idPath, idPath2].filter(Boolean)); return json({ error: 'server', message: 'Could not save your entry. Please try again.' }, 500); }

  const link = `${siteUrl()}/register.html?e=${ev.slug}&tab=pay&n=${row.entry_no}&k=${await entryKey(row.id)}`;
  const differs1 = normName(typed) !== normName(row.official_name) && !!p1.ocr, differs2 = normName(typed2) !== normName(row.p2_official_name) && !!p2.ocr;
  const m = receivedEmail({ ev, e: row, differs: differs1, link });
  const sent = await mail(email, row.official_name, m, ev.notify_email);
  if (email2 && email2 !== email) await mail(email2, row.p2_official_name, m, ev.notify_email);
  if (!sent) await db.from('reg_entries').update({ mail_note: 'Confirmation email not sent' }).eq('id', entryId);
  if (ev.notify_email) await mail(ev.notify_email, '', organizerEmail({ ev, e: row, link: `${siteUrl()}/registrations.html${ev.tournament_id ? '?t=' + ev.tournament_id : ''}` }));
  try { (globalThis as any).EdgeRuntime.waitUntil(checkAndAlert({ db, get: env, mail })); } catch { /* admin usage warning runs in the background when the platform allows it */ }
  return json(doneBody(row, ev));
}

async function pay(fd: FormData) {
  const ev = await getEvent(String(fd.get('slug') || '')); if (!ev) return json({ error: 'not_found' }, 404);
  const e = await findEntry(ev, fd.get('entry_no'), fd.get('email'), fd.get('key'));
  if (!e) return json({ error: 'no_match', message: 'We could not find that entry number with that email.' }, 404);
  if (e.status === 'rejected') return json({ error: 'bad', message: 'This entry was not accepted.' }, 409);
  if (e.status !== 'approved') return json({ error: 'bad', message: 'Payment opens once your entry is approved. We will email you.' }, 409);
  if (e.pay_status === 'confirmed') return json({ error: 'bad', message: 'Your payment is already confirmed.' }, 409);
  let img; try { img = await readImage(fd.get('proof_file')); } catch (x) { return json({ error: 'bad', message: (x as Error).message }, 400); }
  if (!img) return json({ error: 'bad', message: 'Please upload a screenshot or photo of your payment.' }, 400);
  const path = `${ev.id}/${e.id}/pay-${Date.now()}.${ext(img.type)}`;
  const up = await db.storage.from(BUCKET).upload(path, img.bytes, { contentType: img.type, upsert: false });
  if (up.error) return json({ error: 'server', message: 'Could not save the photo. Please try again.' }, 500);
  if (e.pay_path) await db.storage.from(BUCKET).remove([e.pay_path]);
  const amt = parseFloat(String(fd.get('pay_amount') || '').replace(/[^0-9.]/g, ''));
  await db.from('reg_entries').update({ pay_status: 'submitted', pay_path: path, pay_ref: clean(fd.get('pay_ref'), 60), pay_amount: isFinite(amt) ? amt : null, pay_reject_reason: '' }).eq('id', e.id);
  if (ev.notify_email) await mail(ev.notify_email, '', { subject: `Payment proof: ${e.official_name}${e.p2_official_name ? ' & ' + e.p2_official_name : ''} (${entryLabel(e.entry_no)})`, html: `<p><b>${(e.official_name + (e.p2_official_name ? ' & ' + e.p2_official_name : '')).replace(/</g, '&lt;')}</b> sent payment proof for ${ev.name.replace(/</g, '&lt;')}. Open the registrations page to confirm it.</p>` });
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
