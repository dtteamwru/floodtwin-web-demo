/* FloodTwin 3D v2 · điểm nóng ngập lịch sử: tô màu + sóng báo động theo cấp rủi ro (giống .pulse của marker IoT).
 * Dùng ở Bản Đồ Rủi Ro (lớp risk-hot) và hai mục cảnh ngập Hiện trạng / Dự báo (lớp flood-nong).
 * - Cấp của điểm = cấp rủi ro tổng hợp (lv, FT.model.riskOf) của ô 100 m chứa điểm, tại mốc đang xem; ngoài vùng ngập → cấp 1.
 * - Mỗi điểm phát 1 vòng màu cấp lan ra rồi mờ dần (bán kính 1 → 2,2 lần, độ mờ 0,55 → 0, như @keyframes ftpulse).
 *   Cấp càng cao nhịp càng nhanh: cấp 5 1,4 s · 4 1,8 s · 3 2,2 s · 2 2,6 s · 1 3,0 s.
 * - Bán kính theo zoom như biểu tượng IoT (--mk: z ≤ 13 → 50 %, z ≥ 17 → 100 %); gốc 18 px (lan tới ~40 px ở z17).
 * - Một vòng rAF chung (~30 khung/giây) cho mọi bộ lớp đã đăng ký; bộ nào wanted() = false thì ẩn và không vẽ.
 *   wanted() nên gồm: mục đang hiện, lớp chấm đang bật, không prefers-reduced-motion. Tab ẩn → dừng.
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  var LV = [5, 4, 3, 2, 1], R = 18, raf = 0, lastT = 0, sets = {};
  function period(lv) { return 1400 + (5 - lv) * 400; }
  function radius(k) { return ['interpolate', ['linear'], ['zoom'], 13, R * k * 0.5, 17, R * k]; }
  function color() { return ['match', ['get', 'lv'], 5, FT.RISK[5].c, 4, FT.RISK[4].c, 3, FT.RISK[3].c, 2, FT.RISK[2].c, FT.RISK[1].c]; }
  function ids(dot) { return LV.map(function (lv) { return dot + '-pulse-' + lv; }); }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function box(ring) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    ring.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
    return b;
  }

  function frame(t) {
    raf = 0;
    var m = FT.map; if (!m || document.hidden) return;
    var any = false, draw = t - lastT >= 33;
    if (draw) lastT = t;
    Object.keys(sets).forEach(function (dot) {
      if (!sets[dot]()) return;
      any = true;
      if (!draw) return;
      LV.forEach(function (lv) {
        var id = dot + '-pulse-' + lv; if (!m.getLayer(id)) return;
        var p = (t % period(lv)) / period(lv);
        m.setPaintProperty(id, 'circle-radius', radius(1 + 1.2 * p));
        m.setPaintProperty(id, 'circle-opacity', 0.55 * (1 - p));
      });
    });
    if (any) raf = requestAnimationFrame(frame);
  }

  FT.hotPulse = {
    ids: ids,
    radius: radius,
    reduced: reduced,
    /* điểm nóng (FT.data.hotspots) kèm lv + depth từ ô rủi ro; cells = [{ c, lv, depth, ring }] */
    withLevels: function (cells) {
      var B = cells.map(function (x) { return { c: x.c, lv: x.lv, depth: x.depth, b: box(x.ring) }; });
      return { type: 'FeatureCollection', features: FT.data.hotspots.map(function (h) {
        var pt = h.geometry.coordinates, props = {};
        Object.keys(h.properties).forEach(function (k) { props[k] = h.properties[k]; });
        var hit = B.filter(function (x) { return x.c === props.c && pt[0] >= x.b[0] && pt[0] < x.b[2] && pt[1] >= x.b[1] && pt[1] < x.b[3]; })[0];
        props.lv = hit ? hit.lv : 1; props.depth = hit ? hit.depth : 0; props.ten = props.name;
        return { type: 'Feature', properties: props, geometry: h.geometry };
      }) };
    },
    /* ô rủi ro của cả 2 trung tâm cho kết quả key tại mốc step (Hiện trạng: 'now', Dự báo: 'fc') */
    cellsFrom: function (key, step) {
      var out = [];
      ['CM', 'BL'].forEach(function (c) {
        var r = FT.Flood3D.result(key, c); if (!r) return;
        FT.model.riskOf(c, r.run[Math.max(0, Math.min(r.run.length - 1, step | 0))].d).cells.forEach(function (x) { out.push({ c: c, lv: x.lv, depth: x.depth, ring: x.poly[0] }); });
      });
      return out;
    },
    /* thêm 5 lớp sóng ngay dưới lớp chấm dotId (cùng nguồn srcId) + tô chấm theo cấp */
    addLayers: function (m, srcId, dotId) {
      LV.slice().reverse().forEach(function (lv) {  /* cấp thấp vẽ trước, cấp cao đè lên */
        var id = dotId + '-pulse-' + lv; if (m.getLayer(id)) return;
        m.addLayer({ id: id, type: 'circle', source: srcId, filter: ['==', ['get', 'lv'], lv], layout: { visibility: 'none' },
          paint: { 'circle-color': FT.RISK[lv].c, 'circle-radius': radius(1), 'circle-opacity': 0, 'circle-pitch-alignment': 'map' } }, dotId);
      });
      m.setPaintProperty(dotId, 'circle-color', color());
      m.setPaintProperty(dotId, 'circle-stroke-color', '#FFFFFF');
      m.setPaintProperty(dotId, 'circle-stroke-width', 2);
      m.setPaintProperty(dotId, 'circle-radius', ['interpolate', ['linear'], ['zoom'], 13, 4, 17, 7]);
    },
    /* đăng ký bộ lớp sóng của chấm dotId; wanted(): có nên chạy không */
    register: function (dotId, wanted) { sets[dotId] = function () { return !reduced() && wanted(); }; },
    /* gọi khi trạng thái đổi (vào/rời mục, bật/tắt lớp, đổi chế độ, tab hiện lại) */
    sync: function () {
      var any = false;
      Object.keys(sets).forEach(function (dot) { var on = sets[dot](); if (on) any = true; ids(dot).forEach(function (id) { FT.setLayerOn(id, on); }); });
      if (any && !raf) raf = requestAnimationFrame(frame);
      if (!any && raf) { cancelAnimationFrame(raf); raf = 0; }
    },
    stop: function () { if (raf) { cancelAnimationFrame(raf); raf = 0; } },
    running: function () { return !!raf; }
  };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) FT.hotPulse.sync(); });
})();
