/* FloodTwin 3D · phần dùng chung: header, nav, menu tài khoản, cài đặt, bản đồ nền MapLibre, tiện ích */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});

  /* ---------------- cài đặt (lưu theo trình duyệt) ---------------- */
  var KEY = 'floodtwin.settings.v2';  /* v1 dùng .v1 — tách để hai bản không dẫm cài đặt của nhau trên file:// */
  var DEF = { theme: 'light', base: 'light', center: 'CM', speed: 1 };
  function load() {
    try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return Object.assign({}, DEF); }
  }
  FT.settings = load();
  FT.saveSettings = function (patch) {
    Object.assign(FT.settings, patch);
    try { localStorage.setItem(KEY, JSON.stringify(FT.settings)); } catch (e) { /* bỏ qua */ }
    applyTheme();
    document.dispatchEvent(new CustomEvent('ft:settings', { detail: Object.assign({}, FT.settings) }));
  };
  function applyTheme() { document.documentElement.setAttribute('data-theme', FT.settings.theme === 'dark' ? 'dark' : 'light'); }
  applyTheme();

  /* ---------------- tiện ích ---------------- */
  FT.$ = function (s, r) { return (r || document).querySelector(s); };
  FT.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  FT.esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  FT.fmt = function (v, d) {
    if (v == null || isNaN(v)) return '–';
    var s = Number(v).toFixed(d == null ? 0 : d).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return s.join(',');
  };
  FT.signed = function (v, d) { return (v > 0 ? '+' : v < 0 ? '−' : '') + FT.fmt(Math.abs(v), d); };
  /* "Bây giờ" của bản demo = 23/10/2026 00:00 + 3,1 ngày (lúc triều cao) — webgis_demo CLAUDE.md §4.6 */
  FT.NOW = new Date(2026, 9, 26, 2, 24);
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  FT.clock = function (d) { return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' · ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); };
  FT.MH = '<span class="ft-mh" tabindex="0" aria-label="Thông tin minh họa">*</span>';

  /* cấp cảnh báo · luôn có biểu tượng + tên */
  var LV_ICON = {
    0: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    1: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    2: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    3: '<path d="M7 18v-6a5 5 0 0 1 10 0v6"/><path d="M5 21h14v-3H5z"/><path d="M12 3v1"/><path d="m4.2 6.2.7.7"/><path d="m19.8 6.2-.7.7"/>',
    4: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>',
    x: '<path d="m2 2 20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 5.2-2.8"/><path d="M19 12.9a10 10 0 0 0-2-1.5"/><path d="M2 8.8a15 15 0 0 1 4.2-2.7"/><path d="M22 8.8A15 15 0 0 0 10.7 5"/><path d="M12 20h.01"/>'
  };
  FT.LV = [
    { n: 'Bình thường', c: '#2E9E6B', ink: '#FFFFFF' },
    { n: 'Theo dõi', c: '#F2C230', ink: '#4A3A00' },
    { n: 'Cảnh báo', c: '#F08A24', ink: '#3A1D00' },
    { n: 'Nghiêm trọng', c: '#D32F2F', ink: '#FFFFFF' },
    { n: 'Khẩn cấp', c: '#8E1F5E', ink: '#FFFFFF' }
  ];
  FT.RISK = [null,
    { n: 'Rất thấp', c: '#2E9E6B', ink: '#0E2A1D' },
    { n: 'Thấp', c: '#F2C230', ink: '#4A3A00' },
    { n: 'Trung bình', c: '#F08A24', ink: '#3A1D00' },
    { n: 'Cao', c: '#D32F2F', ink: '#FFFFFF' },
    { n: 'Rất cao', c: '#8E1F5E', ink: '#FFFFFF' }
  ];
  FT.DEPTH = [{ v: 0.1, c: '#BFDDF0' }, { v: 0.3, c: '#7FB8DD' }, { v: 0.5, c: '#1C6EA4' }, { v: 1.0, c: '#0B3954' }];
  FT.lvIcon = function (lv, size) {
    return '<svg aria-hidden="true" width="' + (size || 13) + '" height="' + (size || 13) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + LV_ICON[lv] + '</svg>';
  };
  FT.chip = function (lv, text, big) {
    var k = lv < 0 || lv === 'x' ? 'x' : lv;
    var name = k === 'x' ? 'Mất kết nối' : lv + ' · ' + FT.LV[lv].n;
    return '<span class="chip lv' + k + (big ? ' lg' : '') + '">' + FT.lvIcon(k, big ? 16 : 13) + FT.esc(text || name) + '</span>';
  };

  /* ---------------- icon ---------------- */
  var I = {
    chev: '<path d="m6 9 6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    target: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    rotate: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    tower: '<path d="M12 21V5"/><path d="m7 9 5-5 5 5"/><path d="M4 21h16"/>',
    rain: '<path d="M12 3c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9z"/>',
    cam: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none"/>',
    map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z"/><path d="M9 4v13M15 6.5v13"/>',
    img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    cube: '<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    chevl: '<path d="m15 6-6 6 6 6"/>', chevr: '<path d="m9 6 6 6-6 6"/>'
  };
  FT.icon = function (k, size, sw) {
    return '<svg aria-hidden="true" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2.2) + '" stroke-linecap="round" stroke-linejoin="round">' + I[k] + '</svg>';
  };

  /* ---------------- header + nav + menu ----------------
     HTML của header, nav, menu, modal nằm trong src/partials/ (build.py chèn vào từng trang).
     Ở đây chỉ gắn sự kiện và tô nút theo cài đặt đã lưu. */
  function tpl(id) { var t = document.getElementById(id); return t ? t.innerHTML : ''; }

  FT.mountShell = function () {
    var btn = FT.$('.ft-acct'), menu = FT.$('#ft-menu');
    if (!btn || !menu) return;
    FT.$$('[data-set]', menu).forEach(function (g) { FT.setSeg(g, FT.settings[g.getAttribute('data-set')]); });
    function setOpen(o) { menu.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); setOpen(!menu.classList.contains('open')); });
    document.addEventListener('click', function (e) { if (!menu.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setOpen(false); FT.closeModal(); } });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var g = b.parentElement.getAttribute('data-set');
      if (g) {
        FT.$$('button', b.parentElement).forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        var v = b.getAttribute('data-v');
        var patch = {}; patch[g] = g === 'speed' ? Number(v) : v;
        FT.saveSettings(patch);
        return;
      }
      var act = b.getAttribute('data-act');
      setOpen(false);
      if (act === 'about') FT.openModal(tpl('tpl-about'));
      if (act === 'sources') FT.openModal(tpl('tpl-sources'));
      if (act === 'logout') FT.toast('Đăng xuất chỉ là minh họa trong nguyên mẫu.');
    });
    FT.$('#ft-modal').addEventListener('click', function (e) { if (e.target.id === 'ft-modal' || e.target.closest('[data-close]')) FT.closeModal(); });
  };

  FT.openModal = function (html) { var m = FT.$('#ft-modal'); m.querySelector('.box').innerHTML = html; m.classList.add('open'); };
  FT.closeModal = function () { var m = FT.$('#ft-modal'); if (m) m.classList.remove('open'); };
  var tT;
  FT.toast = function (msg) { var t = FT.$('#ft-toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(tT); tT = setTimeout(function () { t.style.display = 'none'; }, 2600); };

  /* segmented control helper */
  FT.bindSeg = function (el, cb) {
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      FT.$$('button', el).forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      cb(b.getAttribute('data-v'), b);
    });
  };
  FT.setSeg = function (el, v) { FT.$$('button', el).forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-v') === String(v)); }); };
  FT.rangeFill = function (r) { var p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); };

  /* ---------------- 2 trung tâm ---------------- */
  FT.CENTERS = {
    CM: { id: 'CM', name: 'TT Cà Mau', bbox: [105.1415, 9.16905, 105.1625, 9.18795], river: 'Sông Gành Hào', bd: [0.65, 0.75, 0.85] },
    BL: { id: 'BL', name: 'TT Bạc Liêu', bbox: [105.715, 9.27695, 105.734, 9.29405], river: 'Kênh Bạc Liêu – Cà Mau', bd: [0.60, 0.70, 0.80] }
  };
  FT.bboxPoly = function (b) { return { type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] }; };

  /* ---------------- MapLibre: style nền ---------------- */
  var BASES = {
    light: { tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'], attribution: 'Nền © Esri, HERE, Garmin, © OpenStreetMap', max: 16 },
    sat: { tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], attribution: 'Ảnh vệ tinh © Esri, Maxar, Earthstar Geographics', max: 19 },
    osm: { tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', max: 19 }
  };
  /* Lớp vector kênh/sông/đường lấy từ OpenFreeMap (schema OpenMapTiles), tô theo Color Guide */
  FT.baseStyle = function (base) {
    var sources = { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a>' } };
    var layers = [{ id: 'bg', type: 'background', paint: { 'background-color': '#ECEFF2' } }];
    Object.keys(BASES).forEach(function (k) {
      var B = BASES[k];
      sources['base-' + k] = { type: 'raster', tiles: B.tiles, tileSize: 256, maxzoom: B.max, attribution: B.attribution };
      layers.push({ id: 'base-' + k, type: 'raster', source: 'base-' + k, layout: { visibility: k === base ? 'visible' : 'none' }, paint: {} });
    });
    layers.push(
      { id: 'buildings-2d', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 15, paint: { 'fill-color': '#D9DFE5', 'fill-outline-color': '#C8D0D8', 'fill-opacity': 0.8 } },
      { id: 'water-fill', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#A9CDE1', 'fill-opacity': 1 } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 11, paint: { 'line-color': '#A9CDE1', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 3, 18, 6], 'line-opacity': 1 } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', minzoom: 12, paint: { 'line-color': '#86B4CF', 'line-width': 1, 'line-opacity': 1 } },
      { id: 'roads', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]], layout: { visibility: 'none', 'line-cap': 'round' }, paint: { 'line-color': '#9AA7B4', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 17, 4] } }
    );
    return { version: 8, sources: sources, layers: layers };
  };
  FT.setBase = function (map, base) {
    Object.keys(BASES).forEach(function (k) { if (map.getLayer('base-' + k)) map.setLayoutProperty('base-' + k, 'visibility', k === base ? 'visible' : 'none'); });
  };
  FT.setVis = function (map, ids, on) {
    [].concat(ids).forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); });
  };

  /* lề khi canh khung bản đồ: chừa chỗ cho panel lớp (phải) nếu đang mở, nút điều khiển (trái) */
  FT.mapPad = function () { return { top: 40, bottom: 40, left: 80, right: FT.settings.panelL === false ? 60 : 330 }; };  /* panel lớp ở bên phải (thiết kế v2) */

  /* Nút đóng/mở panel trái (lớp + chú giải) và panel phải (thông tin). Trạng thái lưu theo trình duyệt.
     opt: { wrap, left, right, onResize } */
  FT.panelToggles = function (opt) {
    var wrap = opt.wrap, L = opt.left, R = opt.right;
    var openL = document.createElement('button');
    openL.type = 'button'; openL.className = 'ft-ptog-open';
    openL.innerHTML = FT.icon('layers', 18, 2) + '<span>' + (opt.label || 'Lớp &amp; chú giải') + '</span>';
    openL.setAttribute('aria-controls', L.id || ''); openL.title = 'Mở panel lớp và chú giải';
    wrap.appendChild(openL);
    var closeL = document.createElement('button');
    closeL.type = 'button'; closeL.className = 'ft-ptog-close'; closeL.innerHTML = FT.icon('chevl', 16, 2.4);
    closeL.setAttribute('aria-label', 'Thu gọn panel lớp và chú giải'); closeL.title = 'Thu gọn panel';
    L.insertBefore(closeL, L.firstChild);
    var tabR = document.createElement('button');
    tabR.type = 'button'; tabR.className = 'ft-ptog-right';
    wrap.appendChild(tabR);

    function apply(silent) {
      var l = FT.settings.panelL !== false, r = FT.settings.panelR !== false;
      L.hidden = !l; openL.hidden = l;
      openL.setAttribute('aria-expanded', l); closeL.setAttribute('aria-expanded', l);
      R.classList.toggle('collapsed', !r);
      wrap.classList.toggle('no-left', !l);
      tabR.innerHTML = FT.icon(r ? 'chevr' : 'chevl', 16, 2.4);
      tabR.setAttribute('aria-expanded', r);
      tabR.setAttribute('aria-label', r ? 'Thu gọn panel thông tin' : 'Mở panel thông tin');
      tabR.title = r ? 'Thu gọn panel thông tin' : 'Mở panel thông tin';
      if (!silent && opt.onResize) opt.onResize();
    }
    openL.addEventListener('click', function () { FT.saveSettings({ panelL: true }); apply(); closeL.focus(); });
    closeL.addEventListener('click', function () { FT.saveSettings({ panelL: false }); apply(); openL.focus(); });
    tabR.addEventListener('click', function () { FT.saveSettings({ panelR: FT.settings.panelR === false }); apply(); });
    apply(true);
  };

  /* gọi fn khi style sẵn sàng; không chờ tile/nguồn ngoài (mất mạng vẫn chạy được lớp của mình) */
  FT.ready = function (map, fn) {
    var done = false;
    function go() { if (!done) { done = true; fn(); } }
    if (map.style && map.style._loaded) go(); else { map.once('style.load', go); map.once('load', go); }
  };
  /* Biểu tượng trên bản đồ co giãn theo mức zoom: z ≤ 13 → 50%, z ≥ 17 → 100%.
     Ghi vào biến CSS --mk trên khung bản đồ; CSS dùng thuộc tính `scale` nên không đụng transform của MapLibre. */
  FT.markerScale = function (map, opt) {
    opt = opt || {};
    var z0 = opt.z0 || 13, z1 = opt.z1 || 17, s0 = opt.min || 0.5, el = map.getContainer();
    function upd() {
      var z = map.getZoom(), t = Math.max(0, Math.min(1, (z - z0) / (z1 - z0)));
      var k = s0 + (1 - s0) * t;
      el.style.setProperty('--mk', k.toFixed(3));
      el.classList.toggle('mk-compact', k < (opt.labelMin || 0.56));
    }
    map.on('zoom', upd); upd();
  };

  /* ---------------- Kênh, sông (chốt 04/11/2026) ----------------
     Nước thường: lòng xanh nhạt #A9CDE1 + viền bờ mảnh #86B4CF, bề rộng theo mét (sông ~40 m, kênh ~20 m, rạch ~10 m).
     Nhãn: chữ nghiêng xanh đậm, viền trắng, dọc theo kênh, đầu chữ quay lên Bắc, lặp lại mỗi ~650 m. */
  FT.WATER = { fill: '#A9CDE1', edge: '#86B4CF', label: '#0B3954' };
  function canalWidth(name, kind) {
    if (/^S[ôo]ng/i.test(name || '') || kind === 'river' || kind === 'Trục') return 40;
    if (kind === 'canal' || kind === 'I' || kind === 'II') return 20;
    return 10;
  }
  FT.canalFC = function () {
    var R = window.FT_REAL, f = [];
    Object.keys(R.centers).forEach(function (k) {
      R.centers[k].kenh.forEach(function (r) { f.push({ type: 'Feature', properties: { c: k, ten: r.name || '', w: canalWidth(r.name, r.waterway) }, geometry: { type: 'LineString', coordinates: r.c } }); });
      R.centers[k].kenh50.forEach(function (r) { f.push({ type: 'Feature', properties: { c: k, ten: r.ten_kenh || '', w: canalWidth(r.ten_kenh, r.cap_kenh) }, geometry: { type: 'LineString', coordinates: r.c } }); });
    });
    return { type: 'FeatureCollection', features: f };
  };
  /* bề rộng mét → px (vĩ độ ~9,2°, tile 512) + px cố định cho viền */
  FT.meterWidth = function (extraPx) {
    var k = function (z) { return Math.pow(2, z) / 77255; };
    return ['interpolate', ['exponential', 2], ['zoom'], 10, ['+', ['*', ['get', 'w'], k(10)], extraPx], 22, ['+', ['*', ['get', 'w'], k(22)], extraPx]];
  };
  FT.addCanals = function (map, beforeId) {
    map.addSource('kenh', { type: 'geojson', data: FT.canalFC() });
    map.addLayer({ id: 'kenh-vien', type: 'line', source: 'kenh', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': FT.WATER.edge, 'line-width': FT.meterWidth(1.5) } }, beforeId);
    map.addLayer({ id: 'kenh', type: 'line', source: 'kenh', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': FT.WATER.fill, 'line-width': FT.meterWidth(0) } }, beforeId);
    return ['kenh-vien', 'kenh'];
  };
  function dist(a, b) { var dx = (b[0] - a[0]) * 109900, dy = (b[1] - a[1]) * 110570; return Math.sqrt(dx * dx + dy * dy); }
  FT.canalLabels = function (map, opt) {
    opt = opt || {};
    var R = window.FT_REAL, byName = {}, minZoom = opt.minZoom || 14.5, on = true;
    Object.keys(R.centers).forEach(function (k) {
      R.centers[k].kenh.map(function (r) { return [r.name, r.c]; }).concat(R.centers[k].kenh50.map(function (r) { return [r.ten_kenh, r.c]; }))
        .forEach(function (a) {
          if (!a[0]) return;
          var name = a[0].replace(/^K\.\s*/, 'Kênh ').replace(/\s*-\s*/g, ' – '), key = k + '|' + name.toLowerCase();
          var len = 0; for (var i = 1; i < a[1].length; i++) len += dist(a[1][i - 1], a[1][i]);
          if (!byName[key] || byName[key].len < len) byName[key] = { name: name, c: a[1], len: len };
        });
    });
    /* OSM và bản đồ 1:50.000 có đoạn trùng nhau nhưng đặt tên khác nhau: ưu tiên kênh dài, bỏ nhãn cách nhãn đã đặt < 180 m */
    var out = [], placed = [];
    Object.keys(byName).sort(function (a, b) { return byName[b].len - byName[a].len; }).forEach(function (key) {
      var L = byName[key], n = Math.max(1, Math.floor(L.len / 650)), acc = 0, i = 1;
      for (var m = 0; m < n; m++) {
        var target = (m + 0.5) * L.len / n;
        while (i < L.c.length - 1 && acc + dist(L.c[i - 1], L.c[i]) < target) { acc += dist(L.c[i - 1], L.c[i]); i++; }
        var a = L.c[i - 1], b = L.c[i], seg = dist(a, b) || 1, f = Math.min(1, (target - acc) / seg);
        var ang = Math.atan2((b[1] - a[1]) * 110570, (b[0] - a[0]) * 109900) * 180 / Math.PI;
        if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
        var pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        if (placed.some(function (q) { return dist(q, pt) < 180; })) continue;
        placed.push(pt);
        var el = document.createElement('div'); el.className = 'ft-kenh-lbl'; el.textContent = L.name;
        out.push(new maplibregl.Marker({ element: el, rotation: -ang, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(pt).addTo(map));
      }
    });
    function upd() { var z = map.getZoom(); out.forEach(function (mk) { mk.getElement().style.display = on && z >= minZoom ? '' : 'none'; }); }
    map.on('zoom', upd); upd();
    return { setVisible: function (v) { on = v; upd(); }, setMinZoom: function (z) { minZoom = z; upd(); }, markers: out };
  };
  FT.fitCenter = function (map, id, animate) {
    map.fitBounds(FT.CENTERS[id].bbox, { padding: FT.mapPad(), duration: animate === false ? 0 : 900 });
  };
  /* nút zoom / về khung */
  FT.bindMapCtl = function (root, map, getCenter) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-ctl]'); if (!b) return;
      var a = b.getAttribute('data-ctl');
      if (a === 'in') map.zoomIn(); else if (a === 'out') map.zoomOut(); else if (a === 'fit') FT.fitCenter(map, getCenter());
    });
  };

  /* tooltip nổi trên bản đồ */
  FT.tip = function (wrap) {
    var el = document.createElement('div'); el.className = 'ft-tip'; wrap.appendChild(el);
    return {
      show: function (html, x, y) {
        el.innerHTML = html; el.style.display = 'block';
        var W = wrap.clientWidth, w = el.offsetWidth, h = el.offsetHeight;
        var L = x + 14, T = y + 14;
        if (L + w > W - 8) L = x - w - 14;
        if (T + h > wrap.clientHeight - 8) T = y - h - 14;
        el.style.left = L + 'px'; el.style.top = T + 'px';
      },
      hide: function () { el.style.display = 'none'; }
    };
  };

  /* ---------------- biểu đồ đường SVG (viewBox 1000×300) ---------------- */
  /* opt: {el, height, margin:[t,r,b,l], x:[min,max], y:[min,max], series:[{data:[[x,y]], color, width, dash, op}], refs:[{y,label,color,dash,width}], yt:[{v,label}], xt:[{v,label}], right:[{y,html}] } */
  /* biểu đồ tròn rỗng (Rủi ro, Dashboard): parts [{name, v, c}], opt {label, unit, dec, size, legend:true}
     rê chuột lên cung hoặc dòng chú giải → popup tên · giá trị đơn vị · %; không phụ thuộc thư viện ngoài */
  FT.svgDonut = function (el, parts, opt) {
    opt = opt || {};
    var size = opt.size || 132, dec = opt.dec || 0, tot = parts.reduce(function (a, p) { return a + p.v; }, 0), cum = 0;
    var segs = parts.map(function (p, i) {
      var pct = tot ? p.v / tot * 100 : 0, o = { i: i, p: p, pct: pct, off: 25 - cum, mid: cum + pct / 2 }; cum += pct; return o;
    });
    el.classList.add('ft-donut');
    el.innerHTML = '<div class="ft-donut-fig" style="width:' + size + 'px;height:' + size + 'px">' +
      '<svg role="img" aria-label="Biểu đồ tròn ' + FT.esc(opt.label || '') + '" viewBox="0 0 42 42" width="' + size + '" height="' + size + '">' +
      '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--ft-border-soft)" stroke-width="6"></circle>' +
      segs.filter(function (s) { return s.pct > 0; }).map(function (s) {
        return '<circle class="seg" data-i="' + s.i + '" cx="21" cy="21" r="15.9155" fill="none" stroke="' + s.p.c + '" stroke-width="6" stroke-dasharray="' + s.pct.toFixed(2) + ' ' + (100 - s.pct).toFixed(2) + '" stroke-dashoffset="' + s.off.toFixed(2) + '"></circle>';
      }).join('') + '</svg>' +
      '<div class="ft-donut-c"><b>' + FT.esc(opt.label || '') + '</b>' + (opt.center ? '<span>' + opt.center + '</span>' : '') + '</div>' +
      '<div class="ft-donut-pop" hidden></div></div>' +
      (opt.legend === false ? '' : '<div class="ft-donut-lg">' + segs.map(function (s) {
        return '<div class="row" data-i="' + s.i + '" tabindex="0"><span class="sw" style="background:' + s.p.c + '"></span><span class="n">' + FT.esc(s.p.name) + '</span><span class="v">' + FT.fmt(s.p.v, dec) + '</span></div>';
      }).join('') + '</div>');
    var pop = el.querySelector('.ft-donut-pop'), svg = el.querySelector('svg');
    function show(i) {
      var s = segs[i]; if (!s) return;
      var a = s.mid / 100 * 2 * Math.PI, x = size / 2 + size * 0.47 * Math.sin(a), y = size / 2 - size * 0.47 * Math.cos(a);
      pop.innerHTML = '<span class="n"><span class="sw" style="background:' + s.p.c + '"></span>' + FT.esc(s.p.name) + '</span><span class="v">' + FT.fmt(s.p.v, dec) + ' <span>' + FT.esc(opt.unit || '') + '</span></span><span class="s">' + FT.fmt(s.pct, 1) + '%</span>';
      pop.style.left = x + 'px'; pop.style.top = y + 'px'; pop.hidden = false;
      FT.$$('.seg', svg).forEach(function (c) { c.setAttribute('opacity', +c.getAttribute('data-i') === i ? 1 : 0.35); c.setAttribute('stroke-width', +c.getAttribute('data-i') === i ? 8 : 6); });
      FT.$$('.ft-donut-lg .row', el).forEach(function (r) { r.classList.toggle('on', +r.getAttribute('data-i') === i); });
    }
    function hide() {
      pop.hidden = true;
      FT.$$('.seg', svg).forEach(function (c) { c.setAttribute('opacity', 1); c.setAttribute('stroke-width', 6); });
      FT.$$('.ft-donut-lg .row', el).forEach(function (r) { r.classList.remove('on'); });
    }
    FT.$$('[data-i]', el).forEach(function (n) {
      n.addEventListener('mouseenter', function () { show(+n.getAttribute('data-i')); });
      n.addEventListener('mouseleave', hide);
      n.addEventListener('focus', function () { show(+n.getAttribute('data-i')); });
      n.addEventListener('blur', hide);
    });
  };

  FT.lineChart = function (o) {
    var X = function (v) { return (v - o.x[0]) / (o.x[1] - o.x[0]) * 1000; };
    var Y = function (v) { return 300 - (v - o.y[0]) / (o.y[1] - o.y[0]) * 300; };
    var pct = function (v) { return (v / 3).toFixed(2) + '%'; };
    var m = o.margin || [6, 52, 22, 34];
    var svg = '<svg aria-hidden="true" viewBox="0 0 1000 300" preserveAspectRatio="none">';
    (o.yt || []).forEach(function (t) { svg += '<path d="M0 ' + Y(t.v).toFixed(1) + 'H1000" stroke="var(--ft-grid)" stroke-width="1" vector-effect="non-scaling-stroke"/>'; });
    if (o.baseline) svg += '<path d="M0 300H1000" stroke="var(--ft-axis)" stroke-width="1" vector-effect="non-scaling-stroke"/>';
    (o.refs || []).forEach(function (r) { svg += '<path d="M0 ' + Y(r.y).toFixed(1) + 'H1000" stroke="' + r.color + '" stroke-width="' + (r.width || 1.5) + '"' + (r.dash ? ' stroke-dasharray="' + r.dash + '"' : '') + ' vector-effect="non-scaling-stroke" fill="none"/>'; });
    (o.series || []).forEach(function (s) {
      var d = s.data.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join('');
      if (s.area) svg += '<path d="' + d + 'L' + X(s.data[s.data.length - 1][0]).toFixed(1) + ' 300L' + X(s.data[0][0]).toFixed(1) + ' 300Z" fill="' + s.color + '" fill-opacity=".10"/>';
      svg += '<path d="' + d + '" stroke="' + s.color + '" stroke-width="' + (s.width || 2) + '" vector-effect="non-scaling-stroke" fill="none" stroke-linejoin="round"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + (s.op != null ? ' opacity="' + s.op + '"' : '') + '/>';
    });
    svg += '</svg>';
    var lab = '';
    (o.yt || []).forEach(function (t) { lab += '<span class="yl" style="top:' + pct(Y(t.v)) + '">' + t.label + '</span>'; });
    (o.xt || []).forEach(function (t) { lab += '<span class="xl" style="left:' + (X(t.v) / 10).toFixed(2) + '%">' + t.label + '</span>'; });
    (o.refs || []).forEach(function (r) { if (r.label) lab += '<span class="rl" style="top:' + pct(Y(r.y)) + ';color:' + (r.labelColor || 'var(--ft-text)') + '">' + r.label + '</span>'; });
    (o.right || []).forEach(function (r) { lab += '<span class="rl" style="top:' + pct(Y(r.y)) + '">' + r.html + '</span>'; });
    o.el.classList.add('chart');
    o.el.style.height = (o.height || 150) + 'px';
    o.el.style.margin = m.map(function (v) { return v + 'px'; }).join(' ');
    o.el.innerHTML = svg + lab;
  };

  /* PRNG có hạt giống để số liệu minh họa ổn định giữa các lần mở */
  FT.rng = function (seed) {
    var a = seed >>> 0;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  };
})();
