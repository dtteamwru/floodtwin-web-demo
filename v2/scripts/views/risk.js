/* Mục Bản Đồ Rủi Ro (risk) · thiết kế design/2026-11-12/RuiRo.dc.html
 * Lưới ô 100 m = FT.model.riskOf(trung tâm, độ sâu của lần chạy Dự báo gần nhất tại mốc đang xem) (D7).
 * Chỉ số hiển thị: rủi ro tổng hợp (lv) / nguy cơ ngập (hz) / phơi nhiễm (E) / dễ tổn thương (V) — thành phần AHP.
 * Đầu vào Dự báo đã sửa mà chưa chạy → khung "Chưa có dự báo cho đầu vào này" (D7). Mốc mở từ link Dự báo: FT.scn.viewStep.
 * 2D mặc định; 3D → nhà trung tính + cột báo lũ (FT.floodView.plain3d, Ruling P2). Phân bố theo đối tượng, hồ sơ phường = FT.mock (minh họa*).
 */
(function () {
  'use strict';
  FT.views = FT.views || {};
  var root, tip, st = { step: 12, obj: 'dan_cu', metric: 'lv', showPrev: false, ward: 0, canal: true }, last = { hist: [0, 0, 0, 0, 0], cells: 0, R: null };
  var GROUP = ['risk-cells', 'risk-hot', 'risk-ct'].concat(FT.hotPulse.ids('risk-hot'));
  var RK = function (l) { return FT.RISK[l].c; };
  var DEPTH = ['#BFDDF0', '#7FB8DD', '#1C6EA4', '#0B3954'];
  var METRIC = {
    lv: { title: 'Cấp rủi ro', prop: 'lv', rows: [5, 4, 3, 2, 1].map(function (v) { return { v: v, c: RK(v), t: 'Cấp ' + v + ' · ' + FT.RISK[v].n }; }) },
    hz: { title: 'Cấp nguy cơ (theo độ sâu)', prop: 'hz', rows: [4, 3, 2, 1].map(function (v) { return { v: v, c: DEPTH[v - 1], t: 'Cấp ' + v + ' · ' + ['≥ 0,1 m', '≥ 0,3 m', '≥ 0,5 m', '≥ 1,0 m'][v - 1] }; }) },
    E: { title: 'Cấp phơi nhiễm (mật độ nhà)', prop: 'e5', rows: [5, 4, 3, 2, 1].map(function (v) { return { v: v, c: RK(v), t: 'Cấp ' + v + (v === 1 ? ' · thưa' : v === 5 ? ' · dày' : '') }; }) },
    V: { title: 'Cấp dễ tổn thương (nhà thấp)', prop: 'v5', rows: [5, 4, 3, 2, 1].map(function (v) { return { v: v, c: RK(v), t: 'Cấp ' + v + ' · ' + ((v - 1) * 20) + '–' + (v * 20) + '% nhà thấp' }; }) }
  };
  function $(s) { return root.querySelector(s); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clockAt(k) { var d = new Date(FT.NOW.getTime() + k * 15 * 60e3); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function lab(k) { if (!k) return 'Bây giờ'; var m = k * 15, h = Math.floor(m / 60), mm = m % 60; return h ? '+' + h + ' giờ' + (mm ? ' ' + mm + '′' : '') : '+' + mm + ' phút'; }
  function n() { return FT.scn.steps(FT.scn.lastRun); }
  function cls5(x) { return Math.min(5, Math.max(1, Math.ceil(x * 5))); }
  function noRun() { return FT.scn.dirty() && !st.showPrev; }
  function inTxt(o) { return FT.fmt(o.rain, o.rain % 1 ? 1 : 0) + ' mm/h × ' + o.dur + ' h'; }

  /* ô rủi ro của cả hai trung tâm tại mốc đang xem */
  function compute() {
    var feats = [];
    ['CM', 'BL'].forEach(function (c) {
      var r = FT.Flood3D.result('fc', c); if (!r) return;
      var R = FT.model.riskOf(c, r.run[st.step].d);
      if (c === FT.settings.center) last = { hist: R.hist.slice(), cells: 0, R: R };
      R.cells.forEach(function (x) {
        feats.push({ type: 'Feature', properties: { c: c, lv: x.lv, hz: x.hz, e5: cls5(x.E), v5: cls5(x.V), pop: x.pop, houses: x.houses, depth: x.depth, low: x.low }, geometry: { type: 'Polygon', coordinates: x.poly } });
      });
    });
    last.cells = feats.length;
    return { type: 'FeatureCollection', features: feats };
  }
  function paint() {
    var m = FT.map; if (!m || !m.getLayer('risk-cells')) return;
    var M = METRIC[st.metric], ex = ['match', ['get', M.prop]];
    M.rows.forEach(function (r) { ex.push(r.v, r.c); }); ex.push('#cccccc');
    m.setPaintProperty('risk-cells', 'fill-color', ex);
    m.setPaintProperty('risk-cells', 'fill-opacity', st.metric === 'lv' ? ['case', ['<=', ['get', 'lv'], 2], 0.55, 0.78] : 0.72);
  }
  /* ---------------- điểm nóng ngập lịch sử: màu + sóng theo cấp rủi ro của ô chứa điểm (FT.hotPulse, core/hotpulse.js) ---------------- */
  function hotData(fc) { return FT.hotPulse.withLevels(fc.features.map(function (f) { return { c: f.properties.c, lv: f.properties.lv, depth: f.properties.depth, ring: f.geometry.coordinates[0] }; })); }
  function pulseSync() { FT.hotPulse.sync(); }

  function refreshMap() {
    var m = FT.map, s = m && m.getSource('risk-cells'); if (!s) return;
    var fc = compute(); s.setData(fc); paint();
    if (m.getSource('risk-hot')) m.getSource('risk-hot').setData(hotData(fc));
    pulseSync();
    if (FT.isView('risk') && FT.mapMode('risk') === '3d' && FT.Flood3D.state.plain) FT.Gauge3D.setLevels(FT.Gauge3D.levelsFrom('fc', st.step));
  }

  function addLayers() {
    var m = FT.map, D = FT.data;
    if (m.getSource('risk-cells')) return;
    var fc = compute();
    m.addSource('risk-cells', { type: 'geojson', data: fc });
    var below = m.getLayer('kenh-vien') ? 'kenh-vien' : undefined;
    m.addLayer({ id: 'risk-cells', type: 'fill', source: 'risk-cells', layout: { visibility: 'none' }, paint: { 'fill-color': '#ccc', 'fill-opacity': 0.75, 'fill-outline-color': 'rgba(255,255,255,0.6)' } }, below);
    m.addSource('risk-hot', { type: 'geojson', data: hotData(fc) });
    m.addLayer({ id: 'risk-hot', type: 'circle', source: 'risk-hot', layout: { visibility: 'none' }, paint: {} });
    FT.hotPulse.addLayers(m, 'risk-hot', 'risk-hot');  /* sóng risk-hot-pulse-1…5 dưới chấm + tô chấm theo cấp */
    FT.hotPulse.register('risk-hot', function () { return FT.isView('risk') && FT.layerOn('risk-hot') && !noRun(); });
    m.addSource('risk-ct', { type: 'geojson', data: { type: 'FeatureCollection', features: D.works.map(function (w) { return { type: 'Feature', properties: { name: w.name }, geometry: { type: 'Point', coordinates: w.lnglat } }; }) } });
    m.addLayer({ id: 'risk-ct', type: 'circle', source: 'risk-ct', layout: { visibility: 'none' }, paint: { 'circle-radius': 6, 'circle-color': '#33393F', 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2 } });
    paint();
    FT.mapGroup('risk', GROUP);
    m.on('mousemove', 'risk-hot', function (e) {
      if (!FT.isView('risk')) return;
      var p = e.features[0].properties, L = FT.RISK[p.lv];
      m.getCanvas().style.cursor = 'pointer';
      tip.show('<b>' + FT.esc(p.name) + '</b>' +
        '<span>Điểm nóng ngập lịch sử' + (p.su_kien != null ? ' · ' + FT.fmt(+p.su_kien, 0) + ' lần ngập' : '') + (p.sau != null ? ' · sâu nhất ' + FT.fmt(+p.sau, 0) + ' cm' : '') + '</span><br>' +
        '<span>Cấp rủi ro tại mốc đang xem: <b style="color:' + L.c + '">' + p.lv + ' · ' + L.n + '</b>' + FT.MH + '</span>', e.point.x, e.point.y);
    });
    m.on('mouseleave', 'risk-hot', function () { m.getCanvas().style.cursor = ''; tip.hide(); });
    m.on('mousemove', 'risk-cells', function (e) {
      if (!FT.isView('risk')) return;
      if (m.getLayer('risk-hot') && FT.layerOn('risk-hot') && m.queryRenderedFeatures(e.point, { layers: ['risk-hot'] }).length) return;  /* chấm điểm nóng ưu tiên */
      var p = e.features[0].properties, lv = p.lv;
      m.getCanvas().style.cursor = 'pointer';
      tip.show('<b>Ô 100 m · Cấp ' + lv + ' ' + FT.RISK[lv].n + FT.MH + '</b>' +
        '<span>~' + FT.fmt(Math.round(p.pop / 10) * 10, 0) + ' người · ' + FT.fmt(p.houses, 0) + ' nhà (Open Buildings)</span><br>' +
        '<span>Ngập dự báo ' + FT.fmt(p.depth, 2) + ' m' + FT.MH + ' · nguy cơ cấp ' + p.hz + '</span><br><span>Nhà thấp &lt; 4,5 m: ' + p.low + '%</span>', e.point.x, e.point.y);
    });
    m.on('mouseleave', 'risk-cells', function () { m.getCanvas().style.cursor = ''; tip.hide(); });
  }

  /* ---------------- vẽ panel ---------------- */
  function render() {
    var c = FT.settings.center, lr = FT.scn.lastRun; if (!lr) return;
    var nr = noRun();
    $('#risk-h1').textContent = 'Phân vùng rủi ro ngập · ' + FT.CENTERS[c].name;
    $('#rk-run').hidden = nr;
    $('#rk-run').innerHTML = 'Theo dự báo lúc <b>' + FT.clock(lr.at).split(' · ')[0] + '</b> · ' + inTxt(lr) + ' · mực nước ' + FT.fmt(lr.lvl, 2) + ' m · <a href="#/forecast">Sửa đầu vào ↗</a>';
    $('#rk-has').hidden = nr; $('#rk-norun').hidden = !nr; $('#rk-nomap').hidden = !nr; $('#rk-bottom').hidden = nr;
    if (nr) {
      var I = FT.scn.inputs;
      $('#rk-noin').innerHTML = '<div><span>Lượng mưa</span><b>' + FT.fmt(I.rain, I.rain % 1 ? 1 : 0) + ' mm/h</b></div><div><span>Thời gian mưa</span><b>' + I.dur + ' h</b></div><div><span>Mực nước lũ</span><b>' + FT.fmt(I.lvl, 2) + ' m</b></div>';
      $('#rk-prev').textContent = 'Xem kết quả lần chạy trước (' + inTxt(lr) + ')';
      pulseSync();
      return;
    }
    st.step = Math.max(0, Math.min(n(), st.step));
    var rg = $('#rk-step'); rg.max = n(); rg.value = st.step; FT.rangeFill(rg);
    $('#rk-tl-b').textContent = '+' + lr.dur + ' giờ';
    $('#rk-at-l').textContent = lab(st.step); $('#rk-at-c').textContent = clockAt(st.step);
    refreshMap();
    renderLegend(); renderObj(c); renderBottom(c);
  }
  function renderLegend() {  /* chú giải cấp đã bỏ (13/11/2026); chỉ đổi nhãn lớp ô theo chỉ số */
    $('#rk-cells-l').innerHTML = FT.esc($('#rk-index').selectedOptions[0].text) + FT.MH;
  }
  function renderObj(c) {
    var O = FT.mock.OBJECTS.filter(function (o) { return o.k === st.obj; })[0], all = FT.mock.riskByObject(c, last.R || { cells: [], hist: [0, 0, 0, 0, 0], pop: [0, 0, 0, 0, 0] }), d = all[st.obj];
    var dec = st.obj === 'giao_thong' ? 1 : 0;
    $('#rk-donut-u').innerHTML = FT.esc(O.n + ' · ' + d.unit) + FT.MH;
    FT.svgDonut($('#rk-donut'), [5, 4, 3, 2, 1].map(function (l) { return { name: 'Cấp ' + l + ' · ' + FT.RISK[l].n, v: d.v[l - 1], c: FT.RISK[l].c }; }), { label: O.n, unit: d.unit, dec: dec });
    $('#rk-areas-h').textContent = 'Khu vực rủi ro cao · ' + O.n;
    /* cấp trong danh sách = 2 cấp cao nhất có số liệu → không mâu thuẫn với biểu đồ tròn bên trên */
    var top = [5, 4, 3, 2, 1].filter(function (l) { return d.v[l - 1] > 0; }); if (!top.length) top = [1];
    $('#rk-areas').innerHTML = FT.mock.highRiskList(c, st.obj).map(function (a, i) {
      var lv = i < 2 ? top[0] : (top[1] || top[0]);
      return '<div class="rk-area"><span class="lv" style="background:' + FT.RISK[lv].c + '">Cấp ' + lv + ' · ' + FT.RISK[lv].n + '</span><span class="t"><b>' + FT.esc(a.name) + '</b><span>' + FT.esc(a.txt) + FT.MH + '</span></span></div>';
    }).join('');
  }
  function renderBottom(c) {
    var WN = FT.mock.wardNames(c), seg = $('#rk-wards');
    if (st.ward >= WN.length) st.ward = 0;
    if (seg.getAttribute('data-c') !== c) {
      seg.innerHTML = WN.map(function (w, i) { return '<button type="button" data-v="' + i + '">' + FT.esc(w) + '</button>'; }).join('');
      seg.setAttribute('data-c', c);
    }
    var P = FT.mock.wardProfile(c, FT.scn.totals('fc', c, st.step), st.ward), M = FT.MH;
    FT.setSeg(seg, String(st.ward));
    var row = function (k, v) { return '<div class="r"><span>' + k + '</span><b>' + v + M + '</b></div>'; };
    $('#rk-prof').innerHTML = '<div class="hd"><b>' + FT.esc(P.name) + '</b><span>Cấp cao nhất: ' + P.maxLv + ' · ' + FT.RISK[P.maxLv].n + '</span></div>' +
      row('Dân trong vùng ngập', FT.fmt(P.pop, 0)) + row('Người cao tuổi', FT.fmt(P.elderly, 0)) + row('Trẻ em', FT.fmt(P.children, 0)) +
      row('Người khuyết tật', FT.fmt(P.disabled, 0)) + row('Hộ nghèo', FT.fmt(P.poor, 0)) + row('Trường học / trạm y tế bị ngập', P.schools + ' / ' + P.health) +
      row('Đường ngập', FT.fmt(P.roadsKm, 1) + ' km') + '<div class="r dmg"><span>Thiệt hại ước tính <span class="s">(tham khảo)</span></span><b>' + FT.fmt(P.damage, 1) + ' tỷ đ' + M + '</b></div>';
    var rows = FT.data.paRows(c);
    $('#rk-pa').innerHTML = '<thead><tr><th scope="col">#</th><th scope="col">Phương án</th><th scope="col">Dân giảm</th><th scope="col">Chi phí (tỷ)</th><th scope="col">Người/tỷ</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        return '<tr><th scope="row">' + (i + 1) + '. ' + r.p.id + '</th><td class="l"><span class="pn">' + FT.esc(r.p.name) + '</span><span class="pk">' + FT.esc(r.p.kind) + '</span></td>' +
          '<td>' + FT.fmt(Math.round(r.n / 10) * 10, 0) + M + '</td><td>' + FT.esc(r.p.costTxt) + (r.p.mh ? M : '') + '</td><td class="tot">' + FT.fmt(r.ratio, r.ratio >= 10 ? 0 : 1) + M + '</td></tr>';
      }).join('') + '</tbody>';
  }

  function apply3d() {
    FT.floodView.plain3d('risk', function () { return FT.Gauge3D.levelsFrom('fc', st.step); });
  }

  FT.views.risk = {
    map: true,
    state: function () { return { step: st.step, metric: st.metric, hist: last.hist.slice(), cells: last.cells, obj: st.obj }; },
    mount: function () {
      root = FT.$('[data-view="risk"]');
      tip = FT.tip(FT.$('#risk-mapcard'));
      FT.bindMapControls(FT.$('#risk-mapcard [data-mapctl]'), 'risk');
      FT.layerPanel(root, { viewId: 'risk', onToggle: function (k, on) { FT.floodView.onToggle(st, k, on); } });
      $('#rk-step').addEventListener('input', function (e) { st.step = +e.target.value; render(); });
      $('#rk-obj').addEventListener('change', function (e) { st.obj = e.target.value; renderObj(FT.settings.center); });
      $('#rk-index').addEventListener('change', function (e) { st.metric = e.target.value; paint(); renderLegend(); pulseSync(); });
      root.addEventListener('change', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-layer') === 'risk-hot') setTimeout(pulseSync, 0); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) pulseSync(); });
      $('#rk-prev').addEventListener('click', function () { st.showPrev = true; render(); });
      FT.bindSeg($('#rk-wards'), function (v) { st.ward = +v; renderBottom(FT.settings.center); });
      document.addEventListener('ft:settings', function () { if (FT.isView('risk')) render(); });
      document.addEventListener('ft:scn', function (e) {
        st.showPrev = false;
        if (e.detail.type === 'run') st.step = n();
        if (FT.isView('risk')) render();
      });
      document.addEventListener('ft:mapmode', function (e) { if (e.detail.view === 'risk') apply3d(); });
      return FT.scn.ensure().then(function () {
        addLayers();
        if (!FT.scn.lastRun) return FT.scn.runForecast().then(function () { st.step = n(); });
      });
    },
    enter: function () {
      if (FT.scn.viewStep != null) { st.step = FT.scn.viewStep; FT.scn.viewStep = null; }
      FT.showGroup('risk');
      FT.floodView.sync(root, st);
      if (FT.mapMode('risk') !== '3d') FT.floodView.plainOff();
      render();
      apply3d();
      FT.floodView.onToggle(st, 'canal', st.canal !== false);
    },
    pulseRunning: function () { return FT.hotPulse.running(); },
    leave: function () {
      if (tip) tip.hide();
      FT.hotPulse.stop();
      FT.floodView.plainOff();
      FT.floodView.leave('risk');
    }
  };
})();
