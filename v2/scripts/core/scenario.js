/* FloodTwin 3D v2 · kết quả mô phỏng dùng chung giữa các mục (Hiện trạng, Dự báo, Rủi ro, Dashboard).
 * - 'now' = Hiện trạng = kịch bản mặc định FT.model.SC0 (D3), chạy 1 lần khi FT.scn.ensure().
 * - 'fc'  = Dự báo = đầu vào thiết kế: mưa (mm/h) × thời gian mưa (h, 1–3) + mực nước lũ (m), cống 'auto' (D2).
 * - ensure(): nạp muộn data/buildings.js (FT.loadScript), gắn cảnh 3D vào FT.map, chạy 'now' cho CM và BL. Gọi nhiều lần = 1 lần.
 * Sự kiện 'ft:scn' trên document: {type:'inputs'} khi đổi đầu vào, {type:'run'} khi chạy xong dự báo.
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  var CENTERS = ['CM', 'BL'];
  var ensureP = null, runP = null;
  function emit(type) { document.dispatchEvent(new CustomEvent('ft:scn', { detail: { type: type } })); }
  function same(a, b) { return !!a && !!b && a.rain === b.rain && a.dur === b.dur && a.lvl === b.lvl; }

  var scn = (FT.scn = {
    LIMITS: { rain: [0, 150], dur: [1, 3], lvl: [0.5, 1.6] },
    inputs: { rain: 65, dur: 3, lvl: 1.21 },
    lastRun: null,
    running: false,
    toSc: function (inp) {
      inp = inp || scn.inputs;
      return Object.assign({}, FT.model.SC0, { rain: inp.rain * inp.dur, tide: inp.lvl, gate: 'auto' });
    },
    /* kẹp về khoảng hợp lệ; rỗng / không phải số → giá trị mặc định */
    clamp: function (k, v) {
      var L = scn.LIMITS[k], d = { rain: 65, dur: 3, lvl: 1.21 }[k];
      v = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v);
      if (!isFinite(v)) v = d;
      v = Math.min(L[1], Math.max(L[0], v));
      return k === 'dur' ? Math.round(v) : k === 'lvl' ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10;
    },
    setInputs: function (patch) {
      Object.keys(patch).forEach(function (k) { if (k in scn.inputs) scn.inputs[k] = scn.clamp(k, patch[k]); });
      emit('inputs');
      return scn.inputs;
    },
    /* diện tích (ha) theo 4 cấp độ sâu 0,1–0,3 / 0,3–0,5 / 0,5–1,0 / ≥ 1,0 tại mốc step — tổng = stats.a10 */
    byDepth: function (key, center, step) {
      var r = FT.Flood3D.result(key, center); if (!r) return [0, 0, 0, 0];
      var d = r.run[step].d, ha = FT.model.CEN[center].cellA / 1e4, out = [0, 0, 0, 0];
      for (var i = 0; i < d.length; i++) { var v = d[i]; if (v >= 0.1) out[v >= 1 ? 3 : v >= 0.5 ? 2 : v >= 0.3 ? 1 : 0] += ha; }
      return out;
    },
    /* tổng cho FT.mock.wards: {a10, h, pop, byDepth} */
    totals: function (key, center, step) {
      var r = FT.Flood3D.result(key, center); if (!r) return null;
      var s = r.stats[step];
      return { a10: s.a10, h: s.h, pop: s.pop, byDepth: scn.byDepth(key, center, step) };
    },
    dirty: function () { return !same(scn.inputs, scn.lastRun); },
    steps: function (inp) { return (inp || scn.lastRun || scn.inputs).dur * 4; },
    ensure: function () {
      if (ensureP) return ensureP;
      ensureP = new Promise(function (resolve, reject) {
        FT.loadScript('data/buildings.js', function (err) {
          if (err) { ensureP = null; reject(err); return; }
          FT.Flood3D.attach(FT.ensureMap()).then(function () {
            CENTERS.forEach(function (k) { FT.Flood3D.run('now', k, FT.model.SC0); });
            /* cột báo lũ 3D (D10): luôn hiện ở Hiện trạng / Dự báo; IoT / Rủi ro bật riêng khi ở chế độ 3D */
            if (FT.Gauge3D) {
              FT.Gauge3D.attach(FT.map);
              FT.Gauge3D.setLevels(FT.Gauge3D.levelsFrom('now', 12));
              FT.mapGroup('current', ['gauge3d']); FT.mapGroup('forecast', ['gauge3d']);
            }
            resolve();
          }, reject);
        });
      });
      return ensureP;
    },
    /* chạy dự báo với đầu vào hiện tại cho CM và BL. Rời mục khi đang chạy vẫn chạy xong (không phụ thuộc mục). */
    runForecast: function () {
      if (runP) return runP;
      var inp = Object.assign({}, scn.inputs), sc = scn.toSc(inp);
      scn.running = true;
      runP = scn.ensure().then(function () {
        var t0 = performance.now();
        CENTERS.forEach(function (k) { FT.Flood3D.run('fc', k, sc); });
        scn.lastRun = { rain: inp.rain, dur: inp.dur, lvl: inp.lvl, at: FT.NOW, ms: performance.now() - t0 };
        scn.running = false; runP = null;
        emit('run');
        return scn.lastRun;
      }, function (e) { scn.running = false; runP = null; throw e; });
      return runP;
    }
  });
})();
