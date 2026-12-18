// Link preview for shared registration links (Messenger, Facebook, WhatsApp, etc.).
// Same idea as api/s.js: only preview robots are sent here (see vercel.json), people get the
// normal register.html. Title is just "<tournament name> Registration".
const URL_BASE = 'https://dqynppakizfzqxkzsmro.supabase.co';
const KEY = 'sb_publishable_f-97oaVwE1uKm-HJRkHhJw_LCyy5ZKY';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function eventName(slug) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(URL_BASE + '/functions/v1/register', {
      method: 'POST', signal: ctl.signal,
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'info', slug })
    });
    if (!r.ok) return '';
    const j = await r.json();
    return j && j.name ? String(j.name).trim().slice(0, 120) : '';
  } catch (e) { return ''; } finally { clearTimeout(t); }
}

function page(name, slug, host) {
  const title = name ? name + ' Registration' : 'Tournament Registration';
  const url = 'https://' + host + '/register.html?e=' + encodeURIComponent(slug);
  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>' + esc(title) + '</title>' +
    '<meta property="og:title" content="' + esc(title) + '"><meta property="og:type" content="website">' +
    '<meta property="og:site_name" content="Challenge - Match Day"><meta property="og:url" content="' + esc(url) + '">' +
    '<meta property="og:image" content="https://' + esc(host) + '/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta http-equiv="refresh" content="0;url=' + esc(url) + '"></head><body><a href="' + esc(url) + '">' + esc(title) + '</a></body></html>';
}

module.exports = async (req, res) => {
  const q = req.query || {}, slug = String(q.e || '').toLowerCase();
  const host = String((req.headers && req.headers.host) || 'challengematchday.com').replace(/[^A-Za-z0-9.:-]/g, '');
  const ok = /^[a-z0-9_-]{1,64}$/.test(slug);
  const name = ok ? await eventName(slug) : '';
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.end(page(name, ok ? slug : '', host));
};
module.exports.page = page;
