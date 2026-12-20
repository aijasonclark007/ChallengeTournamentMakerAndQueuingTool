/* Centered pop-ups that replace the browser's own confirm / prompt / alert (those always open at the top and cannot be moved).
   cmdConfirm(msg) -> Promise<boolean>   cmdPrompt(msg, default) -> Promise<string|null>   cmdAlert(msg) -> Promise<void>
   cmdPick(title, msg, [{v,label,sub}], okLabel) -> Promise<value|null>   (a popup with radio choices) */
(function () {
  if (window.cmdConfirm) return;
  var css = '#cmdD{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.42);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:cdf .18s ease both}@keyframes cdf{from{opacity:0}to{opacity:1}}' +
    '#cmdD .bx{background:#fff;color:#1c1c1e;border-radius:22px;max-width:420px;width:100%;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.35);animation:cdp .28s cubic-bezier(.22,1,.36,1) both;font:16px/1.45 -apple-system,system-ui,"Segoe UI",sans-serif}@keyframes cdp{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}' +
    '#cmdD button,#cmdD button:focus,#cmdD button:focus-visible,#cmdD input:focus-visible{outline:none!important}#cmdD button:focus-visible{box-shadow:0 0 0 3px rgba(0,122,255,.25)}#cmdD .tx{white-space:pre-wrap;word-break:break-word;margin:0 0 14px;max-height:50vh;overflow:auto}#cmdD input{width:100%;font:inherit;padding:11px 13px;border:1px solid rgba(120,130,160,.4);border-radius:12px;background:#f7f7fa;color:#1c1c1e;outline:none;margin:0 0 14px}#cmdD input:focus{border-color:#007AFF;box-shadow:0 0 0 3px rgba(0,122,255,.18)}' +
    '#cmdD .bt{display:flex;gap:8px;justify-content:flex-end}#cmdD button{border:0;border-radius:12px;padding:10px 18px;font:700 15px inherit;cursor:pointer;transition:transform .12s}#cmdD button:active{transform:scale(.95)}#cmdD .no{background:#eef0f5;color:#1c1c1e}#cmdD .ok{background:#007AFF;color:#fff}' +
    '#cmdD h3{margin:0 0 8px;font-size:19px}#cmdD .ch{display:flex;gap:10px;align-items:flex-start;padding:11px 12px;border-radius:12px;background:#eef0f5;margin:0 0 8px;cursor:pointer}#cmdD .ch input{width:20px;height:20px;margin:1px 0 0;padding:0;flex:none;accent-color:#007AFF}#cmdD .ch b{display:block;font-weight:600}#cmdD .ch small{display:block;color:#6c6c72;font-size:13px}#cmdD .ch:has(input:checked){box-shadow:inset 0 0 0 2px #007AFF;background:rgba(0,122,255,.1)}#cmdD .cs{margin:6px 0 0}' +
    '@media (prefers-color-scheme:dark) and (min-width:99999px){#cmdD .bx{background:#1c1c1e;color:#f2f2f7}#cmdD input{background:#2c2c2e;color:#f2f2f7}#cmdD .no{background:#2c2c2e;color:#f2f2f7}#cmdD .ok{background:#0A84FF}#cmdD .ch{background:#2c2c2e}#cmdD .ch small{color:#98989f}#cmdD .ch:has(input:checked){background:rgba(10,132,255,.18);box-shadow:inset 0 0 0 2px #0A84FF}}@media(prefers-reduced-motion:reduce){#cmdD,#cmdD .bx{animation:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function ask(msg, o) {
    return new Promise(function (res) {
      var d = document.createElement('div'); d.id = 'cmdD'; var bx = document.createElement('div'); bx.className = 'bx'; bx.setAttribute('role', 'dialog'); bx.setAttribute('aria-modal', 'true');
      if (o.title) { var h = document.createElement('h3'); h.textContent = o.title; bx.appendChild(h); }
      var tx = document.createElement('p'); tx.className = 'tx'; tx.textContent = String(msg == null ? '' : msg); bx.appendChild(tx);
      var cs = null; if (o.choices) { cs = document.createElement('div'); cs.className = 'cs'; o.choices.forEach(function (c, i) { var l = document.createElement('label'); l.className = 'ch'; var r = document.createElement('input'); r.type = 'radio'; r.name = 'cmdPick'; r.value = c.v; r.checked = i === 0; var t = document.createElement('span'); var b = document.createElement('b'); b.textContent = c.label; t.appendChild(b); if (c.sub) { var s = document.createElement('small'); s.textContent = c.sub; t.appendChild(s); } l.appendChild(r); l.appendChild(t); cs.appendChild(l); }); bx.appendChild(cs); }
      var inp = null; if (o.input) { inp = document.createElement('input'); inp.type = 'text'; inp.value = o.value || ''; bx.appendChild(inp); }
      var bt = document.createElement('div'); bt.className = 'bt';
      var no = document.createElement('button'); no.type = 'button'; no.className = 'no'; no.textContent = 'Cancel';
      var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'ok'; ok.textContent = o.ok || 'OK';
      if (o.cancel !== false) bt.appendChild(no); bt.appendChild(ok); bx.appendChild(bt); d.appendChild(bx);
      var prev = document.activeElement;
      function done(v) { document.removeEventListener('keydown', key, true); d.remove(); try { if (prev && prev.focus) prev.focus(); } catch (e) {} res(v); }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(o.input || o.choices ? null : false); } else if (e.key === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); e.stopPropagation(); ok.click(); } }
      no.onclick = function () { done(o.input || o.choices ? null : false); }; ok.onclick = function () { if (cs) { var sel = cs.querySelector('input:checked'); return done(sel ? sel.value : null); } done(o.input ? inp.value : true); };
      d.addEventListener('mousedown', function (e) { if (e.target === d && o.cancel !== false) done(o.input || o.choices ? null : false); });
      document.addEventListener('keydown', key, true); document.body.appendChild(d); (inp || ok).focus(); if (inp) inp.select();
    });
  }
  window.cmdConfirm = function (m) { return ask(m, { ok: 'OK' }); };
  window.cmdPrompt = function (m, v) { return ask(m, { input: true, value: v == null ? '' : v, ok: 'OK' }); };
  window.cmdPick = function (title, m, choices, okLabel) { return ask(m, { title: title, choices: choices, ok: okLabel || 'OK' }); };
  window.cmdAlert = function (m) { return ask(m, { cancel: false, ok: 'OK' }).then(function () {}); };
})();
