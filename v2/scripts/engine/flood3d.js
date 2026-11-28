/* FloodTwin 3D · cảnh ngập 3D trên bản đồ dùng chung FT.map (v2/CLAUDE.md §5)
 * Nhà 2.5D vẽ bằng 2 lớp fill-extrusion dùng chung 1 nguồn:
 *   flood-nha-ngam : base 0,            height = min(h, d_t × k)   → phần tường ngâm nước
 *   flood-nha-kho  : base = min(h, d_t × k), height = h            → phần khô, giữ màu gốc
 * Khối nước: mỗi ô ~20 m extrude 0 → d_t × k, bán trong suốt, màu theo thang độ sâu.
 * Hai kết quả song song: 'now' (Hiện trạng = SC0) và 'fc' (Dự báo). Thuộc tính nhà: n0..n12 / f0..f12.
 * Đổi mốc t / kết quả chỉ gọi setPaintProperty (+ setData lớp nước khi đổi kết quả); nhà chỉ setData sau khi chạy mô hình.
 * FT_NHA (data/buildings.js) nạp muộn: giải mã trong attach(), đếm FT.Flood3D.decodeCount (phải = 1 mỗi phiên).
 */
(function () {
  'use strict';
  var M = FT.model;
  var COL = { ngam: '#2F6E9E', kho: '#D9DEE3', duong: '#B9C3CD', ct: '#33393F', plain: '#C9D1D9' };
  var PRE = { now: 'n', fc: 'f' };
  var S = { bg: '#ECEFF2', t: 12, k: 1, key: 'now', res: { now: {}, fc: {} }, map: null, flat: false, plain: false, shownCells: null, attached: null };
  var BLD = null;
  var IDS = ['flood-duong', 'flood-ranh', 'flood-nha-ngam', 'flood-nha-kho', 'flood-nuoc', 'flood-song', 'flood-nong', 'flood-ct'];

  /* ---------- dựng GeoJSON nhà (giải mã micro-độ) — chạy 1 lần trong attach ---------- */
  function decode() {
    var out = {};
    Object.keys(FT_NHA).forEach(function (k) {
      var N = FT_NHA[k], o = N.o, feats = [];
      for (var i = 0; i < N.r.length; i++) {
        var r = N.r[i], ring = [];
        for (var j = 0; j < r.length; j += 2) ring.push([+(o[0] + r[j] / 1e6).toFixed(6), +(o[1] + r[j + 1] / 1e6).toFixed(6)]);
        ring.push(ring[0]);
        var h0 = N.h[i];
        feats.push({ type: 'Feature', id: i, properties: { c: k, i: i, h: Math.max(3, h0 || 0), h0: h0 || 0 }, geometry: { type: 'Polygon', coordinates: [ring] } });
      }
      out[k] = feats;
    });
    FT.Flood3D.decodeCount++;
    return out;
  }

  /* ---------- biểu thức sơn ---------- */
  var D = function (t) { return ['coalesce', ['get', PRE[S.key] + t], 0]; };
  var cut = function (t, k) { return ['min', ['get', 'h'], ['*', D(t), k]]; };
  /* vật liệu nước 3D: đậm hơn thang chú giải để nổi trên nền xám (thứ tự sáng → tối giữ nguyên) */
  var WATER3D = ['#2C648F', '#17507A', '#0E3A5A', '#082030'];  /* phương án B: đậm hơn bản gốc 25% (độ sáng × 0,75) */
  function depthColor(t) {
    /* ô chưa ngập (< 0,1 m): tô đúng màu nền để không hiện mảng xám (fill-extrusion bỏ qua alpha nên không dùng được trong suốt) */
    return ['step', D(t), S.bg, 0.1, WATER3D[0], 0.3, WATER3D[1], 0.5, WATER3D[2], 1.0, WATER3D[3]];
  }
  function paint(map) {
    var t = S.t, k = S.flat ? 0 : S.k, H = S.flat ? 0 : ['get', 'h'];
    if (S.plain) {
      map.setPaintProperty('flood-nha-kho', 'fill-extrusion-base', 0);
      map.setPaintProperty('flood-nha-kho', 'fill-extrusion-height', H);
      map.setPaintProperty('flood-nha-kho', 'fill-extrusion-color', COL.plain);
      return;
    }
    map.setPaintProperty('flood-nha-kho', 'fill-extrusion-color', COL.kho);
    map.setPaintProperty('flood-nha-kho', 'fill-extrusion-height', H);
    map.setPaintProperty('flood-nha-ngam', 'fill-extrusion-height', S.flat ? 0 : cut(t, k));
    map.setPaintProperty('flood-nha-kho', 'fill-extrusion-base', S.flat ? 0 : cut(t, k));
    map.setPaintProperty('flood-nha-ngam', 'fill-extrusion-color', S.flat ? ['step', D(t), COL.kho, 0.1, COL.ngam] : COL.ngam);
    map.setPaintProperty('flood-nuoc', 'fill-extrusion-height', ['max', 0, ['-', ['*', D(t), k], 0.06]]); /* thấp hơn mặt sóng 6 cm để không tranh độ sâu */
    map.setPaintProperty('flood-nuoc', 'fill-extrusion-color', S.flat ? ['step', D(t), S.bg].concat(FT.DEPTH.reduce(function (a, x) { return a.concat([x.v, x.c]); }, [])) : depthColor(t));
    map.setPaintProperty('flood-ranh', 'line-opacity', ['case', ['>=', D(t), 0.1], 0.9, 0]);
    if (S.wave) S.wave.setTK(t, k);
    /* ô chưa ngập (< 0,1 m) ẩn hẳn: tô màu nền vẫn lộ vệt do ánh sáng 3D làm mặt trên đậm/nhạt khác nền */
    map.setFilter('flood-nuoc', ['>=', D(t), 0.1]);
  }

  /* ---------- chạy mô hình, gán d0..d12 (tiền tố theo kết quả) cho nhà và ô ---------- */
  function runCenter(key, k, sc) {
    var G = M.CEN[k], t0 = performance.now(), run = M.run(k, sc), ms = performance.now() - t0;
    var feats = BLD[k], pre = PRE[key];
    for (var i = 0; i < feats.length; i++) {
      var p = feats[i].properties, c = G.bcell[i];
      for (var t = 0; t <= 12; t++) p[pre + t] = Math.round(run[t].d[c] * 1000) / 1000;
    }
    /* Hiển thị: khi bờ đã ngập thì nước ngập phủ luôn lòng sông/kênh (ngập đè lên sông).
       Vùng sông = ô kênh nở thêm 1 ô (khớp dải kênh ~40 m trên bản đồ). Ô vùng sông chưa ngập lấy độ sâu lớn nhất
       của ô bờ trong bán kính 2 ô. Chỉ để vẽ, không đổi thống kê. */
    var N = G.nx * G.ny, W = G.water, zone = new Uint8Array(N), nx = G.nx, ny = G.ny;
    for (var q0 = 0; q0 < N; q0++) if (W[q0]) {
      var qx = q0 % nx, qy = (q0 / nx) | 0;
      for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) { var xx = qx + ox, yy = qy + oy; if (xx >= 0 && yy >= 0 && xx < nx && yy < ny) zone[yy * nx + xx] = 1; }
    }
    var disp = run.map(function (r) {
      var d = r.d, out = Float32Array.from(d);
      for (var q1 = 0; q1 < N; q1++) {
        if (!zone[q1] || d[q1] >= 0.1) continue;
        var x1 = q1 % nx, y1 = (q1 / nx) | 0, m = 0;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          var x2 = x1 + dx, y2 = y1 + dy; if (x2 < 0 || y2 < 0 || x2 >= nx || y2 >= ny) continue;
          var j2 = y2 * nx + x2; if (!zone[j2] && d[j2] > m) m = d[j2];
        }
        if (m >= 0.1) out[q1] = m;
      }
      return out;
    });
    /* ô nước: chỉ giữ ô có lúc nào đó sâu ≥ 0,1 m */
    var cells = [], raw = [], B = G.bb;
    for (var q = 0; q < N; q++) {
      var mx = 0; for (var s = 0; s <= 12; s++) if (disp[s][q] > mx) mx = disp[s][q];
      if (mx < 0.1) continue;
      var x = q % G.nx, y = Math.floor(q / G.nx), x0 = B[0] + x * G.dx, y0 = B[1] + y * G.dy;
      var pr = { c: k }; for (var s2 = 0; s2 <= 12; s2++) pr[pre + s2] = Math.round(disp[s2][q] * 1000) / 1000;
      var ring = [[x0, y0], [x0 + G.dx, y0], [x0 + G.dx, y0 + G.dy], [x0, y0 + G.dy]], dd = []; for (var s3 = 0; s3 <= 12; s3++) dd.push(pr[pre + s3]);
      raw.push({ ring: ring, d: dd });
      cells.push({ type: 'Feature', properties: pr, geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x0 + G.dx, y0], [x0 + G.dx, y0 + G.dy], [x0, y0 + G.dy], [x0, y0]]] } });
    }
    var stats = run.map(function (r) { return M.stats(k, r.d); });
    /* khu trũng nhất: ô sâu nhất ở +3 giờ */
    var d3 = run[12].d, imax = 0; for (var z = 0; z < d3.length; z++) if (d3[z] > d3[imax]) imax = z;
    S.res[key][k] = { run: run, ms: ms, stats: stats, cells: cells, raw: raw, focus: M.cellLL(k, imax), sc: sc };
    return S.res[key][k];
  }

  function fc(f) { return { type: 'FeatureCollection', features: f }; }
  function cellsOf(key) { var r = S.res[key]; return (r.CM ? r.CM.cells : []).concat(r.BL ? r.BL.cells : []); }
  function rawOf(key) { var r = S.res[key]; return (r.CM ? r.CM.raw : []).concat(r.BL ? r.BL.raw : []); }
  function setWater(map) {
    map.getSource('flood-nuoc').setData(fc(cellsOf(S.key)));
    if (S.wave) S.wave.setCells(rawOf(S.key));
    S.shownCells = S.key; S.shownRev = S.rev[S.key];
  }
  S.rev = { now: 0, fc: 0 };
  /* gom các lần chạy trong cùng một lượt → setData nhà 1 lần */
  var flushQ = false;
  function scheduleFlush() {
    if (flushQ) return; flushQ = true;
    Promise.resolve().then(function () {
      flushQ = false; var map = S.map; if (!map || !map.getSource('flood-nha')) return;
      map.getSource('flood-nha').setData(fc(BLD.CM.concat(BLD.BL)));
      if (S.shownCells === S.key && S.shownRev !== S.rev[S.key]) setWater(map);
      paint(map);
    });
  }

  /* ---------- lớp riêng (đường, công trình, điểm nóng) từ FT_REAL ---------- */
  function realSources() {
    var R = window.FT_REAL;
    var lines = function (key, extra) { var f = []; Object.keys(R.centers).forEach(function (k) { (R.centers[k][key] || []).forEach(function (r) { f.push({ type: 'Feature', properties: Object.assign({ c: k }, extra ? extra(r) : {}), geometry: { type: 'LineString', coordinates: r.c } }); }); }); return fc(f); };
    var pts = function (key, prop) { var f = []; Object.keys(R.centers).forEach(function (k) { (R.centers[k][key] || []).forEach(function (p) { f.push({ type: 'Feature', properties: prop(p, k), geometry: { type: 'Point', coordinates: [p.x, p.y] } }); }); }); return fc(f); };
    return {
      duong: lines('duong', function (r) { return { cap: r.highway || '' }; }),
      ct: pts('ct', function (p, k) { return { c: k, ten: p.ten, loai: p.loai }; }),
      nong: pts('nong', function (p, k) { return { c: k, ten: p.ma_diem_nong + ' · ' + (p.ten_tuyen || '') }; })
    };
  }

  var attachP = null;
  FT.Flood3D = {
    state: S,
    decodeCount: 0,
    layerIds: IDS.slice(),
    attach: function (map, opt) {
      if (attachP) return attachP;
      opt = opt || {};
      attachP = new Promise(function (resolve) {
        BLD = BLD || decode();
        FT.onMap(function (m) {
          S.map = m;
          var src = realSources();
          m.addSource('flood-duong', { type: 'geojson', data: src.duong });
          m.addSource('flood-ct', { type: 'geojson', data: src.ct });
          m.addSource('flood-nong', { type: 'geojson', data: src.nong });
          m.addSource('flood-nha', { type: 'geojson', data: fc([]) });
          m.addSource('flood-nuoc', { type: 'geojson', data: fc([]) });
          var hid = { visibility: 'none' };
          m.addLayer({ id: 'flood-duong', type: 'line', source: 'flood-duong', layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': COL.duong, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 17, 5] } });
          m.addLayer({ id: 'flood-ranh', type: 'line', source: 'flood-nuoc', layout: hid, paint: { 'line-color': '#1C6EA4', 'line-width': 1, 'line-opacity': 0 } });
          m.addLayer({ id: 'flood-nha-ngam', type: 'fill-extrusion', source: 'flood-nha', layout: hid, paint: { 'fill-extrusion-color': COL.ngam, 'fill-extrusion-height': 0, 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 1 } });
          m.addLayer({ id: 'flood-nha-kho', type: 'fill-extrusion', source: 'flood-nha', layout: hid, paint: { 'fill-extrusion-color': COL.kho, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 1 } });
          m.addLayer({ id: 'flood-nuoc', type: 'fill-extrusion', source: 'flood-nuoc', layout: hid, paint: { 'fill-extrusion-color': depthColor(12), 'fill-extrusion-height': 0, 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.7, 'fill-extrusion-vertical-gradient': true } });
          m.addLayer({ id: 'flood-nong', type: 'circle', source: 'flood-nong', layout: hid, paint: { 'circle-radius': 5, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#0B3954', 'circle-stroke-width': 2.5, 'circle-pitch-alignment': 'map' } });
          m.addLayer({ id: 'flood-ct', type: 'circle', source: 'flood-ct', layout: hid, paint: { 'circle-radius': 6, 'circle-color': COL.ct, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2 } });
          S.wave = new FTWaveLayer({ id: 'flood-song', shallow: '#15527B', deep: '#082030', alpha: 0.85, animate: false });
          m.addLayer(S.wave, 'flood-nong');
          m.setLayoutProperty('flood-song', 'visibility', 'none');
          resolve(S);
        });
      });
      return attachP;
    },
    /* chạy kịch bản cho một kết quả + trung tâm; dữ liệu GPU cập nhật gộp ở cuối lượt */
    run: function (key, center, sc) {
      var r = runCenter(key, center, sc);
      S.rev[key]++;
      scheduleFlush();
      return r;
    },
    result: function (key, center) { return S.res[key] && S.res[key][center] || null; },
    /* hiện kết quả key tại mốc step */
    show: function (key, step) {
      S.t = Math.max(0, Math.min(12, step | 0));
      var map = S.map; if (!map || !map.getLayer('flood-nha-ngam')) { S.key = key; return; }
      var changed = S.key !== key; S.key = key;
      if (changed || S.shownCells !== key || S.shownRev !== S.rev[key]) setWater(map);
      paint(map);
    },
    setFlat: function (on) { S.flat = !!on; if (S.map && S.map.getLayer('flood-nha-ngam')) paint(S.map); if (S.wave) S.wave.setVisible(!on && !S.plain); },
    /* nhà trung tính, ẩn nước (IoT / Rủi ro ở chế độ 3D) */
    setPlain: function (on) {
      S.plain = !!on; var map = S.map; if (!map || !map.getLayer('flood-nha-kho')) return;
      ['flood-nha-ngam', 'flood-nuoc', 'flood-ranh', 'flood-song'].forEach(function (l) { if (on) map.setLayoutProperty(l, 'visibility', 'none'); });
      if (S.wave) S.wave.setVisible(!on && !S.flat);
      paint(map);
    },
    setWaveAnimate: function (on) { if (S.wave) S.wave.setAnimate(!!on); },
    setExaggeration: function (k) { S.k = k; if (S.map && S.map.getLayer('flood-nha-ngam')) paint(S.map); },
    flyTo: function (key, k, instant) {
      var r = FT.Flood3D.result(key, k); if (!r || !S.map) return;
      S.map.flyTo({ center: r.focus, zoom: 17, pitch: 55, bearing: -20, duration: instant ? 0 : 1600, essential: true });
    },
    /* tra cứu nhà dưới con trỏ */
    pick: function (point) {
      if (!S.map || !S.map.getLayer('flood-nha-kho') || S.plain) return null;
      var f = S.map.queryRenderedFeatures(point, { layers: ['flood-nha-kho', 'flood-nha-ngam'] })[0];
      if (!f) return null;
      var p = f.properties, d = p[PRE[S.key] + S.t] || 0;
      return { h: p.h0, hEff: p.h, d: d, pct: Math.min(100, d / p.h * 100), c: p.c, i: p.i };
    }
  };
})();
