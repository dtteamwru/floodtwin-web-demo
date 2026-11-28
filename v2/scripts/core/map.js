/* FloodTwin 3D v2 · một bản đồ MapLibre dùng chung cho mọi mục có bản đồ (v2/CLAUDE.md §4).
 * - FT.ensureMap(): tạo FT.map lần đầu vào một mục có bản đồ (không tạo ở Tổng Quan).
 * - FT.attachMap(id) / FT.detachMap(): chuyển #map vào .ft-mapslot của mục / về #map-park (giữ WebGL).
 * - Nhóm lớp theo mục: ẩn bằng visibility, KHÔNG removeLayer. Bật/tắt của người dùng nhớ theo lớp.
 * - Camera nhớ theo mục kèm trung tâm lúc lưu; chế độ 2D/3D theo mục (FT.settings.mode, D5).
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  var groups = {}, userOn = {}, cams = {}, onReady = [], ready = false, labels = null;
  var DEFAULT_MODE = { iot: '2d', current: '3d', forecast: '3d', risk: '2d' };
  var PITCH = { '2d': 0, '3d2d': 50, '3d3d': 55 };  /* 3D trên mục mặc định 2D = 50, trên mục 3D = 55 */
  var LABEL_Z = { iot: 13.8, risk: 13.8, current: 14.5, forecast: 14.5 };

  /* cài đặt mode lồng nhau: trộn mặc định với đã lưu */
  FT.settings.mode = Object.assign({}, DEFAULT_MODE, FT.settings.mode || {});
  delete FT.settings.view;

  function cur() { return FT.current ? FT.current() : null; }

  /* AOI: camera không ra khỏi khung trung tâm đang chọn + lề AOI_PAD mỗi phía (chừa chỗ cho lề panel FT.mapPad
     khi canh khung; maxBounds khoá cả tâm lẫn mức thu nhỏ). MAX_Z 23: cột báo lũ tỷ lệ thật 2,3 m ≈ 220 px (pitch 55),
     xem như mô hình 3D, xoay quanh tháp. */
  var AOI_PAD = 0.5, MAX_Z = 23;
  FT.aoiBounds = function (cid) {
    var b = (FT.CENTERS[cid] || FT.CENTERS.CM).bbox, mx = (b[2] - b[0]) * AOI_PAD, my = (b[3] - b[1]) * AOI_PAD;
    return [[b[0] - mx, b[1] - my], [b[2] + mx, b[3] + my]];
  };

  FT.mapIsReady = function () { return ready; };
  FT.onMap = function (fn) { if (ready) fn(FT.map); else onReady.push(fn); };

  FT.ensureMap = function () {
    if (FT.map) return FT.map;
    var c = FT.CENTERS[FT.settings.center] || FT.CENTERS.CM;
    var map = (FT.map = new maplibregl.Map({
      container: 'map',
      style: FT.baseStyle(FT.settings.base),
      bounds: c.bbox, fitBoundsOptions: { padding: FT.mapPad() },
      maxBounds: FT.aoiBounds(c.id),
      maxPitch: 75, minZoom: 9, maxZoom: MAX_Z, antialias: true,
      attributionControl: { compact: true }
    }));
    map.dragRotate.disable(); map.touchZoomRotate.disableRotation();
    /* mất mạng: lỗi tải tile/nguồn ngoài chỉ làm thiếu nền (v2/CLAUDE.md §4.4) → không in lỗi console; lỗi khác vẫn in */
    FT.mapNetErrors = 0;
    map.on('error', function (e) {
      var err = e && e.error, msg = String(err && err.message || '');
      if (e.tile || e.sourceId || /Failed to fetch|NetworkError|AJAXError|status 0/i.test(msg)) { FT.mapNetErrors++; return; }
      console.error(err || e);
    });
    FT.ready(map, function () {
      FT.addCanals(map);
      var boxes = { type: 'FeatureCollection', features: Object.keys(FT.CENTERS).map(function (k) { return { type: 'Feature', properties: { c: k }, geometry: FT.bboxPoly(FT.CENTERS[k].bbox) }; }) };
      map.addSource('boxes', { type: 'geojson', data: boxes });
      map.addLayer({ id: 'boxes', type: 'line', source: 'boxes', paint: { 'line-color': '#1C6EA4', 'line-width': 1.5, 'line-dasharray': [4, 3], 'line-opacity': 0.8 } });
      labels = FT.canalLabels(map, { minZoom: LABEL_Z[cur()] || 14 });
      FT.mapLabels = labels;
      ready = true;
      var q = onReady; onReady = [];
      q.forEach(function (fn) { try { fn(map); } catch (e) { console.error(e); } });
      var v = cur(); if (v && groups[v]) FT.showGroup(v);
    });
    document.addEventListener('ft:settings', onSettings);
    return map;
  };

  /* ---------------- chuyển chỗ #map ---------------- */
  FT.attachMap = function (id) {
    var slot = document.querySelector('section[data-view="' + id + '"] .ft-mapslot');
    var el = document.getElementById('map');
    if (!slot || !el) return;
    if (el.parentElement !== slot) slot.appendChild(el);
    var map = FT.ensureMap();
    map.resize();
    applyRotation(id);
    if (!FT.restoreCamera(id)) FT.fitView(id, false);
    if (labels && labels.setMinZoom) labels.setMinZoom(LABEL_Z[id] || 14);
    FT.showGroup(id);
    syncControls(id);
  };
  FT.detachMap = function () {
    var park = document.getElementById('map-park'), el = document.getElementById('map');
    if (park && el && el.parentElement !== park) park.appendChild(el);
    if (FT.map) FT.map.resize();
  };
  /* router gọi khi rời một mục có bản đồ */
  FT.mapLeave = function (id) {
    if (!FT.map) return;
    FT.saveCamera(id);
    FT.hideGroup(id);
  };

  /* ---------------- nhóm lớp ---------------- */
  function setVis(lid, on) {
    var map = FT.map;
    if (map && map.getLayer(lid)) map.setLayoutProperty(lid, 'visibility', on ? 'visible' : 'none');
  }
  FT.mapGroup = function (id, ids) {
    var g = (groups[id] = groups[id] || []);
    ids.forEach(function (l) { if (g.indexOf(l) < 0) g.push(l); });
    var active = cur() === id, mine = groups[cur()] || [];
    /* lớp dùng chung nhiều mục: nhóm của mục khác không được ẩn lớp mà mục đang mở cần */
    ids.forEach(function (l) { if (active) setVis(l, userOn[l] !== false); else if (mine.indexOf(l) < 0) setVis(l, false); });
  };
  FT.showGroup = function (id) { (groups[id] || []).forEach(function (l) { setVis(l, userOn[l] !== false); }); };
  FT.hideGroup = function (id) {
    var next = groups[cur()] || [];
    (groups[id] || []).forEach(function (l) { if (cur() === id || next.indexOf(l) < 0) setVis(l, false); });
  };
  FT.setLayerOn = function (lid, on) {
    userOn[lid] = !!on;
    var g = groups[cur()] || [];
    if (g.indexOf(lid) >= 0) setVis(lid, on);
  };
  FT.layerOn = function (lid) { return userOn[lid] !== false; };

  /* ---------------- camera ---------------- */
  FT.saveCamera = function (id) {
    var m = FT.map; if (!m) return;
    var c = m.getCenter();
    cams[id] = { center: [c.lng, c.lat], zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing(), c: FT.settings.center };
  };
  FT.restoreCamera = function (id) {
    var s = cams[id], m = FT.map;
    if (!s || !m || s.c !== FT.settings.center) return false;
    m.jumpTo({ center: s.center, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing });
    return true;
  };
  FT.forgetCamera = function (id) { delete cams[id]; };
  /* canh khung trung tâm đang chọn, giữ pitch theo chế độ của mục */
  FT.fitView = function (id, animate) {
    var m = FT.map; if (!m) return;
    var b = FT.CENTERS[FT.settings.center].bbox;
    var cam = m.cameraForBounds([[b[0], b[1]], [b[2], b[3]]], { padding: FT.mapPad(), bearing: 0 });
    if (!cam) return;
    var o = { center: cam.center, zoom: cam.zoom, bearing: 0, pitch: pitchFor(id, FT.mapMode(id)) };
    if (animate === false) m.jumpTo(o); else m.easeTo(Object.assign(o, { duration: 900 }));
  };

  /* ---------------- chế độ 2D/3D ---------------- */
  function pitchFor(id, mode) { return mode === '3d' ? (DEFAULT_MODE[id] === '3d' ? PITCH['3d3d'] : PITCH['3d2d']) : 0; }
  FT.mapMode = function (id) { return (FT.settings.mode && FT.settings.mode[id]) || DEFAULT_MODE[id] || '2d'; };
  function applyRotation(id) {
    var m = FT.map; if (!m) return;
    if (FT.mapMode(id) === '3d') { m.dragRotate.enable(); m.touchZoomRotate.enableRotation(); }
    else { m.dragRotate.disable(); m.touchZoomRotate.disableRotation(); }
  }
  FT.setMapMode = function (id, mode) {
    var mo = Object.assign({}, FT.settings.mode); mo[id] = mode;
    FT.saveSettings({ mode: mo });
    var m = FT.map;
    if (m && cur() === id) {
      applyRotation(id);
      m.easeTo({ pitch: pitchFor(id, mode), bearing: mode === '3d' ? m.getBearing() : 0, duration: 800 });
    }
    syncControls(id);
    document.dispatchEvent(new CustomEvent('ft:mapmode', { detail: { view: id, mode: mode } }));
  };

  /* ---------------- điều khiển bản đồ (partials/map-controls.html) ---------------- */
  var ctlRoots = {};
  function syncControls(id) {
    var root = ctlRoots[id]; if (!root) return;
    var mode = FT.mapMode(id);
    FT.$$('[data-ctl="2d"],[data-ctl="3d"]', root).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-ctl') === mode); });
    var pill = FT.$('.ft-modepill', root); if (pill) pill.setAttribute('data-mode', mode);
    var rot = FT.$('[data-ctl="rotate"]', root); if (rot) rot.hidden = mode !== '3d';
  }
  FT.bindMapControls = function (root, id) {
    ctlRoots[id] = root;
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ctl]'); if (!b || !root.contains(b)) return;
      var a = b.getAttribute('data-ctl'), m = FT.map;
      if (a === '2d' || a === '3d') { if (FT.mapMode(id) !== a) FT.setMapMode(id, a); return; }
      if (!m) return;
      if (a === 'in') m.zoomIn(); else if (a === 'out') m.zoomOut();
      else if (a === 'fit') FT.fitView(id);
      else if (a === 'rotate') m.easeTo({ bearing: m.getBearing() - 45, duration: 600 });
    });
    syncControls(id);
  };

  /* ---------------- panel lớp bản đồ ----------------
     Đánh dấu trong HTML của mục: [data-lp="panel"] (panel), [data-lp="open"] (nút mở khi thu gọn), [data-lp="close"],
     .seg[data-lp="center"] (CM/BL), .seg[data-lp="base"] (light/sat), [data-layer="id"] (checkbox hoặc nút aria-pressed),
     [data-toggle="key"] (bật/tắt riêng của mục → opt.onToggle(key, on)). */
  var panels = [];
  FT.layerPanel = function (root, opt) {
    opt = opt || {};
    var P = { root: root, opt: opt };
    panels.push(P);
    var panel = FT.$('[data-lp="panel"]', root), open = FT.$('[data-lp="open"]', root), close = FT.$('[data-lp="close"]', root);
    function applyOpen() {
      var on = FT.settings.panelL !== false;
      if (panel) panel.hidden = !on;
      if (open) { open.hidden = on; open.setAttribute('aria-expanded', on); }
      if (close) close.setAttribute('aria-expanded', on);
    }
    P.applyOpen = applyOpen;
    if (close) close.addEventListener('click', function () { FT.saveSettings({ panelL: false }); if (open) open.focus(); });
    if (open) open.addEventListener('click', function () { FT.saveSettings({ panelL: true }); if (close) close.focus(); });
    var segC = FT.$('.seg[data-lp="center"]', root), segB = FT.$('.seg[data-lp="base"]', root);
    if (segC) FT.bindSeg(segC, function (v) { if (v !== FT.settings.center) FT.saveSettings({ center: v }); });
    if (segB) FT.bindSeg(segB, function (v) { if (v !== FT.settings.base) FT.saveSettings({ base: v }); });
    P.sync = function () {
      if (segC) FT.setSeg(segC, FT.settings.center);
      if (segB) FT.setSeg(segB, FT.settings.base);
      FT.$$('[data-layer]', root).forEach(function (el) {
        var on = FT.layerOn(el.getAttribute('data-layer'));
        if (el.type === 'checkbox') el.checked = on; else el.setAttribute('aria-pressed', on);
      });
      applyOpen();
    };
    root.addEventListener('change', function (e) {
      var el = e.target;
      if (el.matches && el.matches('input[type=checkbox][data-layer]')) FT.setLayerOn(el.getAttribute('data-layer'), el.checked);
      if (el.matches && el.matches('input[type=checkbox][data-toggle]') && opt.onToggle) opt.onToggle(el.getAttribute('data-toggle'), el.checked);
    });
    root.addEventListener('click', function (e) {
      var el = e.target.closest('button[data-layer],button[data-toggle]'); if (!el || !root.contains(el)) return;
      var on = el.getAttribute('aria-pressed') !== 'true';
      el.setAttribute('aria-pressed', on);
      if (el.hasAttribute('data-layer')) FT.setLayerOn(el.getAttribute('data-layer'), on);
      else if (opt.onToggle) opt.onToggle(el.getAttribute('data-toggle'), on);
    });
    P.sync();
    return P;
  };

  /* ---------------- cài đặt đổi ---------------- */
  var last = { center: FT.settings.center, base: FT.settings.base };
  function onSettings() {
    var m = FT.map, v = cur();
    panels.forEach(function (P) { P.sync(); });
    if (FT.settings.base !== last.base && m) FT.setBase(m, FT.settings.base);
    if (FT.settings.center !== last.center && m) m.setMaxBounds(FT.aoiBounds(FT.settings.center));
    /* mục khác: camera đã lưu kèm trung tâm cũ → restoreCamera tự bỏ khi vào lại */
    if (FT.settings.center !== last.center && m && v && DEFAULT_MODE[v]) FT.fitView(v);
    last = { center: FT.settings.center, base: FT.settings.base };
  }
  /* panel thu gọn/mở chạy cả khi chưa có bản đồ */
  document.addEventListener('ft:settings', function () { if (!FT.map) panels.forEach(function (P) { P.sync(); }); });
})();
