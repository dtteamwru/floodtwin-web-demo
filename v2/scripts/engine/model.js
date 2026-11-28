/* FloodTwin 3D · mô hình ngập và rủi ro MINH HỌA, chuyển nguyên từ prototype Cesium (LINH_new/src/app.html):
 *   - lưới ~20 m (0,00018°), địa hình tương đối từ Copernicus DSM đã lọc mái nhà (prep/prep_real.py)
 *   - simulate(): triều lan từ ô kênh (flood-fill) + mưa vượt năng lực tiêu dồn về ô trũng theo khối 10×10 ô
 *   - riskOf(): ô 100 m, nguy cơ 4 cấp theo độ sâu × phơi nhiễm (mật độ nhà thật) × dễ tổn thương (tỷ lệ nhà thấp < 4,5 m)
 * Đây KHÔNG phải mô hình thủy lực. Mọi kết quả gắn dấu * trên giao diện.
 */
(function () {
  'use strict';
  var R = window.FT_REAL, M = (FT.model = {});
  M.PEOPLE_PER_HOUSE = 3.6;
  M.AHP = { H: 0.5, E: 0.3, V: 0.2 };
  M.SC0 = { rain: 200, tide: 1.21, gate: 'auto', cap: 60, drainBoost: 0, canalDrop: 0, pond: 0, raise: 0 };
  M.PA = [
    { id: 'PA1', name: 'Vận hành cống theo triều, đóng sớm', kind: 'phi công trình', cost: 6, costTxt: '6', mh: true, mod: { gate: 'auto', canalDrop: 0.12, drainBoost: 12 } },
    { id: 'PA2', name: 'Nâng cấp 12 tuyến thoát nước 2026', kind: 'công trình', cost: 265, costTxt: '> 265', mh: false, mod: { drainBoost: 45 } },
    { id: 'PA3', name: 'Trạm bơm tiêu 2 × 2 m³/s', kind: 'công trình', cost: 120, costTxt: '120', mh: true, mod: { canalDrop: 0.3, drainBoost: 35 } },
    { id: 'PA4', name: 'Hồ điều hòa, ô trữ nước 6 ha', kind: 'công trình', cost: 90, costTxt: '90', mh: true, mod: { pond: 0.35 } },
    { id: 'PA5', name: 'Cảnh báo sớm, kê cao tài sản', kind: 'phi công trình', cost: 4, costTxt: '4', mh: true, mod: {}, vul: 0.7 }
  ];

  /* ---------- lưới mỗi trung tâm ---------- */
  var CEN = (M.CEN = {});
  Object.keys(R.centers).forEach(function (k) {
    var c = R.centers[k], bb = c.bb, nx = c.nx, ny = c.ny;
    var G = { k: k, c: c, bb: bb, nx: nx, ny: ny, dx: (bb[2] - bb[0]) / nx, dy: (bb[3] - bb[1]) / ny };
    G.cellA = (G.dx * 111320 * Math.cos(bb[1] * Math.PI / 180)) * (G.dy * 110570);
    var N = nx * ny, z = Float32Array.from(c.z), water = new Uint8Array(N);
    [].concat(c.kenh, c.kenh50).forEach(function (r) { rasterLine(G, r.c, function (i) { water[i] = 1; z[i] = -0.8; }); });
    var any = false; for (var i = 0; i < N; i++) if (water[i]) { any = true; break; }
    if (!any) for (var x = 0; x < nx; x++) water[x] = 1;
    G.z = z; G.water = water;
    G.bcell = Int32Array.from(c.bcell); G.bh = Float32Array.from(c.bh);
    CEN[k] = G;
  });
  function rasterLine(G, coords, fn) {
    for (var i = 1; i < coords.length; i++) {
      var x0 = coords[i - 1][0], y0 = coords[i - 1][1], x1 = coords[i][0], y1 = coords[i][1];
      var n = Math.ceil(Math.max(Math.abs(x1 - x0) / G.dx, Math.abs(y1 - y0) / G.dy) * 2) + 1;
      for (var s = 0; s <= n; s++) {
        var x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n;
        var ix = Math.floor((x - G.bb[0]) / G.dx), iy = Math.floor((y - G.bb[1]) / G.dy);
        if (ix >= 0 && iy >= 0 && ix < G.nx && iy < G.ny) fn(iy * G.nx + ix);
      }
    }
  }

  /* ---------- mô hình ngập (minh họa) ---------- */
  function hyeto(t) { var T = 3, p = 1; return t <= p ? (t * t) / (p * T) : 1 - ((T - t) * (T - t)) / (T * (T - p)); }
  function tideAt(t, peak) { var base = 0.35; return base + (peak - base) * Math.max(0, Math.sin(Math.PI * (t + 1) / 6)); }
  M.simulate = function (k, sc, t) {
    var G = CEN[k], N = G.nx * G.ny, z = G.z, W = G.water, nx = G.nx, ny = G.ny;
    var rainNow = sc.rain * hyeto(Math.min(t, 3));
    var cap = (sc.cap + sc.drainBoost) * t / 3;
    var excess = Math.max(0, rainNow - cap) * (1 - sc.pond);
    var tide = tideAt(t, sc.tide);
    var closed = sc.gate === 'closed' || (sc.gate === 'auto' && tide > 0.8);
    var canal = (closed ? Math.min(tide, 0.6) + excess * 0.0012 : tide) - sc.canalDrop;
    var dT = new Float32Array(N), seen = new Uint8Array(N), q = [], i, j;
    for (i = 0; i < N; i++) if (W[i]) { seen[i] = 1; q.push(i); }
    while (q.length) {
      i = q.pop(); var x = i % nx, y = (i / nx) | 0;
      var nb = [x > 0 ? i - 1 : -1, x < nx - 1 ? i + 1 : -1, y > 0 ? i - nx : -1, y < ny - 1 ? i + nx : -1];
      for (var m = 0; m < 4; m++) { j = nb[m]; if (j < 0 || seen[j]) continue; if (z[j] < canal) { seen[j] = 1; dT[j] = canal - z[j]; q.push(j); } }
    }
    var d = new Float32Array(N), B = 10;
    for (var by = 0; by < ny; by += B) for (var bx = 0; bx < nx; bx += B) {
      var idx = [];
      for (var yy = by; yy < Math.min(by + B, ny); yy++) for (var xx = bx; xx < Math.min(bx + B, nx); xx++) { i = yy * nx + xx; if (!W[i]) idx.push(i); }
      if (!idx.length) continue;
      var vol = excess / 1000 * idx.length * 0.6, lo = Infinity;
      idx.forEach(function (a) { if (z[a] < lo) lo = z[a]; });
      var hi = lo + 3;
      for (var it = 0; it < 26; it++) { var mid = (lo + hi) / 2, s = 0; for (var q2 = 0; q2 < idx.length; q2++) s += Math.max(0, mid - z[idx[q2]]); if (s > vol) hi = mid; else lo = mid; }
      idx.forEach(function (a) { d[a] = Math.max(dT[a], Math.max(0, lo - z[a])); });
    }
    for (i = 0; i < N; i++) if (W[i]) d[i] = 0;
    return { d: d, tide: tide, canal: canal, closed: closed, rainNow: rainNow, excess: excess };
  };
  M.stats = function (k, d) {
    var G = CEN[k], a10 = 0, a30 = 0, h = 0, h30 = 0, dmax = 0, imax = 0;
    for (var i = 0; i < d.length; i++) { if (d[i] >= 0.1) a10++; if (d[i] >= 0.3) a30++; if (d[i] > dmax) { dmax = d[i]; imax = i; } }
    for (var b = 0; b < G.bcell.length; b++) { var v = d[G.bcell[b]]; if (v >= 0.1) h++; if (v >= 0.3) h30++; }
    var ha = G.cellA / 1e4;
    return { a10: a10 * ha, a30: a30 * ha, h: h, h30: h30, pop: h * M.PEOPLE_PER_HOUSE, dmax: dmax, dmaxLL: M.cellLL(k, imax) };
  };
  M.cellLL = function (k, i) { var G = CEN[k]; return [G.bb[0] + (i % G.nx + 0.5) * G.dx, G.bb[1] + (Math.floor(i / G.nx) + 0.5) * G.dy]; };
  /* 13 mốc 0 → +3 giờ */
  M.run = function (k, sc) { var out = []; for (var s = 0; s <= 12; s++) out.push(M.simulate(k, sc, s * 0.25)); return out; };

  /* ---------- rủi ro ô 100 m ---------- */
  M.riskOf = function (k, d, vulF) {
    vulF = vulF || 1;
    var G = CEN[k], B = 5, nbx = Math.ceil(G.nx / B), nby = Math.ceil(G.ny / B), n = nbx * nby;
    var cnt = new Float32Array(n), low = new Float32Array(n), dm = new Float32Array(n);
    for (var b = 0; b < G.bcell.length; b++) {
      var c = G.bcell[b], x = c % G.nx, y = Math.floor(c / G.nx), j = Math.floor(y / B) * nbx + Math.floor(x / B);
      cnt[j]++; if ((G.bh[b] || 3) < 4.5) low[j]++;
    }
    for (var yy = 0; yy < G.ny; yy++) for (var xx = 0; xx < G.nx; xx++) { var jj = Math.floor(yy / B) * nbx + Math.floor(xx / B); dm[jj] = Math.max(dm[jj], d[yy * G.nx + xx]); }
    var cmax = 0; for (var q = 0; q < n; q++) if (cnt[q] > cmax) cmax = cnt[q]; cmax = cmax || 1;
    var cells = [], hist = [0, 0, 0, 0, 0], pop = [0, 0, 0, 0, 0];
    for (var i = 0; i < n; i++) {
      var hz = dm[i] >= 1 ? 4 : dm[i] >= 0.5 ? 3 : dm[i] >= 0.3 ? 2 : dm[i] >= 0.1 ? 1 : 0;
      if (!hz || !cnt[i]) continue;
      var E = Math.sqrt(cnt[i] / cmax), V = low[i] / cnt[i] * vulF;
      var Rv = M.AHP.H * hz / 4 + M.AHP.E * E + M.AHP.V * V, L = Math.min(5, Math.max(1, Math.ceil(Rv * 5.4)));
      hist[L - 1]++; pop[L - 1] += cnt[i] * M.PEOPLE_PER_HOUSE;
      var bx = i % nbx, by2 = Math.floor(i / nbx);
      var x0 = G.bb[0] + bx * B * G.dx, y0 = G.bb[1] + by2 * B * G.dy, x1 = Math.min(G.bb[2], x0 + B * G.dx), y1 = Math.min(G.bb[3], y0 + B * G.dy);
      cells.push({ id: k + '-' + i, j: i, lv: L, hz: hz, E: E, V: V, houses: cnt[i], pop: cnt[i] * M.PEOPLE_PER_HOUSE, depth: dm[i], low: Math.round(low[i] / cnt[i] * 100),
        poly: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
    }
    return { cells: cells, hist: hist, pop: pop };
  };

  /* kết quả mặc định (kịch bản 200 mm/3h, triều 1,21 m, cống theo triều) + 5 phương án, có cache */
  var cache = {};
  M.base = function (k) {
    if (cache[k]) return cache[k];
    var t0 = performance.now(), run = M.run(k, M.SC0), ms = performance.now() - t0;
    var d3 = run[12].d, R0 = M.riskOf(k, d3);
    var hi = function (r) { return r.pop[2] + r.pop[3] + r.pop[4]; };
    var pa = M.PA.map(function (p) {
      var sc = Object.assign({}, M.SC0, p.mod), r = M.riskOf(k, M.simulate(k, sc, 3).d, p.vul || 1), red = Math.max(0, hi(R0) - hi(r));
      return { p: p, R: r, red: red, eff: red / p.cost };
    });
    cache[k] = { run: run, ms: ms, stats: run.map(function (r) { return M.stats(k, r.d); }), R0: R0, pa: pa };
    return cache[k];
  };
})();
