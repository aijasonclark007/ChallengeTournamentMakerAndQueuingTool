// Usage warnings: levels, Brevo account parsing, and "email the admin once per level per day".
import assert from 'node:assert/strict';
import { emailLevel, sizeLevel, brevoAccount, readUsage, alertAdmin } from '../supabase/functions/_shared/usage.mjs';

let n = 0; const ok = (name, f) => Promise.resolve(f()).then(() => { n++; console.log('ok  ', name); });

await ok('email levels', () => {
  assert.equal(emailLevel(299, 300), 'ok'); assert.equal(emailLevel(61, 300), 'ok'); assert.equal(emailLevel(60, 300), 'warn');
  assert.equal(emailLevel(16, 300), 'warn'); assert.equal(emailLevel(15, 300), 'critical'); assert.equal(emailLevel(1, 300), 'critical');
  assert.equal(emailLevel(0, 300), 'full'); assert.equal(emailLevel(null, null), 'ok'); assert.equal(emailLevel(5, null), 'ok');
});
await ok('size levels', () => { assert.equal(sizeLevel(100, 500), 'ok'); assert.equal(sizeLevel(400, 500), 'warn'); assert.equal(sizeLevel(480, 500), 'critical'); assert.equal(sizeLevel(5, 0), 'ok'); });

const fetchPlan = plan => async () => ({ ok: true, json: async () => ({ plan }) });
await ok('free plan reads remaining of 300', async () => {
  const a = await brevoAccount({ apiKey: 'k', fetchFn: fetchPlan([{ type: 'free', credits: 42, creditsType: 'sendLimit' }]) });
  assert.deepEqual(a, { known: true, remaining: 42, limit: 300 });
});
await ok('paid plan: no limit assumed', async () => {
  const a = await brevoAccount({ apiKey: 'k', fetchFn: fetchPlan([{ type: 'subscription', credits: 9000, creditsType: 'sendLimit' }]) });
  assert.equal(a.known, false); assert.equal(a.reason, 'paid_plan'); assert.equal(emailLevel(a.remaining, a.limit), 'ok');
});
await ok('failures say why and never throw', async () => {
  assert.equal((await brevoAccount({ apiKey: '' })).reason, 'no_key');
  assert.equal((await brevoAccount({ apiKey: 'k', fetchFn: async () => ({ ok: false, status: 403 }) })).reason, 'brevo_http_403');
  assert.equal((await brevoAccount({ apiKey: 'k', fetchFn: async () => { throw new Error('x'); } })).reason, 'network');
  assert.match((await brevoAccount({ apiKey: 'k', fetchFn: fetchPlan([{ type: 'free', creditsType: 'other' }]) })).reason, /^no_daily_limit_in_plan:free\/other/);
});

const fakeDb = () => { const seen = new Set(); return { rpc: async () => ({ data: { db_bytes: 450 * 1048576, storage_bytes: 100 * 1048576 } }), from: () => ({ insert: async r => { const k = r.day + r.kind; if (seen.has(k)) return { error: { code: '23505' } }; seen.add(k); return { error: null }; } }) }; };
await ok('supabase size read with limits', async () => {
  const u = await readUsage({ db: fakeDb(), get: k => ({ BREVO_API_KEY: 'k' })[k] || '', fetchFn: fetchPlan([{ type: 'free', credits: 200, creditsType: 'sendLimit' }]) });
  assert.equal(u.supabase.db_mb, 450); assert.equal(u.supabase.db_level, 'warn'); assert.equal(u.supabase.storage_level, 'ok'); assert.equal(u.email.level, 'ok');
});
await ok('admin is emailed once per level per day', async () => {
  const db = fakeDb(), sent = [], get = k => ({ ADMIN_EMAIL: 'admin@example.com' })[k] || '', mail = async (to, name, m) => { sent.push({ to, m }); return true; };
  const u = { email: { remaining: 50, limit: 300, level: 'warn' }, supabase: { db_level: 'ok', storage_level: 'ok' } };
  assert.equal(await alertAdmin({ db, get, mail }, u), 1); assert.equal(sent.length, 1); assert.equal(sent[0].to, 'admin@example.com'); assert.match(sent[0].m.html, /50 of 300/);
  assert.equal(await alertAdmin({ db, get, mail }, u), 0); assert.equal(sent.length, 1);                       // same level again today: nothing
  u.email = { remaining: 10, limit: 300, level: 'critical' };
  assert.equal(await alertAdmin({ db, get, mail }, u), 1); assert.equal(sent.length, 2);                       // a worse level: one more email
});
await ok('no ADMIN_EMAIL, or only ok levels, sends nothing', async () => {
  const sent = [], mail = async () => { sent.push(1); return true; };
  assert.equal(await alertAdmin({ db: fakeDb(), get: () => '', mail }, { email: { remaining: 5, limit: 300, level: 'critical' }, supabase: null }), 0);
  assert.equal(await alertAdmin({ db: fakeDb(), get: k => k === 'ADMIN_EMAIL' ? 'a@b.co' : '', mail }, { email: { remaining: 250, limit: 300, level: 'ok' }, supabase: { db_level: 'ok', storage_level: 'ok' } }), 0);
  assert.equal(await alertAdmin({ db: fakeDb(), get: k => k === 'ADMIN_EMAIL' ? 'a@b.co' : '', mail }, { email: { remaining: 0, limit: 300, level: 'full' }, supabase: null }), 0);   // full: cannot be mailed
  assert.equal(sent.length, 0);
});
console.log('all passed (usage), ' + n + ' checks');
