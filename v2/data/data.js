/* FloodTwin 3D · dữ liệu cho giao diện, dựng từ dữ liệu THẬT của 5_CM_FLOODTWIN (assets/js/data_real.js)
 * và mô hình minh họa (assets/js/model.js). Cách đặt trạm IoT và cách tính giá trị cảm biến giữ đúng như
 * prototype Cesium (LINH_new/src/app.html: placeIot, readIot, qc).
 *   Thật : kênh (OSM + 1:50.000), đường, 12 tuyến thoát nước 2026, điểm nóng ngập lặp lại, lần quan trắc ngập,
 *          công trình QĐ 166, trạm báo động 2A, chuỗi triều – mưa Open-Meteo, nhà Open Buildings 2.5D.
 *   Minh họa* : vị trí 15 điểm IoT, giá trị cảm biến (= chuỗi thật + nhiễu), bề mặt ngập, rủi ro, chi phí PA.
 */
(function () {
  'use strict';
  var R = window.FT_REAL, M = FT.model;
  var D = (FT.data = {});
  var CNAME = { CM: 'Cà Mau', BL: 'Bạc Liêu' };

  /* bbox 2 trung tâm lấy theo dữ liệu thật */
  Object.keys(R.centers).forEach(function (k) { if (FT.CENTERS[k]) FT.CENTERS[k].bbox = R.centers[k].bb; });

  var line = function (r, props) { return { type: 'Feature', properties: props || {}, geometry: { type: 'LineString', coordinates: r.c } }; };
  var point = function (x, y, props) { return { type: 'Feature', properties: props || {}, geometry: { type: 'Point', coordinates: [x, y] } }; };
  function fc(f) { return { type: 'FeatureCollection', features: f }; }
  function each(fn) { var out = []; Object.keys(R.centers).forEach(function (k) { out = out.concat(fn(R.centers[k], k)); }); return out; }

  /* ---------- lớp thật ---------- */
  D.canals = fc(each(function (c, k) {
    return c.kenh.map(function (r) { return line(r, { c: k, ten: r.name || '', nguon: 'OSM' }); })
      .concat(c.kenh50.map(function (r) { return line(r, { c: k, ten: r.ten_kenh || '', nguon: 'Bản đồ 1:50.000' }); }));
  }));
  D.roads = fc(each(function (c, k) { return c.duong.map(function (r) { return line(r, { c: k, ten: r.name || '', cap: r.highway || '' }); }); }));
  D.drain2026 = each(function (c, k) { return c.tn2026.map(function (r) { return line(r, { c: k, ten: r.ten_duong || '' }); }); });
  D.hotspots = each(function (c, k) {
    return c.nong.map(function (p) { return point(p.x, p.y, { c: k, name: p.ma_diem_nong + ' · ' + (p.ten_tuyen || ''), su_kien: p.so_su_kien, sau: p.sau_lon_nhat_ghi_nhan_cm, lap: p.muc_lap_lai }); });
  });
  D.floodObs = each(function (c, k) { return c.qt.map(function (p) { return point(p.x, p.y, { c: k, name: p.ma_qt + ' · ' + (p.dia_diem || ''), ngay: p.ngay, sau: p.mo_ta_do_sau }); }); });
  D.works = each(function (c, k) { return c.ct.map(function (p) { return { c: k, name: p.ten + ' · ' + p.loai, ma: p.ma_ct, lnglat: [p.x, p.y] }; }); });
  D.alarm2A = R.a2.map(function (p) {
    var near = null;
    Object.keys(R.centers).forEach(function (k) { var b = R.centers[k].bb; if (p.x > b[0] - 0.03 && p.x < b[2] + 0.03 && p.y > b[1] - 0.03 && p.y < b[3] + 0.03) near = k; });
    return { c: near, name: '2A · ' + p.ten_tram, lnglat: [p.x, p.y], bd: [p.bd1_m, p.bd2_m, p.bd3_m],
      tip: p.ma_tram_bd + ' · Trạm báo động 2A ' + p.ten_tram + ' (sông ' + p.song + ') · BĐ1/2/3: ' + [p.bd1_m, p.bd2_m, p.bd3_m].map(function (v) { return FT.fmt(v, 2); }).join(' / ') + ' m' };
  });
  /* ngưỡng báo động dùng cho tháp biên: CM theo trạm 2A Cà Mau (thật); BL chưa có trạm 2A trong khung, giữ giả định của prototype cũ */
  var a2CM = D.alarm2A.filter(function (a) { return /Cà Mau$/.test(a.name); })[0];
  FT.CENTERS.CM.bd = a2CM ? a2CM.bd : [0.65, 0.75, 0.85];
  FT.CENTERS.BL.bd = [0.60, 0.70, 0.80];
  FT.CENTERS.BL.bdAssumed = true;

  /* ---------- chuỗi thật Open-Meteo ---------- */
  var om = R.om, T0 = new Date(om.t0 + ':00+07:00').getTime(), STEP = om.step * 3600e3, NOM = om.sl[0].length;
  function ser(arr, tms) { var f = Math.max(0, Math.min(NOM - 1.001, (tms - T0) / STEP)), i = Math.floor(f); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); }
  D.NOW = T0 + 3.1 * 86400e3; /* như prototype cũ: thời điểm có triều cao trong chuỗi thật */
  var dt = new Date(D.NOW + 7 * 3600e3);
  D.nowLabel = String(dt.getUTCHours()).padStart(2, '0') + ':' + String(dt.getUTCMinutes()).padStart(2, '0') + ' ' +
    String(dt.getUTCDate()).padStart(2, '0') + '/' + String(dt.getUTCMonth() + 1).padStart(2, '0') + '/' + dt.getUTCFullYear();
  D.omSource = om.src;

  /* ---------- 15 điểm IoT (vị trí minh họa*, chốt 13/11/2026, sửa lần 2) ----------
   * 4 tháp mực nước: 2 tháp báo ngập đặt tại điểm nóng ngập thật lặp lại nhiều nhất trong khung nhà 2.5D
   * (mép đường, cách nhà >= 3 m); 2 tháp biên trên BỜ sông chính (4 m ngoài mép nước OpenFreeMap), phía triều vào.
   * 8 trạm mưa: trong khung lõi (maxBounds), chỗ trống xa nhà, cách mặt nước > 140 m; chia theo phường có trong khung.
   * 3 camera ghép vào tháp (thuộc tính on), marker lệch ~8 m để bấm được riêng.
   * Nguồn và cách tính: 2_THAMDINH_NOIDUNG IoT_*_loi_nha.png, iot_points_nhap.geojson. */
  var TIDE = { CM: 0, BL: 2 }, PR = { CM: 0, BL: 1 };
  var IOT = [
    { c: 'CM', id: 'T1', kind: 'tower', role: 'boundary', type: 'Tháp mực nước biên sông Gành Hào', lnglat: [105.152436, 9.169193] },
    { c: 'CM', id: 'T2', kind: 'tower', role: 'depth', type: 'Tháp báo ngập DN-02 Phan Ngọc Hiển', lnglat: [105.149832, 9.180572] },
    { c: 'CM', id: 'M1', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Tân Thành (đông)', lnglat: [105.157389, 9.181927] },
    { c: 'CM', id: 'M2', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Tân Thành (tây)', lnglat: [105.152108, 9.177859] },
    { c: 'CM', id: 'M3', kind: 'rain', role: 'rain', type: 'Trạm đo mưa An Xuyên', lnglat: [105.146051, 9.187010] },
    { c: 'CM', id: 'M4', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Lý Văn Lâm', lnglat: [105.142774, 9.177100] },
    { c: 'CM', id: 'M5', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Hòa Thành', lnglat: [105.158161, 9.170495] },
    { c: 'CM', id: 'C1', kind: 'cam', role: 'boundary', type: 'Camera ghép tháp T1 · sông Gành Hào', lnglat: [105.152492, 9.169156], on: 'T1' },
    { c: 'CM', id: 'C2', kind: 'cam', role: 'depth', type: 'Camera ghép tháp T2 · Phan Ngọc Hiển', lnglat: [105.149851, 9.180502], on: 'T2' },
    { c: 'BL', id: 'T3', kind: 'tower', role: 'boundary', type: 'Tháp mực nước biên sông Bạc Liêu', lnglat: [105.733514, 9.291167] },
    { c: 'BL', id: 'T4', kind: 'tower', role: 'depth', type: 'Tháp báo ngập DN-03 Võ Thị Sáu', lnglat: [105.716461, 9.289322] },
    { c: 'BL', id: 'M6', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Bạc Liêu (tây nam)', lnglat: [105.715793, 9.280115] },
    { c: 'BL', id: 'M7', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Bạc Liêu (nam)', lnglat: [105.726076, 9.277743] },
    { c: 'BL', id: 'M8', kind: 'rain', role: 'rain', type: 'Trạm đo mưa Vĩnh Trạch', lnglat: [105.730699, 9.281558] },
    { c: 'BL', id: 'C3', kind: 'cam', role: 'depth', type: 'Camera ghép tháp T4 · Võ Thị Sáu', lnglat: [105.716424, 9.289385], on: 'T4' },
  ].map(function (s) { s.tide = TIDE[s.c]; s.pr = PR[s.c]; return s; });
  IOT.forEach(function (s, i) { s.seed = i * 0.37; });
  IOT.filter(function (s) { return s.id === 'M4'; })[0].fault = 'stuck';
  IOT.filter(function (s) { return s.id === 'C3'; })[0].fault = 'offline';

  /* giá trị cảm biến = chuỗi thật Open-Meteo + nhiễu (giống readIot của prototype cũ) */
  function read(s, t) {
    var tide = ser(om.sl[s.tide], t), pr = ser(om.pr[s.pr], t), n = Math.sin(t / 7.1e5 + s.seed * 9) * 0.015;
    if (s.kind === 'tower') return s.role === 'boundary' ? tide * 0.62 + 0.08 + n : Math.max(0, tide * 0.62 - 0.55) + Math.max(0, pr - 2) * 0.01 + n * 0.5;
    if (s.kind === 'rain') return Math.max(0, pr * (1 + Math.sin(s.seed * 5) * 0.25) + n * 10);
    if (s.role === 'boundary') return tide * 0.62 + 0.08 + n + Math.sin(s.seed * 7) * 0.03; /* camera ghép tháp biên: mực nước ước từ ảnh, m */
    return Math.max(0, tide * 0.62 - 0.5 + Math.sin(s.seed * 7) * 0.08); /* camera: m */
  }
  D.readIot = read;
  IOT.forEach(function (s) {
    var bd = FT.CENTERS[s.c].bd;
    s.data = []; for (var h = -48; h <= 0.001; h += 0.5) s.data.push([h, read(s, D.NOW + h * 3600e3)]);
    s.now = s.data[s.data.length - 1][1];
    if (s.role === 'boundary') {
      s.unit = 'm'; s.lv = s.now >= bd[2] ? 3 : s.now >= bd[1] ? 2 : s.now >= bd[0] ? 1 : 0;
      s.val = (s.kind === 'cam' ? '~' : '') + FT.fmt(s.now, 2) + ' m';
      s.note = (s.kind === 'cam' ? 'ước từ ảnh · ' : '') + (s.now >= bd[2] ? 'vượt BĐ3 (' + FT.fmt(bd[2], 2) + ' m)' : s.now >= bd[1] ? 'vượt BĐ2 (' + FT.fmt(bd[1], 2) + ' m)' : s.now >= bd[0] ? 'vượt BĐ1 (' + FT.fmt(bd[0], 2) + ' m)' : 'dưới BĐ1');
      s.chartTitle = 'Mực nước 48 giờ qua (m)';
    } else if (s.role === 'depth') {
      s.unit = 'm'; s.lv = s.now >= 0.3 ? 3 : s.now >= 0.1 ? 2 : s.now >= 0.03 ? 1 : 0;
      s.val = s.kind === 'cam' ? 'ngập ~' + Math.round(s.now * 100) + ' cm' : 'ngập ' + FT.fmt(s.now, 2) + ' m';
      s.note = s.kind === 'cam' ? 'độ sâu ước từ ảnh camera' : 'độ sâu ngập tại điểm';
      s.chartTitle = 'Độ sâu ngập 48 giờ qua (m)';
    } else {
      s.unit = 'mm'; s.lv = s.now >= 50 ? 3 : s.now >= 25 ? 2 : s.now >= 10 ? 1 : 0;
      s.val = FT.fmt(s.now, 1) + ' mm/3h';
      s.note = 'mưa 3 giờ';
      s.chartTitle = 'Mưa 48 giờ qua (mm/3h)';
    }
    if (s.fault === 'stuck') {
      var k0 = s.data.length - 13, last = s.data[k0][1];
      s.data = s.data.map(function (p, k) { return k >= k0 ? [p[0], last] : p; });
      s.lv = -1; s.val = '–'; s.type += ' · đứng số'; s.note = 'đứng số 6 kỳ liên tiếp, QA/QC đã gắn cờ';
    }
    if (s.fault === 'offline') {
      s.data = s.data.filter(function (p) { return p[0] <= -1; });
      s.lv = -1; s.val = '–'; s.type += ' · mất kết nối'; s.note = 'mất kết nối 47 phút, QA/QC đã gắn cờ';
    }
  });
  D.stations = IOT;
  /* thời điểm gần nhất tháp biên vượt BĐ3 (để viết nhận định) */
  D.crossBD3 = function (s) {
    var bd = FT.CENTERS[s.c].bd[2], d = s.data;
    if (d[d.length - 1][1] < bd) return null;
    for (var i = d.length - 1; i > 0; i--) if (d[i - 1][1] < bd) return D.NOW + d[i][0] * 3600e3;
    return null;
  };
  D.clock = function (ms) { var x = new Date(ms + 7 * 3600e3); return String(x.getUTCHours()).padStart(2, '0') + ':' + String(x.getUTCMinutes()).padStart(2, '0'); };

  /* ---------- kịch bản lũ mặc định (mô hình minh họa*) ---------- */
  D.flood = {};
  ['CM', 'BL'].forEach(function (k) {
    var B = M.base(k), s = B.stats[12];
    D.flood[k] = { a01: s.a10, a03: s.a30, h03: s.h30, inzone: s.h, dmax: s.dmax, curve: B.stats.map(function (x) { return x.a10; }), ms: B.ms };
  });

  /* ---------- lưới rủi ro 100 m (mô hình minh họa*, phơi nhiễm và dễ tổn thương từ nhà 2.5D thật) ---------- */
  D.PA = M.PA;
  var gridCache = {};
  D.grid = function (k) {
    if (gridCache[k]) return gridCache[k];
    var B = M.base(k), byJ = {};
    var cells = B.R0.cells.map(function (c) {
      var o = { id: c.id, j: c.j, lv: c.lv, hz: c.hz, ex: Math.max(1, Math.ceil(c.E * 5)), vu: Math.max(1, Math.ceil(c.V * 5)),
        pop: c.pop, houses: c.houses, depth: c.depth, low: c.low, poly: c.poly };
      byJ[c.j] = o; return o;
    });
    B.pa.forEach(function (pa) {
      var m = {}; pa.R.cells.forEach(function (c) { m[c.j] = c.lv; });
      cells.forEach(function (o) { o['a_' + pa.p.id] = m[o.j] || 0; });
    });
    gridCache[k] = cells;
    return cells;
  };
  /* bảng xếp hạng: số dân ra khỏi cấp ≥ 3 / tỷ đồng */
  D.paRows = function (k) {
    return M.base(k).pa.map(function (r) { return { p: r.p, n: r.red, ratio: r.red / r.p.cost }; }).sort(function (a, b) { return b.ratio - a.ratio; });
  };
})();
