// Link preview for shared schedule links (Messenger, Facebook, WhatsApp, etc.).
// Those apps read the page without running JavaScript, so the real s.html can only
// show one fixed title. vercel.json sends ONLY those preview robots here; people
// still get the normal s.html. The URL and key below are the public ones from
// platform-config.js (a test checks they match).
const URL_BASE = 'https://dqynppakizfzqxkzsmro.supabase.co';
const KEY = 'sb_publishable_f-97oaVwE1uKm-HJRkHhJw_LCyy5ZKY';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function scheduleName(slug) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(URL_BASE + '/rest/v1/rpc/get_public_schedule', {
      method: 'POST', signal: ctl.signal,
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug })
    });
    if (!r.ok) return '';
    const rows = await r.json();
    return (rows && rows[0] && rows[0].name) ? String(rows[0].name).trim().slice(0, 120) : '';
  } catch (e) { return ''; } finally { clearTimeout(t); }
}

function page(name, slug, host) {
  const title = name ? name + ' Game Schedule' : 'Game Schedule';
  const url = 'https://' + host + '/s.html?s=' + encodeURIComponent(slug);
  const desc = (name ? name + ': g' : 'G') + 'ames, courts and times. Search your name to find your game.';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>' + esc(title) + '</title>' +
    '<meta property="og:title" content="' + esc(title) + '"><meta property="og:type" content="website">' +
    '<meta property="og:site_name" content="Challenge - Match Day"><meta property="og:url" content="' + esc(url) + '">' +
    '<meta property="og:description" content="' + esc(desc) + '"><meta name="description" content="' + esc(desc) + '">' +
    '<meta property="og:image" content="https://' + esc(host) + '/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta http-equiv="refresh" content="0;url=' + esc(url) + '"></head><body><a href="' + esc(url) + '">' + esc(title) + '</a></body></html>';
}

module.exports = async (req, res) => {
  const q = req.query || {}, slug = String(q.s || '');
  const host = String((req.headers && req.headers.host) || 'challengematchday.com').replace(/[^A-Za-z0-9.:-]/g, '');
  const ok = /^[A-Za-z0-9_-]{1,64}$/.test(slug);
  const name = ok ? await scheduleName(slug) : '';
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.end(page(name, ok ? slug : '', host));
};
module.exports.page = page;
