// Usage warnings: how many emails Brevo will still send today, and how full the Supabase database and photo storage are.
// Used by the organizer page (action "usage") and, quietly after registrations, to email the app admin once per level per day.
export const FREE_DAILY_EMAILS = 300;

// Brevo free plans report the emails left today as plan credits of type "sendLimit". Paid plans have another meaning, so no limit is assumed for them.
export async function brevoAccount({ apiKey, fetchFn = fetch }) {
  const none = reason => ({ known: false, remaining: null, limit: null, reason });
  if (!apiKey) return none('no_key');
  try {
    const r = await fetchFn('https://api.brevo.com/v3/account', { headers: { 'api-key': apiKey, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return none('brevo_http_' + r.status);
    const j = await r.json(), p = (j.plan || []).find(x => x.creditsType === 'sendLimit');
    if (!p) return none('no_daily_limit_in_plan:' + (j.plan || []).map(x => x.type + '/' + x.creditsType).join(',').slice(0, 80));
    const limit = p.type === 'free' ? FREE_DAILY_EMAILS : null;
    return limit === null ? none('paid_plan') : { known: true, remaining: Number(p.credits), limit };
  } catch (e) { return none('network'); }
}
// ok / warn (20% left) / critical (5% left) / full (none left)
export function emailLevel(remaining, limit) {
  if (limit == null || remaining == null || Number.isNaN(remaining)) return 'ok';
  if (remaining <= 0) return 'full';
  if (remaining <= Math.max(5, Math.ceil(limit * 0.05))) return 'critical';
  if (remaining <= Math.ceil(limit * 0.2)) return 'warn';
  return 'ok';
}
export function sizeLevel(used, limit) {
  if (!limit) return 'ok';
  const r = used / limit; return r >= 0.95 ? 'critical' : r >= 0.8 ? 'warn' : 'ok';
}
const MB = 1024 * 1024;
export async function readUsage({ db, get, fetchFn = fetch }) {
  const acct = await brevoAccount({ apiKey: get('BREVO_API_KEY'), fetchFn });
  const email = acct ? { ...acct, level: emailLevel(acct.remaining, acct.limit) } : null;
  let sb = null;
  try {
    const { data } = await db.rpc('app_usage');
    if (data) {
      const dbLim = Number(get('DB_LIMIT_MB')) || 500, stLim = Number(get('STORAGE_LIMIT_MB')) || 1024, dbMb = Math.round(data.db_bytes / MB), stMb = Math.round(data.storage_bytes / MB);
      sb = { db_mb: dbMb, db_limit_mb: dbLim, db_level: sizeLevel(dbMb, dbLim), storage_mb: stMb, storage_limit_mb: stLim, storage_level: sizeLevel(stMb, stLim) };
    }
  } catch { /* the usage table / function is added by supabase-step31.sql */ }
  return { email, supabase: sb };
}
const cache = { t: 0, v: null };
export async function usageCached(ctx, force = false) {                // one lookup every 2 minutes per running copy of the function
  if (!force && cache.v && Date.now() - cache.t < 120000) return cache.v;
  cache.v = await readUsage(ctx); cache.t = Date.now(); return cache.v;
}
// Emails the admin (secret ADMIN_EMAIL) the first time a warning level is reached on a day. A full email quota cannot be mailed about, so "critical" is the last email.
export async function alertAdmin({ db, get, mail, fetchFn = fetch }, u) {
  const to = get('ADMIN_EMAIL'); if (!to || !u) return 0;
  const day = new Date().toISOString().slice(0, 10), lines = [];
  const items = [];
  if (u.email && (u.email.level === 'warn' || u.email.level === 'critical')) items.push(['email_' + u.email.level, `Emails: only ${u.email.remaining} of ${u.email.limit} left today (Brevo).`]);
  if (u.supabase) {
    if (u.supabase.db_level !== 'ok') items.push(['db_' + u.supabase.db_level, `Database: ${u.supabase.db_mb} MB of ${u.supabase.db_limit_mb} MB used.`]);
    if (u.supabase.storage_level !== 'ok') items.push(['storage_' + u.supabase.storage_level, `Photo storage: ${u.supabase.storage_mb} MB of ${u.supabase.storage_limit_mb} MB used.`]);
  }
  for (const [kind, text] of items) {
    const { error } = await db.from('usage_alerts').insert({ day, kind });
    if (!error) lines.push(text);                                          // a duplicate (already warned today) is refused by the table and skipped
  }
  if (!lines.length) return 0;
  const html = '<p><b>Challenge Match Day is close to a limit.</b></p><ul>' + lines.map(l => '<li>' + l + '</li>').join('') + '</ul><p>Emails reset every day. For the database and storage, delete old registration pages or upgrade the Supabase plan.</p>';
  await mail(to, 'Admin', { subject: 'Challenge Match Day: near a usage limit', html }, '');
  return lines.length;
}
export async function checkAndAlert(ctx) {
  try { const u = await usageCached(ctx); await alertAdmin(ctx, u); return u; } catch { return null; }
}
