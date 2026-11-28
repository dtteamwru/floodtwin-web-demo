/* FloodTwin 3D v2 · phần dùng chung của hai mục cảnh ngập 3D: Hiện trạng (current) và Dự báo (forecast).
 * - Nhóm lớp: mọi flood-* + gauge3d (cột báo lũ) + scn-tw (chấm tháp báo lũ, để thấy vị trí tháp ở 2D khi cột 3D ẩn).
 *   Hai mục cùng đăng ký → showGroup xử lý lớp chung.
 * - Bật/tắt lớp theo checkbox [data-toggle] của panel lớp (một khóa có thể gồm nhiều lớp). Lựa chọn nhớ theo lớp (FT.setLayerOn).
 * - Bấm cột báo lũ / chấm tháp → popup "Trạm đang chọn" (D10 d).
 * - Nhóm "Tháp báo lũ" trong panel lớp (towerRows): mỗi tháp của trung tâm 1 dòng; bấm → bay tới + popup, bấm lại → về toàn cảnh.
 * - FT.exportMenu(btn, menu): menu Xuất (PDF/Excel) — bản demo, báo toast.
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  var TOG = {
    depth: ['flood-nuoc', 'flood-song'], nong: ['flood-nong'], tw: ['gauge3d', 'scn-tw'],
    nha: ['flood-nha-ngam', 'flood-nha-kho'], ct: ['flood-ct'], duong: ['flood-duong']
  };
  var OFF_DEFAULT = ['flood-ranh', 'flood-duong'];  /* flood-ranh: không còn trên panel, giữ tắt. flood-nong (điểm nóng có sóng theo cấp) bật sẵn từ 13/11/2026 */
  var HOT_PULSE = FT.hotPulse.ids('flood-nong');
  var CANAL = ['kenh-vien', 'kenh', 'waterway', 'water-edge', 'water-fill'];
  var reg = {}, inited = false, B2D = ['buildings-2d'];
  function group() { return FT.Flood3D.layerIds.concat(['gauge3d', 'scn-tw'], HOT_PULSE); }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function hm(d) { function p(n) { return (n < 10 ? '0' : '') + n; } return p(d.getHours()) + ':' + p(d.getMinutes()); }

  function towers(c) { return FT.data.stations.filter(function (s) { return s.kind === 'tower' && (!c || s.c === c); }); }

  /* lớp chấm tháp báo lũ + giá trị mặc định tắt: chạy 1 lần sau FT.scn.ensure() */
  function init() {
    if (inited) return; inited = true;
    var m = FT.map;
    if (!m.getSource('scn-tw')) {
      m.addSource('scn-tw', { type: 'geojson', data: { type: 'FeatureCollection', features: towers().map(function (s) { return { type: 'Feature', properties: { id: s.id, c: s.c }, geometry: { type: 'Point', coordinates: s.lnglat } }; }) } });
      m.addLayer({ id: 'scn-tw', type: 'circle', source: 'scn-tw', layout: { visibility: 'none' }, paint: { 'circle-radius': 5, 'circle-color': '#1C6EA4', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2, 'circle-pitch-alignment': 'map' } });
    }
    OFF_DEFAULT.forEach(function (l) { FT.setLayerOn(l, false); });
    /* điểm nóng ngập lịch sử: màu + sóng theo cấp rủi ro của ô chứa điểm tại mốc đang xem (core/hotpulse.js, như Bản Đồ Rủi Ro) */
    if (m.getLayer('flood-nong')) {
      FT.hotPulse.addLayers(m, 'flood-nong', 'flood-nong');
      FT.hotPulse.register('flood-nong', function () { var v = FT.current(); return !!reg[v] && FT.isView(v) && FT.layerOn('flood-nong'); });
    }
    m.on('click', onClick);
    m.on('move', place);
  }

  /* ---------------- popup trạm ---------------- */
  var popAt = null;
  function station(id) { return FT.data.stations.filter(function (s) { return s.id === id; })[0]; }
  function onClick(e) {
    var cfg = reg[FT.current()]; if (!cfg) return;
    var id = FT.Gauge3D.pick(e.point);
    if (!id && FT.map.getLayer('scn-tw') && FT.layerOn('scn-tw')) {
      var f = FT.map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ['scn-tw'] })[0];
      if (f) id = f.properties.id;
    }
    if (id) { showPop(cfg, id); zoomTo(id); } else hidePop(cfg);
  }
  /* cột đúng tỷ lệ thật (2,3 m) chỉ thấy rõ khi phóng gần: bấm tháp ở 3D lúc zoom < 21 → bay tới zoom 22 (≈ 110 px cao, pitch 55);
     tâm camera = chân tháp → kéo xoay là xoay quanh cột như xem mô hình 3D */
  function zoomTo(id) {
    var s = station(id), m = FT.map;
    if (!s || s.kind !== 'tower' || FT.mapMode(FT.current()) !== '3d' || m.getZoom() >= 21) return;
    m.easeTo({ center: s.lnglat, zoom: 22, duration: reduced() ? 0 : 900, essential: true });
  }
  function showPop(cfg, id) {
    var s = station(id); if (!s) return;
    var g = FT.Gauge3D.levels[id], el = cfg.pop, html;
    if (s.kind === 'tower' && g) {
      html = '<b>' + s.id + ' · ' + FT.esc(s.type) + '</b>' + FT.chip(g.lv) +
        '<span class="s">' + (s.role === 'boundary' ? 'Mực nước tại tháp' : 'Độ sâu ngập tại chân tháp') + FT.MH + ' · ' + FT.esc(cfg.when()) + '</span>' +
        '<span class="v">' + FT.fmt(g.m, 2) + ' m</span>';
    } else {
      html = '<b>' + s.id + ' · ' + FT.esc(s.type) + '</b>' + FT.chip(s.lv < 0 ? 'x' : s.lv) +
        '<span class="s">Số đo mới nhất' + FT.MH + ' · lúc ' + hm(FT.NOW) + '</span><span class="v">' + FT.esc(s.val) + '</span>';
    }
    el.innerHTML = html + '<button type="button" class="x" aria-label="Đóng">×</button>';
    el.querySelector('.x').addEventListener('click', function () { hidePop(cfg); });
    el.hidden = false; popAt = { cfg: cfg, ll: s.lnglat, id: id }; place(); markRows(cfg);
  }
  function hidePop(cfg) { if (cfg && cfg.pop) cfg.pop.hidden = true; popAt = null; markRows(cfg); }
  /* dòng tháp đang chọn (= trạm của popup) được tô nền */
  function markRows(cfg) {
    if (!cfg || !cfg.tw) return;
    FT.$$('.lp-row[data-tw]', cfg.tw).forEach(function (b) {
      var on = !!(popAt && popAt.cfg === cfg && popAt.id === b.getAttribute('data-tw'));
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
  }

  /* ---------------- nhóm "Tháp báo lũ" trong panel lớp ---------------- */
  function rowsHtml(c) {
    var L = FT.Gauge3D.levels || {};
    return towers(c).map(function (s) {
      var g = L[s.id], m = g ? g.m : 0, lv = g ? g.lv : 0, col = (FT.LV[lv] || FT.LV[0]).c;
      var v = (s.role === 'boundary' ? '' : 'ngập ') + FT.fmt(m, 2) + ' m';
      return '<button type="button" class="lp-row" data-tw="' + s.id + '" aria-pressed="false" title="' + FT.esc(s.type) + '">' +
        '<span class="d" style="background:' + col + ';border-color:' + col + '"></span><b>' + s.id + '</b><span class="v">' + v + FT.MH + '</span></button>';
    }).join('');
  }
  /* bấm 1 dòng → bay tới tháp (3D zoom 22, 2D zoom 18) + popup; bấm lại dòng đang chọn → về toàn cảnh trung tâm, đóng popup */
  function pickTower(viewId, id) {
    var cfg = reg[viewId], s = station(id), m = FT.map; if (!cfg || !s || !m) return;
    if (popAt && popAt.cfg === cfg && popAt.id === id) { hidePop(cfg); FT.fitCenter(m, FT.settings.center, !reduced()); return; }
    m.easeTo({ center: s.lnglat, zoom: FT.mapMode(viewId) === '3d' ? 22 : 18, duration: reduced() ? 0 : 900, essential: true });
    showPop(cfg, id);
  }
  function towerRows(root, viewId) {
    if (!root) return;
    root.innerHTML = rowsHtml(FT.settings.center);
    if (!root._ftBound) {
      root._ftBound = true;
      root.addEventListener('click', function (e) {
        var b = e.target.closest('.lp-row[data-tw]'); if (b && root.contains(b)) pickTower(viewId, b.getAttribute('data-tw'));
      });
      /* nút thu/mở nhóm: [aria-controls=id của root] */
      var ex = document.querySelector('[aria-controls="' + root.id + '"]');
      if (ex) ex.addEventListener('click', function () {
        var open = ex.getAttribute('aria-expanded') !== 'true';
        ex.setAttribute('aria-expanded', open); root.hidden = !open;
      });
    }
    markRows(reg[viewId]);
  }
  function place() {
    if (!popAt) return;
    var p = FT.map.project(popAt.ll), el = popAt.cfg.pop;
    el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
  }

  FT.floodView = {
    TOG: TOG,
    /* gọi trong mount của mục (sau FT.scn.ensure) */
    register: function (viewId, cfg) {
      init();
      reg[viewId] = cfg;  /* cfg: { pop: el, tw: el chứa dòng tháp, when(): chuỗi thời điểm đang xem } */
      FT.mapGroup(viewId, group());
    },
    towerRows: towerRows,
    onToggle: function (st, key, on) {
      if (key === 'canal') { st.canal = on; setCanal(on); return; }
      (TOG[key] || []).forEach(function (l) { FT.setLayerOn(l, on); });
      if (key === 'nong') FT.hotPulse.sync();
    },
    sync: function (root, st) {
      FT.$$('input[data-toggle]', root).forEach(function (el) {
        var k = el.getAttribute('data-toggle');
        if (k === 'canal') el.checked = st.canal !== false;
        else if (TOG[k]) el.checked = FT.layerOn(TOG[k][0]);
      });
    },
    /* vào mục: cảnh ngập của kết quả key tại mốc step, chế độ 2D/3D theo mục */
    enter: function (viewId, st, key, step) {
      FT.Flood3D.setPlain(false);
      FT.setVis(FT.map, B2D, false);  /* nhà 2D của nền OpenFreeMap không hiện dưới nhà 3D */
      FT.showGroup(viewId);
      FT.floodView.mode(viewId);
      FT.floodView.show(key, step);
      setCanal(st.canal !== false);
    },
    show: function (key, step) {
      FT.Flood3D.show(key, step);
      FT.Gauge3D.setLevels(FT.Gauge3D.levelsFrom(key, step));
      var ns = FT.map && FT.map.getSource('flood-nong');
      if (ns) { ns.setData(FT.hotPulse.withLevels(FT.hotPulse.cellsFrom(key, step))); FT.hotPulse.sync(); }
      /* popup của trung tâm cũ (đổi CM/BL) → đóng; còn lại → cập nhật giá trị theo mốc */
      if (popAt) { var ps = station(popAt.id); if (ps && ps.c !== FT.settings.center) hidePop(popAt.cfg); else showPop(popAt.cfg, popAt.id); }
      var v = FT.current(), cfg = reg[v];
      if (cfg && cfg.tw) towerRows(cfg.tw, v);
    },
    mode: function (viewId) {
      var flat = FT.mapMode(viewId) === '2d';
      FT.Flood3D.setFlat(flat);
      FT.Flood3D.setWaveAnimate(!flat && !reduced());
      /* cột báo lũ là vật thể 3D: 2D → ẩn (pick() trả null khi lớp ẩn), 3D → hiện lại */
      FT.setVis(FT.map, ['gauge3d'], !flat);
      if (flat && popAt && popAt.cfg === reg[viewId] && station(popAt.id) && station(popAt.id).kind === 'tower' && !FT.layerOn('scn-tw')) hidePop(reg[viewId]);
    },
    leave: function (viewId) {
      FT.Flood3D.setWaveAnimate(false);
      FT.hotPulse.stop();
      if (FT.map) FT.setVis(FT.map, B2D, true);
      setCanal(true);  /* lớp kênh dùng chung: trả lại cho mục khác */
      hidePop(reg[viewId]);
    }
  };
  /* chế độ 3D trên mục mặc định 2D (IoT, Rủi ro — D5, Ruling P2): nhà trung tính (flood-nha-kho, setPlain) + cột báo lũ.
     Không đưa vào nhóm lớp của mục (nhóm hiện cả ở 2D). levels(): mức nước cho cột. Gọi khi vào mục, đổi chế độ; off() khi rời. */
  var PLAIN_ON = ['flood-nha-kho', 'gauge3d'];
  FT.floodView.plain3d = function (viewId, levels) {
    var on = FT.isView(viewId) && FT.mapMode(viewId) === '3d';
    if (!on) { FT.floodView.plainOff(); return Promise.resolve(false); }
    return FT.scn.ensure().then(function () {
      if (!FT.isView(viewId) || FT.mapMode(viewId) !== '3d') return false;
      FT.Flood3D.setPlain(true);
      FT.setVis(FT.map, FT.Flood3D.layerIds, false);
      FT.Gauge3D.setLevels(levels());
      FT.setVis(FT.map, PLAIN_ON, true);
      FT.setVis(FT.map, B2D, false);
      return true;
    }, function (e) { console.error(e); return false; });
  };
  FT.floodView.plainOff = function () {
    if (!FT.map || !FT.Flood3D.state.map) return;
    FT.setVis(FT.map, PLAIN_ON, false);
    FT.setVis(FT.map, B2D, true);
    FT.Flood3D.setPlain(false);
  };

  /* bảng "Diện tích ngập theo độ sâu" theo phường: hàng phường = FT.mock.wards (minh họa*, mỗi ô có *, D4),
     hàng Tổng = kết quả mô hình (khớp ô số bên cạnh) */
  FT.floodView.wardTable = function (el, key, c, step, caption) {
    var s = FT.Flood3D.result(key, c).stats[step], W = FT.mock.wards(c, FT.scn.totals(key, c, step));
    var col = [0, 0, 0, 0]; W.forEach(function (w) { w.byDepth.forEach(function (v, i) { col[i] += v; }); });
    var cell = function (v, dec) { return v > 0 ? FT.fmt(v, dec) + FT.MH : ''; };
    var th = function (t, cls) { return '<th scope="col"' + (cls ? ' class="' + cls + '"' : '') + '>' + t + '</th>'; };
    el.innerHTML = '<caption>' + FT.esc(caption) + '</caption>' +
      '<thead><tr class="grp"><th class="blank"></th><th colspan="4" scope="colgroup">Diện tích theo độ sâu ngập (ha)' + FT.MH + '</th><th colspan="3" class="blank"></th></tr>' +
      '<tr>' + th('Phường') + th('0,1–0,3') + th('0,3–0,5') + th('0,5–1,0') + th('≥ 1,0') + th('Tổng (ha)', 'tot') + th('Nhà trong vùng ngập' + FT.MH, 'sep') + th('Dân ảnh hưởng' + FT.MH) + '</tr></thead>' +
      '<tbody>' + W.map(function (w) {
        return '<tr><th scope="row">' + FT.esc(w.name) + '</th>' + w.byDepth.map(function (v) { return '<td>' + cell(v, 1) + '</td>'; }).join('') +
          '<td class="tot">' + cell(w.tot, 1) + '</td><td class="sep">' + cell(w.h, 0) + '</td><td>' + cell(w.pop, 0) + '</td></tr>';
      }).join('') + '</tbody>' +
      '<tfoot><tr><th scope="row">Tổng</th>' + col.map(function (v) { return '<td>' + (v > 0 ? FT.fmt(v, 1) : '') + '</td>'; }).join('') +
      '<td>' + FT.fmt(s.a10, 1) + '</td><td class="sep">' + FT.fmt(s.h, 0) + '</td><td>' + FT.fmt(s.pop, 0) + '</td></tr></tfoot>';
  };
  function setCanal(on) {
    if (!FT.map) return;
    FT.setVis(FT.map, CANAL, on);
    if (FT.mapLabels) FT.mapLabels.setVisible(on);
  }

  /* ---------------- menu Xuất (demo) ---------------- */
  FT.exportMenu = function (btn, menu) {
    function set(open) { menu.hidden = !open; btn.setAttribute('aria-expanded', open); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); set(menu.hidden); if (!menu.hidden) { var f = menu.querySelector('[role=menuitem]'); if (f) f.focus(); } });
    menu.addEventListener('click', function (e) {
      if (!e.target.closest('[role=menuitem]')) return;
      set(false); btn.focus();
      FT.toast('Chức năng xuất đang phát triển (bản demo)');
    });
    menu.addEventListener('keydown', function (e) { if (e.key === 'Escape') { set(false); btn.focus(); } });
    document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) set(false); });
  };
})();
