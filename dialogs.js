/* Centered pop-ups that replace the browser's own confirm / prompt / alert (those always open at the top and cannot be moved).
   cmdConfirm(msg) -> Promise<boolean>   cmdPrompt(msg, default) -> Promise<string|null>   cmdAlert(msg) -> Promise<void> */
(function () {
  if (window.cmdConfirm) return;
  var css = '#cmdD{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.42);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:cdf .18s ease both}@keyframes cdf{from{opacity:0}to{opacity:1}}' +
    '#cmdD .bx{background:#fff;color:#1c1c1e;border-radius:22px;max-width:420px;width:100%;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.35);animation:cdp .28s cubic-bezier(.22,1,.36,1) both;font:16px/1.45 -apple-system,system-ui,"Segoe UI",sans-serif}@keyframes cdp{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}' +
    '#cmdD button,#cmdD button:focus,#cmdD button:focus-visible,#cmdD input:focus-visible{outline:none!important}#cmdD button:focus-visible{box-shadow:0 0 0 3px rgba(0,122,255,.25)}#cmdD .tx{white-space:pre-wrap;word-break:break-word;margin:0 0 14px;max-height:50vh;overflow:auto}#cmdD input{width:100%;font:inherit;padding:11px 13px;border:1px solid rgba(120,130,160,.4);border-radius:12px;background:#f7f7fa;color:#1c1c1e;outline:none;margin:0 0 14px}#cmdD input:focus{border-color:#007AFF;box-shadow:0 0 0 3px rgba(0,122,255,.18)}' +
    '#cmdD .bt{display:flex;gap:8px;justify-content:flex-end}#cmdD button{border:0;border-radius:12px;padding:10px 18px;font:700 15px inherit;cursor:pointer;transition:transform .12s}#cmdD button:active{transform:scale(.95)}#cmdD .no{background:#eef0f5;color:#1c1c1e}#cmdD .ok{background:#007AFF;color:#fff}' +
    '@media(prefers-color-scheme:dark){#cmdD .bx{background:#1c1c1e;color:#f2f2f7}#cmdD input{background:#2c2c2e;color:#f2f2f7}#cmdD .no{background:#2c2c2e;color:#f2f2f7}#cmdD .ok{background:#0A84FF}}@media(prefers-reduced-motion:reduce){#cmdD,#cmdD .bx{animation:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function ask(msg, o) {
    return new Promise(function (res) {
      var d = document.createElement('div'); d.id = 'cmdD'; var bx = document.createElement('div'); bx.className = 'bx'; bx.setAttribute('role', 'dialog'); bx.setAttribute('aria-modal', 'true');
      var tx = document.createElement('p'); tx.className = 'tx'; tx.textContent = String(msg == null ? '' : msg); bx.appendChild(tx);
      var inp = null; if (o.input) { inp = document.createElement('input'); inp.type = 'text'; inp.value = o.value || ''; bx.appendChild(inp); }
      var bt = document.createElement('div'); bt.className = 'bt';
      var no = document.createElement('button'); no.type = 'button'; no.className = 'no'; no.textContent = 'Cancel';
      var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'ok'; ok.textContent = o.ok || 'OK';
      if (o.cancel !== false) bt.appendChild(no); bt.appendChild(ok); bx.appendChild(bt); d.appendChild(bx);
      var prev = document.activeElement;
      function done(v) { document.removeEventListener('keydown', key, true); d.remove(); try { if (prev && prev.focus) prev.focus(); } catch (e) {} res(v); }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(o.input ? null : false); } else if (e.key === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); e.stopPropagation(); ok.click(); } }
      no.onclick = function () { done(o.input ? null : false); }; ok.onclick = function () { done(o.input ? inp.value : true); };
      d.addEventListener('mousedown', function (e) { if (e.target === d && o.cancel !== false) done(o.input ? null : false); });
      document.addEventListener('keydown', key, true); document.body.appendChild(d); (inp || ok).focus(); if (inp) inp.select();
    });
  }
  window.cmdConfirm = function (m) { return ask(m, { ok: 'OK' }); };
  window.cmdPrompt = function (m, v) { return ask(m, { input: true, value: v == null ? '' : v, ok: 'OK' }); };
  window.cmdAlert = function (m) { return ask(m, { cancel: false, ok: 'OK' }).then(function () {}); };
})();
