// Pure helpers for the registration functions (no network). Used by Deno (Supabase) and tested in Node.
const SUFFIX = new Set(['JR', 'SR', 'II', 'III', 'IV', 'V']);

export function normName(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9\s'-]/g, ' ').replace(/['-]/g, '').replace(/\s+/g, ' ').trim();
}
export const nameTokens = s => normName(s).split(' ').filter(t => t && !SUFFIX.has(t.replace(/\./g, '')));

function lev(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 1) return 2;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
const sameTok = (a, b) => a === b || (a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b)) || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1);

// How does the typed name relate to the name printed on the ID?
//  same      every word matches
//  extended  the typed words are all on the ID, and the ID has more (middle name, second surname...)  -> use the ID name
//  partial   some words match, some do not   -> use the ID name but ask a person to check
//  different nothing matches                 -> use the ID name but ask a person to check
export function compareNames(typed, idName) {
  const t = nameTokens(typed), i = nameTokens(idName);
  if (!t.length || !i.length) return { relation: 'different', matched: 0 };
  const used = new Set(); let matched = 0;
  t.forEach(w => { const k = i.findIndex((x, ix) => !used.has(ix) && sameTok(w, x)); if (k >= 0) { used.add(k); matched++; } });
  if (matched === t.length) return { relation: i.length === t.length ? 'same' : 'extended', matched };
  return { relation: matched > 0 ? 'partial' : 'different', matched };
}

export function titleCase(s) {
  return String(s || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
}

// Build "Given Middle Last" from what the model read. Falls back to full_name, turning "LAST, FIRST MIDDLE" around.
export function composeName(x) {
  const parts = [x.given_names, x.middle_name, x.last_name].map(v => String(v || '').trim()).filter(Boolean);
  if (x.last_name && (x.given_names || x.middle_name)) return titleCase(parts.join(' '));
  let f = String(x.full_name || '').trim();
  if (f.includes(',')) { const [l, ...r] = f.split(','); f = (r.join(' ').trim() + ' ' + l.trim()).trim(); }
  return titleCase(f);
}

const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
export function parseVision(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null;
  let o; try { o = JSON.parse(m[0]); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const str = v => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
  const r = {
    is_government_id: o.is_government_id === true, legible: o.legible !== false, id_type: str(o.id_type),
    full_name: str(o.full_name), last_name: str(o.last_name), given_names: str(o.given_names), middle_name: str(o.middle_name),
    id_number: str(o.id_number), birthdate: isDate(str(o.birthdate)) ? str(o.birthdate) : '', expiry: isDate(str(o.expiry)) ? str(o.expiry) : '',
    confidence: Math.max(0, Math.min(1, Number(o.confidence))) || 0, issues: Array.isArray(o.issues) ? o.issues.map(str).filter(Boolean).slice(0, 5) : [],
  };
  r.name = composeName(r);
  return r;
}
export const needsStronger = r => !r || !r.legible || !r.is_government_id || !r.name || r.confidence < 0.6;

export const normId = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function hmacHex(secret, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function makeRef() {
  const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', b = crypto.getRandomValues(new Uint8Array(5));
  return 'R-' + [...b].map(x => A[x % A.length]).join('');
}
export function sniffImage(bytes) {                    // trust the file's own first bytes, not what the browser claims
  const u = bytes; if (u.length < 12) return '';
  if (u[0] === 0xFF && u[1] === 0xD8 && u[2] === 0xFF) return 'image/jpeg';
  if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4E && u[3] === 0x47) return 'image/png';
  if (u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50) return 'image/webp';
  return '';
}
export const validEmail = s => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 200;

// Turn the reading of the ID into the entry's status, flags and official name.
export function judge({ typed, ocr, expiredToday }) {
  const flags = []; let official = String(typed || '').trim(), relation = 'none';
  if (!ocr || !ocr.legible || !ocr.name) flags.push('unreadable');
  else {
    if (!ocr.is_government_id) flags.push('not_gov_id');
    const c = compareNames(typed, ocr.name); relation = c.relation;
    official = ocr.name;                                            // the entry follows the ID
    if (c.relation === 'partial' || c.relation === 'different') flags.push('name_differs');
    if (ocr.expiry && ocr.expiry < expiredToday) flags.push('expired');
  }
  return { flags, official, relation, status: flags.length ? 'needs_review' : 'pending' };
}
