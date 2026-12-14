// "Basic" ID check: reads the ID photo ON THE PLAYER'S PHONE (Tesseract.js, free) and tells us if it looks like a readable ID that carries the typed name.
// Nothing is uploaded for this. The result is only a hint for the organizer, who still looks at every photo.
//   BasicIdCheck.run(blob, typedName) -> Promise<{ state: 'ok' | 'unclear' | 'unavailable', reason? }>
//   reason: 'unreadable' (too blurry / not enough text) | 'not_id' (does not look like an ID) | 'name' (the typed name is not on it)
(function (root) {
  var SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.min.js';
  var api = { workerOpts: null }, LIMIT_MS = 25000, wk = null, wkP = null, scriptP = null;

  var KEYWORDS = ['republic', 'philippines', 'pilipinas', 'license', 'licence', 'driver', 'drivers', 'passport', 'umid', 'philsys', 'national', 'identification', 'identity', 'student', 'university', 'college', 'school', 'institute', 'professional', 'regulation', 'commission', 'voter', 'voters', 'postal', 'social', 'security', 'sss', 'prc', 'tin', 'lto', 'birth', 'birthdate', 'expiry', 'expiration', 'valid', 'validity', 'address', 'signature', 'nationality', 'sex', 'blood', 'agency', 'card', 'number', 'dob', 'surname', 'given', 'middle'];

  function words(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); }
  function lev(a, b) {
    if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 3;
    var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { var prev = p[0]; p[0] = i; for (j = 1; j <= b.length; j++) { var t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
    return p[b.length];
  }
  function nameTokens(typed) {
    var t = String(typed || '').toLowerCase().split(/\s+/).map(function (x) { return x.replace(/[^a-z]/g, ''); }).filter(Boolean);
    var long = t.filter(function (x) { return x.length >= 3; });
    return long.length ? long : t;
  }
  function seen(tok, ws) {
    var allow = tok.length >= 8 ? 2 : tok.length >= 5 ? 1 : 0;
    for (var i = 0; i < ws.length; i++) { if (ws[i] === tok || (allow && ws[i].length >= 3 && lev(tok, ws[i]) <= allow)) return true; }
    return false;
  }
  // text: what was read, conf: the engine's average confidence (0-100)
  function judge(text, conf, typed) {
    var ws = words(text), real = ws.filter(function (w) { return w.length >= 3 && /[a-z]/.test(w); });
    if (real.length < 10 || (conf != null && conf < 30)) return { state: 'unclear', reason: 'unreadable' };
    var isId = ws.some(function (w) { return KEYWORDS.indexOf(w) !== -1; }) || /\d{6,}/.test(String(text).replace(/[\s-]/g, ''));
    if (!isId) return { state: 'unclear', reason: 'not_id' };
    var tk = nameTokens(typed), hit = tk.filter(function (x) { return seen(x, ws); }).length;
    if (tk.length && hit < Math.min(2, tk.length)) return { state: 'unclear', reason: 'name' };
    return { state: 'ok' };
  }

  function loadScript() {
    if (root.Tesseract) return Promise.resolve();
    if (scriptP) return scriptP;
    scriptP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = SRC; s.async = true; s.onload = res; s.onerror = function () { scriptP = null; rej(new Error('load')); }; document.head.appendChild(s); });
    return scriptP;
  }
  function worker() {
    if (wkP) return wkP;
    wkP = loadScript().then(function () { return root.Tesseract.createWorker('eng', 1, Object.assign({ logger: function () {} }, api.workerOpts || {})); })
      .then(function (w) { wk = w; return w; }, function (e) { wkP = null; throw e; });
    return wkP;
  }
  function drop() { var w = wk; wk = null; wkP = null; try { if (w) w.terminate(); } catch (e) {} }

  function run(blob, typed) {
    var timer, done = new Promise(function (res) { timer = setTimeout(function () { drop(); res({ state: 'unavailable' }); }, LIMIT_MS); });
    var job = worker().then(function (w) { return w.recognize(blob); }).then(function (r) {
      var d = (r && r.data) || {}; return judge(d.text, typeof d.confidence === 'number' ? d.confidence : null, typed);
    }).catch(function () { return { state: 'unavailable' }; });
    return Promise.race([job, done]).then(function (v) { clearTimeout(timer); return v; });
  }
  function warm() { worker().catch(function () {}); }

  api.run = run; api.warm = warm; api.judge = judge;
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BasicIdCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);
