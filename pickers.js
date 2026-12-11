/* Nicer dropdowns: replaces the browser's own pop-up lists (selects and time boxes) with a styled one.
   The real <select>/<input> stays in the page, so values, change events and saved data work exactly as before. */
(function () {
  if (window.__pickers) return; window.__pickers = true;
  var css = '.pk{position:fixed;z-index:9999;background:var(--card,#fff);color:var(--ink,#1c1c1e);border:1px solid var(--line,#d5dce8);border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.22);padding:6px;max-height:min(320px,60vh);overflow:auto;font:15px/1.3 inherit;animation:pkin .16s cubic-bezier(.22,1,.36,1);overscroll-behavior:contain}' +
    '@keyframes pkin{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}' +
    '.pk .o{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 12px;border-radius:9px;cursor:pointer;white-space:nowrap;transition:background .12s}' +
    '.pk .o:hover,.pk .o.hl{background:var(--chip,#eaf0f9)}.pk .o.on{font-weight:700;color:var(--blue,#007aff)}.pk .o.on::after{content:"\\2713";font-size:13px}.pk .o.dis{opacity:.4;pointer-events:none}.pk .g{font-size:12px;font-weight:700;color:var(--mute,#6c6c72);padding:8px 12px 3px;text-transform:uppercase;letter-spacing:.04em}' +
    '.pkt{display:flex;gap:6px;padding:4px}.pkt .c{display:flex;flex-direction:column;gap:2px;max-height:240px;overflow:auto;padding-right:2px;scrollbar-width:thin}.pkt .o{justify-content:center;min-width:54px;padding:9px 6px}.pkt .o.on::after{content:none}.pkt .o.on{background:var(--blue,#007aff);color:#fff}' +
    'input[type=time]::-webkit-calendar-picker-indicator{display:none}@media(prefers-reduced-motion:reduce){.pk{animation:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var cur = null;
  function close() { if (cur) { cur.el.remove(); cur.owner.setAttribute('aria-expanded', 'false'); cur = null; } }
  function place(el, owner) {
    document.body.appendChild(el); var r = owner.getBoundingClientRect(), w = Math.max(r.width, el.offsetWidth), h = el.offsetHeight;
    var left = Math.min(Math.max(8, r.left), innerWidth - w - 8), below = innerHeight - r.bottom, top = (below < h + 12 && r.top > below) ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.minWidth = r.width + 'px';
  }
  function fire(el) { ['input', 'change'].forEach(function (t) { el.dispatchEvent(new Event(t, { bubbles: true })); }); }
  function openSelect(sel) {
    close(); var el = document.createElement('div'); el.className = 'pk'; el.setAttribute('role', 'listbox'); var items = [], idx = -1;
    function add(o, parent) { if (o.hidden) return; var d = document.createElement('div'); d.className = 'o' + (o.selected ? ' on' : '') + (o.disabled ? ' dis' : ''); d.textContent = o.text; d.setAttribute('role', 'option'); d.onclick = function () { sel.value = o.value; close(); fire(sel); sel.focus(); }; parent.appendChild(d); items.push(d); if (o.selected) idx = items.length - 1; }
    Array.prototype.forEach.call(sel.children, function (c) { if (c.tagName === 'OPTGROUP') { var g = document.createElement('div'); g.className = 'g'; g.textContent = c.label; el.appendChild(g); Array.prototype.forEach.call(c.children, function (o) { add(o, el); }); } else add(c, el); });
    place(el, sel); sel.setAttribute('aria-expanded', 'true'); cur = { el: el, owner: sel, items: items, idx: idx, sel: sel };
    if (items[idx]) items[idx].scrollIntoView({ block: 'center' });
  }
  function openTime(inp) {
    close(); var m = /^(\d{1,2}):(\d{2})/.exec(inp.value || ''), h24 = m ? +m[1] : 9, mi = m ? +m[2] : 0, pm = h24 >= 12, h12 = h24 % 12 || 12;
    var el = document.createElement('div'); el.className = 'pk pkt'; var cols = {};
    function col(name, vals, sel, fmt) { var c = document.createElement('div'); c.className = 'c'; vals.forEach(function (v) { var d = document.createElement('div'); d.className = 'o' + (v === sel ? ' on' : ''); d.textContent = fmt ? fmt(v) : v; d.onclick = function () { cols[name].sel = v; Array.prototype.forEach.call(c.children, function (x) { x.classList.remove('on'); }); d.classList.add('on'); apply(); }; c.appendChild(d); }); cols[name] = { c: c, sel: sel }; el.appendChild(c); }
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    col('h', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], h12, p2);
    var mins = []; for (var i = 0; i < 60; i += 5) mins.push(i); if (mins.indexOf(mi) < 0) { mins.push(mi); mins.sort(function (a, b) { return a - b; }); }
    col('m', mins, mi, p2); col('p', ['AM', 'PM'], pm ? 'PM' : 'AM');
    function apply() { var hh = cols.h.sel % 12 + (cols.p.sel === 'PM' ? 12 : 0); inp.value = p2(hh) + ':' + p2(cols.m.sel); fire(inp); }
    place(el, inp); cur = { el: el, owner: inp, time: true };
    Array.prototype.forEach.call(el.querySelectorAll('.c'), function (c) { var x = c.querySelector('.o.on'); if (x) c.scrollTop = x.offsetTop - c.clientHeight / 2 + x.offsetHeight / 2; });
  }
  function isPick(t) { return t && t.tagName === 'SELECT' && !t.multiple && !t.size && !t.disabled && !t.hasAttribute('data-native'); }
  function isTime(t) { return t && t.tagName === 'INPUT' && t.type === 'time' && !t.disabled && !t.readOnly; }
  document.addEventListener('mousedown', function (e) {
    var t = e.target; if (cur && cur.el.contains(t)) return;
    if (isPick(t)) { e.preventDefault(); if (cur && cur.owner === t) close(); else { t.focus(); openSelect(t); } return; }
    if (isTime(t)) { e.preventDefault(); if (cur && cur.owner === t) close(); else { t.focus(); openTime(t); } return; }
    close();
  }, true);
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (cur && cur.items) {
      var n = cur.items.length; if (!n) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cur.items.forEach(function (x) { x.classList.remove('hl'); }); cur.idx = (cur.idx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; cur.items[cur.idx].classList.add('hl'); cur.items[cur.idx].scrollIntoView({ block: 'nearest' }); return; }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (cur.items[cur.idx]) cur.items[cur.idx].click(); return; }
      if (e.key === 'Tab') close(); return;
    }
    if (cur && e.key === 'Escape') { close(); return; }
    if (isPick(t) && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openSelect(t); }
    else if (isTime(t) && e.key === 'Enter') { e.preventDefault(); openTime(t); }
  }, true);
  addEventListener('resize', close); addEventListener('scroll', function (e) { if (cur && !cur.el.contains(e.target)) close(); }, true);
})();
