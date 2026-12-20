/* How to use: a "?" button in the header (opens a short guide for the page you are on) and a first-time tour for signed-in organizers. */
(function () {
  var KEY = 'cmd_tour_v1', G = {
    sports: ['Sports', 'Pick a sport', ['The logo at the top-left switches between sports. Each sport keeps its own tournaments and Open Play sessions.', 'Use the tabs at the top to move around: Scoring, Open Play and Tournaments.', 'Organizers sign in (top-right) to save tournaments to their account and use them on any device.']],
    score: ['Scoring', 'Quick umpire scoring', ['Type the two players or teams and start a match. No account or tournament needed.', 'Tap to add points. The score, serving side and game results update for you.', 'Finished matches are listed under Recent matches on the same page.']],
    queue: ['Open Play', 'Run casual games with a waiting list', ['Create a session, set the number of courts and share the join link or QR with players.', 'Players join the waiting list. "Up next" shows who plays on the next free court.', 'Use "Who owes what" to keep track of court fees at the end of the session.']],
    draw: ['Tournaments', 'Run a full tournament', ['Sign in, then tap <b>+ New tournament</b> and give it a name. Use Rename or Delete on any row of the list.', '<b>Registration</b> (first step, top-left) opens the online sign-up page. Tap <b>New registration page</b> and choose the type: <b>Fixed teams</b> (pairs register together, for an Open Tournament) or <b>Blind pairing</b> (each player registers alone, for a Fun tournament). Then name your categories (a division plus a level, for example <i>Men&rsquo;s Doubles F</i>), pick your currency, set a fee per category, and add your payment details and QR. Drag the &#8942;&#8942; handle to reorder categories. Open <b>Registration settings</b> any time to change fees, dates, categories, ID check or the <b>Link name</b> (changing the link name breaks links already shared). The bar <b>Registration link for players</b> has Copy link, Open and Share. When you share it in Messenger or Facebook it previews as <i>your tournament name Registration</i>.', 'Players sign up with an ID photo. In Registration settings choose the <b>ID check</b>: <b>Off</b>, <b>Basic</b> (checked on the player&rsquo;s phone) or <b>AI</b>. Entries are never rejected automatically, so you always decide. <b>Approve or reject</b> each entry on the Registration page. Payment details are only sent after you approve, and you confirm payment here. The <b>usage</b> box shows emails left today, database and photo space, and warns you before a limit is reached.', '<b>Players</b>: for an Open Tournament, tap <b>Import approved registrations</b>. A popup shows the counts and lets you choose <b>All approved</b> or <b>Paid only</b>; importing again never adds duplicates, and <b>To chase</b> lists who still owes payment. Or paste pairs yourself, like <i>Ana Reyes, Ben Cruz, Mixed, Level G</i>. Add a number for a seeded team, or write Non-gender (tick Non-gender to allow every level). For a Fun tournament, tap <b>Import approved registrations</b> too: each approved player is added with their level (name your registration categories High, Mid and Low), or paste the names yourself.', '<b>Teams</b> and <b>Brackets</b> build the draw. Tap a category chip above the teams to jump to it, and move players around before you lock it.', '<b>Schedule</b>: set the number of courts, start time, date and venue. Open <b>Rename or renumber courts</b> to use your own names, for example <i>Court 1, Court 5</i> when you rented those two. Then share the link so players and TVs see the live schedule. It previews as <i>your tournament name Game Schedule</i>.', 'Enter scores as games finish. <b>Standings</b> and the <b>Knockout</b> bracket update by themselves. Knockout rounds are named Round of 16, Quarterfinals, Semifinals and Finals.', 'Work saves to your account automatically, and backups are kept under Backup and restore.']]
  };
  var css = '#gdBtn{width:34px;height:34px;border-radius:50%;border:0;background:rgba(120,120,128,.12);color:#8e8e93;font:600 15px/1 inherit;cursor:pointer;flex:none;margin-left:8px;transition:transform .15s cubic-bezier(.34,1.56,.64,1),background .2s,color .2s}#gdBtn:hover{background:rgba(0,122,255,.12);color:#007AFF}#gdBtn:active{transform:scale(.9)}' +
    '@media(max-width:700px){.bar-in{position:relative}#gdBtn{position:absolute;top:12px;right:12px;margin:0}}#gd,#gt{position:fixed;inset:0;z-index:10000}#gd{display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);padding:16px;animation:gdf .2s ease both}@keyframes gdf{from{opacity:0}to{opacity:1}}' +
    '#gd .bx{background:#fff;color:#1c1c1e;border-radius:22px;max-width:520px;width:100%;max-height:86vh;overflow:auto;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.35);animation:gdp .3s cubic-bezier(.22,1,.36,1) both}@keyframes gdp{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}' +
    '#gd h3{margin:0 0 4px;font-size:20px}#gd .sub{color:#6c6c70;margin:0 0 12px}#gd .tb{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}#gd .tb button{border:1px solid rgba(120,130,160,.3);background:#f2f2f7;border-radius:99px;padding:6px 12px;font:600 13px inherit;cursor:pointer;color:#1c1c1e}#gd .tb button.on{background:#007AFF;border-color:#007AFF;color:#fff}' +
    '#gd ol{margin:0 0 6px;padding-left:22px}#gd li{margin:8px 0;line-height:1.45}#gd .ft{display:flex;gap:8px;justify-content:space-between;margin-top:16px}#gd .ft button{border:0;border-radius:12px;padding:10px 16px;font:700 15px inherit;cursor:pointer}#gd .tour{background:#f2f2f7;color:#007AFF}#gd .cl{background:#007AFF;color:#fff}' +
    '#gt .hole{position:absolute;border-radius:14px;box-shadow:0 0 0 9999px rgba(0,0,0,.55);transition:all .3s cubic-bezier(.22,1,.36,1);pointer-events:none}#gt .tip{position:absolute;background:#fff;color:#1c1c1e;border-radius:16px;padding:14px 16px;width:min(300px,calc(100vw - 24px));box-shadow:0 12px 36px rgba(0,0,0,.35);animation:gdp .3s cubic-bezier(.22,1,.36,1) both}' +
    '#gt .tip b{display:block;font-size:16px;margin-bottom:4px}#gt .tip p{margin:0 0 12px;font-size:14px;line-height:1.4;color:#3a3a3c}#gt .row{display:flex;justify-content:space-between;align-items:center;gap:8px}#gt .row span{font-size:12px;color:#8e8e93}#gt button{border:0;border-radius:10px;padding:8px 14px;font:700 14px inherit;cursor:pointer}#gt .sk{background:none;color:#8e8e93;padding-left:0}#gt .nx{background:#007AFF;color:#fff}' +
    '@media (prefers-color-scheme:dark) and (min-width:99999px){#gd .bx,#gt .tip{background:#1c1c1e;color:#f2f2f7}#gd .sub{color:#98989f}#gd .tb button,#gd .tour{background:#2c2c2e;color:#f2f2f7}#gd .tour{color:#0A84FF}#gt .tip p{color:#d1d1d6}#gdBtn{background:rgba(44,44,46,.7)}}@media(prefers-reduced-motion:reduce){#gd,#gd .bx,#gt .tip,#gt .hole{animation:none;transition:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var $ = function (s) { return document.querySelector(s); };
  function tabNow() { var p = (location.hash.replace(/^#\/?/, '') || 'sports').split('/')[0]; return G[p] ? p : 'sports'; }
  function openGuide(k) {
    close(); k = k || tabNow(); var d = document.createElement('div'); d.id = 'gd'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    function paint() { var g = G[k]; d.innerHTML = '<div class="bx"><h3>' + g[1] + '</h3><p class="sub">How to use: ' + g[0] + '</p><div class="tb">' + Object.keys(G).map(function (x) { return '<button type="button" data-k="' + x + '" class="' + (x === k ? 'on' : '') + '">' + G[x][0] + '</button>'; }).join('') + '</div><ol>' + g[2].map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol><div class="ft"><button type="button" class="tour">Replay the tour</button><button type="button" class="cl">Got it</button></div></div>'; }
    paint(); d.onclick = function (e) { var b = e.target.closest('button'); if (e.target === d || (b && b.classList.contains('cl'))) close(); else if (b && b.dataset.k) { k = b.dataset.k; paint(); } else if (b && b.classList.contains('tour')) { close(); tour(); } };
    document.body.appendChild(d); document.addEventListener('keydown', esc);
  }
  function esc(e) { if (e.key === 'Escape') close(); }
  function close() { var d = $('#gd'); if (d) d.remove(); document.removeEventListener('keydown', esc); }
  function tour() {
    var steps = [
      ['a[data-p=sports]', 'Sports', 'Start here. Pick your sport. Each sport keeps its own tournaments.'],
      ['a[data-p=score]', 'Scoring', 'Quick scoring for umpires. No setup needed.'],
      ['a[data-p=queue]', 'Open Play', 'Run casual games with a waiting list and courts.'],
      ['a[data-p=draw]', 'Tournaments', 'Create a tournament, take registrations, make the draw and schedule, and enter scores.'],
      ['#gdBtn', 'Need help later?', 'Tap this ? on any page for a short guide, or to replay this tour.']
    ], i = 0, o = document.createElement('div'); o.id = 'gt'; document.body.appendChild(o);
    function done() { try { localStorage.setItem(KEY, '1'); } catch (e) {} o.remove(); }
    function show() {
      var s = steps[i], el = $(s[0]); if (!el) { if (++i < steps.length) return show(); return done(); }
      var r = el.getBoundingClientRect(), pad = 6, last = i === steps.length - 1;
      o.innerHTML = '<div class="hole" style="left:' + (r.left - pad) + 'px;top:' + (r.top - pad) + 'px;width:' + (r.width + pad * 2) + 'px;height:' + (r.height + pad * 2) + 'px"></div><div class="tip"><b>' + s[1] + '</b><p>' + s[2] + '</p><div class="row"><button class="sk" type="button">' + (last ? '' : 'Skip') + '</button><span>' + (i + 1) + ' of ' + steps.length + '</span><button class="nx" type="button">' + (last ? 'Done' : 'Next') + '</button></div></div>';
      var tip = o.querySelector('.tip'), w = tip.offsetWidth; tip.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.bottom + 16) + 'px';
      o.querySelector('.nx').onclick = function () { if (++i < steps.length) show(); else done(); }; o.querySelector('.sk').onclick = done;
    }
    show();
  }
  function init() {
    var bar = $('.bar-in'); if (!bar || $('#gdBtn')) return;
    var b = document.createElement('button'); b.id = 'gdBtn'; b.type = 'button'; b.title = 'How to use'; b.setAttribute('aria-label', 'How to use'); b.textContent = '?'; b.onclick = function () { openGuide(); };
    var acct = $('#acct'); acct ? bar.insertBefore(b, acct) : bar.appendChild(b);
    // first-time tour: only for signed-in organizers, once per browser
    var seen = false; try { seen = localStorage.getItem(KEY) === '1'; } catch (e) {}
    if (seen) return;
    var tries = 0, t = setInterval(function () {
      var P = window.Platform; if (++tries > 40) return clearInterval(t);
      if (P && P.user && !location.hash.match(/reset|account/)) { clearInterval(t); setTimeout(tour, 900); }
    }, 500);
  }
  window.CMDGuide = { open: openGuide, tour: tour };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
