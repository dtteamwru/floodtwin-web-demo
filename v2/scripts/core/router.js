/* FloodTwin 3D v2 · định tuyến hash + vòng đời mục (nạp cuối cùng).
 * Danh sách mục: window.FT_VIEWS (build.py sinh từ VIEWS), bí danh: window.FT_ALIASES.
 * Thứ tự A → B (v2/CLAUDE.md §3.3): A.leave → đổi section/nav/title → bản đồ hiện/ẩn → B.mount (1 lần, có thể Promise)
 *   → B.enter → FT.map.resize() → focus h1. Mỗi lời gọi bọc try/catch: lỗi → toast "Lỗi ở mục …", app vẫn chạy.
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  FT.views = FT.views || {};
  var VIEWS = window.FT_VIEWS || [], ALIASES = window.FT_ALIASES || {};
  var BY = {}; VIEWS.forEach(function (v) { BY[v.id] = v; });
  var HOME = VIEWS.length ? VIEWS[0].id : 'overview';
  var cur = null, entered = {}, mounted = {};  /* mounted[id]: undefined | 'pending' | true */

  function label(id) { return BY[id] ? BY[id].label : id; }
  function fail(id, what, e) {
    console.error('[FloodTwin] ' + what + ' ' + id + ':', e);
    if (FT.toast) FT.toast('Lỗi ở mục ' + label(id) + ' — các mục khác vẫn dùng được.');
  }
  function call(id, fn) {
    var v = FT.views[id];
    if (!v || typeof v[fn] !== 'function') return undefined;
    try { return v[fn](); } catch (e) { fail(id, fn, e); return undefined; }
  }
  function hasMap(id) { return !!(BY[id] && BY[id].map); }
  function section(id) { return document.querySelector('section[data-view="' + id + '"]'); }

  function enter(id) {
    if (cur !== id) return;
    call(id, 'enter');
    entered[id] = true;
    if (hasMap(id) && FT.map) { try { FT.map.resize(); } catch (e) { /* bỏ qua */ } }
    var h = section(id) && section(id).querySelector('h1');
    if (h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
  }

  function show(to) {
    if (to === cur) return;
    var from = cur;
    if (from && entered[from]) { call(from, 'leave'); entered[from] = false; }
    cur = to;
    if (from && hasMap(from) && FT.mapLeave) { try { FT.mapLeave(from); } catch (e) { fail(from, 'map', e); } }
    VIEWS.forEach(function (v) { var s = section(v.id); if (s) s.hidden = v.id !== to; });
    [].forEach.call(document.querySelectorAll('.ft-nav a'), function (a) {
      if (a.getAttribute('href') === '#/' + to) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = 'FloodTwin 3D · ' + label(to);
    window.scrollTo(0, 0);
    /* bản đồ: chuyển vào mục có bản đồ, hoặc về bãi đỗ */
    try {
      if (hasMap(to) && FT.attachMap) FT.attachMap(to);
      else if (!hasMap(to) && FT.detachMap) FT.detachMap();
    } catch (e) { fail(to, 'map', e); }
    document.dispatchEvent(new CustomEvent('ft:view', { detail: { from: from, to: to } }));

    if (mounted[to] === true) return enter(to);
    if (mounted[to] === 'pending') return;  /* mount chưa xong: enter khi xong nếu vẫn ở mục này */
    var s = section(to), r;
    mounted[to] = 'pending';
    r = call(to, 'mount');
    if (r && typeof r.then === 'function') {
      if (s) s.classList.add('is-loading');
      r.then(function () {
        mounted[to] = true; if (s) s.classList.remove('is-loading');
        enter(to);
      }, function (e) {
        mounted[to] = true; if (s) s.classList.remove('is-loading');
        fail(to, 'mount', e);
        enter(to);
      });
    } else {
      mounted[to] = true;
      enter(to);
    }
  }

  function parse() {
    var m = /^#\/([^?]*)/.exec(location.hash || '');
    return m ? decodeURIComponent(m[1]) : '';
  }
  function route() {
    var id = parse();
    if (ALIASES[id]) { location.replace('#/' + ALIASES[id]); return; }
    if (!BY[id]) { location.replace('#/' + HOME); return; }
    show(id);
  }

  FT.go = function (id) {
    if (ALIASES[id]) id = ALIASES[id];
    if (!BY[id]) id = HOME;
    if (location.hash !== '#/' + id) location.hash = '#/' + id;
    show(id);
  };
  FT.current = function () { return cur; };
  FT.isView = function (id) { return cur === id; };

  if (FT.mountShell) { try { FT.mountShell(); } catch (e) { console.error(e); } }
  /* --ft-chrome = cao header + nav (header xuống dòng khi hẹp) → hàng bản đồ vừa 1 màn hình (shell.css .ft-maprow) */
  function chrome() {
    var h = 0;
    ['.ft-header', '.ft-nav'].forEach(function (q) { var el = document.querySelector(q); if (el) h += el.getBoundingClientRect().height; });
    if (h > 0) document.documentElement.style.setProperty('--ft-chrome', Math.round(h) + 'px');
  }
  chrome();
  window.addEventListener('resize', chrome);
  window.addEventListener('hashchange', route);
  route();
})();
