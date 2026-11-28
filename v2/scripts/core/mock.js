/* FloodTwin 3D v2 · SỐ LIỆU GIẢ cho phần repo chưa có dữ liệu (D4): phường, trường, trạm y tế, điểm sơ tán,
 * đường không đi được, rủi ro theo đối tượng… Mọi giá trị ở đây là MINH HỌA — nơi hiển thị luôn gắn FT.MH (*).
 * Hạt giống cố định (FT.rng) → mở lại trang ra cùng số. Tên phường = 7 phường thí điểm (BM-10 NV5, Hình 1): Cà Mau 4, Bạc Liêu 3.
 * Bảng theo phường: chia TỶ LỆ ngẫu nhiên rồi nhân với số của mô hình, dòng cuối nhận phần làm tròn
 * → tổng các phường luôn bằng số trên thẻ KPI cùng trang (quyết định của Claude, D4).
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  var WARDS = {
    CM: ['An Xuyên', 'Tân Thành', 'Lý Văn Lâm', 'Hòa Thành'],
    BL: ['Bạc Liêu', 'Vĩnh Trạch', 'Hiệp Thành']
  };
  function names(center) { return WARDS[center] || WARDS.CM; }
  function pick(rng, center) { var w = names(center); return w[Math.floor(rng() * w.length)]; }
  function seedOf(center, extra) { return (center === 'CM' ? 11 : 12) + (extra || 0) * 101; }
  function weights(rng, n, lo) { var w = [], s = 0; for (var i = 0; i < n; i++) { var v = (lo || 0.35) + rng(); w.push(v); s += v; } return w.map(function (v) { return v / s; }); }
  /* chia số nguyên total theo tỷ lệ w (phần dư lớn nhất), dòng nào cũng ≥ 0, tổng đúng bằng total */
  function split(total, w) {
    total = Math.round(total);
    var raw = w.map(function (x) { return x * total; }), out = raw.map(Math.floor), rest = total - out.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (v, i) { return [v - Math.floor(v), i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, rest).forEach(function (p) { out[p[1]]++; });
    return out;
  }
  function d10(v) { return Math.round(v * 10) / 10; }

  var mock = (FT.mock = {
    WARDS: WARDS, wardNames: names,
    /* total: {a10 (ha), h (nhà), pop (người), byDepth: [ha 0,1–0,3 · 0,3–0,5 · 0,5–1,0 · ≥ 1,0]} */
    wards: function (center, total) {
      var W = names(center), rng = FT.rng(seedOf(center)), base = weights(rng, W.length, 0.4);
      var jit = function () { return base.map(function (b) { return b * (0.75 + 0.5 * rng()); }); };
      var norm = function (w) { var s = w.reduce(function (a, b) { return a + b; }, 0); return w.map(function (v) { return v / s; }); };
      var byDepth = total.byDepth || [total.a10, 0, 0, 0];
      /* làm việc theo đơn vị 0,1 ha (số nguyên) để tổng khớp tuyệt đối; cột lớn nhất nhận chênh lệch làm tròn */
      var cols = byDepth.map(function (v) { return Math.round(v * 10); });
      var diff = Math.round(total.a10 * 10) - cols.reduce(function (a, b) { return a + b; }, 0);
      if (diff) { var im = cols.indexOf(Math.max.apply(null, cols)); cols[im] += diff; }
      var cells = cols.map(function (c) { return split(c, norm(jit())); });  /* cells[col][row] */
      var hs = split(total.h || 0, norm(jit())), ps = split(total.pop || 0, norm(jit()));
      return W.map(function (name, r) {
        var bd = cells.map(function (col) { return col[r] / 10; });
        return { name: name, byDepth: bd, tot: d10(bd.reduce(function (a, b) { return a + b; }, 0)), h: hs[r], pop: ps[r] };
      });
    },
    /* đối tượng bị ảnh hưởng tại mốc step của kết quả key ('now' | 'fc'); quy mô theo diện tích ngập của mô hình */
    objects: function (center, key, step) {
      var rng = FT.rng(seedOf(center, key === 'fc' ? 3 : 2));
      var r = FT.Flood3D && FT.Flood3D.result(key, center), s = r ? r.stats[Math.max(0, Math.min(12, step | 0))] : null;
      var a = s ? s.a10 : 0, k = Math.min(1, a / 160);
      var schoolN = Math.round((2 + 4 * rng()) * k), healthN = Math.round((1 + 2 * rng()) * k);
      var evac = Math.min(6, Math.round((1 + 3 * rng()) * k));
      return {
        schools: { n: schoolN, name: schoolN ? 'Trường TH ' + pick(rng, center) : '–', depth: schoolN ? d10((0.2 + 0.5 * rng()) * Math.max(0.3, k)) : 0 },
        health: { n: healthN, name: healthN ? 'Trạm y tế phường ' + pick(rng, center) : '–' },
        roadsKm: d10((3 + 9 * rng()) * k),
        evac: { flooded: evac, total: 6 }
      };
    },
    /* rủi ro theo đối tượng từ kết quả M.riskOf (R: {hist[5], pop[5], cells}); dân cư/nhà từ mô hình, còn lại giả */
    riskByObject: function (center, R) {
      var rng = FT.rng(seedOf(center, 5)), houses = [0, 0, 0, 0, 0];
      (R.cells || []).forEach(function (c) { houses[c.lv - 1] += c.houses; });
      var fake = function (scale, dec) { return R.hist.map(function (n) { var v = n * scale * (0.6 + 0.8 * rng()); return dec ? d10(v) : Math.round(v); }); };
      return {
        dan_cu: { v: R.pop.map(Math.round), unit: 'người' },
        nha_o: { v: houses, unit: 'nhà' },
        cong_trinh: { v: fake(0.35), unit: 'công trình' },
        giao_thong: { v: fake(0.12, true), unit: 'km' },
        ha_tang: { v: fake(0.2), unit: 'hạng mục' }
      };
    },
    OBJECTS: [
      { k: 'dan_cu', n: 'Dân cư' }, { k: 'nha_o', n: 'Nhà ở' }, { k: 'cong_trinh', n: 'Công trình công cộng' },
      { k: 'giao_thong', n: 'Giao thông' }, { k: 'ha_tang', n: 'Hạ tầng kỹ thuật' }
    ],
    highRiskList: function (center, objKey) {
      var i0 = mock.OBJECTS.map(function (o) { return o.k; }).indexOf(objKey);
      var rng = FT.rng(seedOf(center, 7 + Math.max(0, i0))), out = [];
      var what = { dan_cu: 'hộ dân', nha_o: 'nhà thấp tầng', cong_trinh: 'trường, trạm y tế', giao_thong: 'tuyến đường', ha_tang: 'cống, trạm bơm' }[objKey] || 'đối tượng';
      for (var i = 0; i < 5; i++) {
        var lvl = i < 2 ? 5 : 4;
        out.push({ lvl: lvl, name: 'P. ' + pick(rng, center) + ' · Khóm ' + (1 + Math.floor(rng() * 9)), txt: Math.round(10 + 90 * rng()) + ' ' + what + ', ngập ' + FT.fmt(0.3 + 0.9 * rng(), 1) + ' m' });
      }
      return out;
    },
    /* hồ sơ một phường (Rủi ro · "Phân tích phường đang chọn"): dân trong vùng ngập = hàng phường của wards(); phần còn lại giả theo tỉ lệ */
    wardProfile: function (center, total, i) {
      var w = mock.wards(center, total)[i], rng = FT.rng(seedOf(center, 13 + i)), o = mock.objects(center, 'fc', 12);
      var p = w.pop, maxLv = w.byDepth[3] > 0 ? 5 : w.byDepth[2] > 0 ? 4 : w.byDepth[1] > 0 ? 3 : w.tot > 0 ? 2 : 1;
      return {
        name: w.name, maxLv: maxLv, pop: p,
        elderly: Math.round(p * (0.11 + 0.04 * rng())), children: Math.round(p * (0.18 + 0.05 * rng())),
        disabled: Math.round(p * (0.015 + 0.01 * rng())), poor: Math.round(w.h * (0.03 + 0.03 * rng())),
        schools: Math.min(o.schools.n, Math.round(o.schools.n * (0.2 + 0.5 * rng()))), health: Math.min(o.health.n, Math.round(rng())),
        roadsKm: d10(o.roadsKm * (0.15 + 0.35 * rng())), damage: d10(w.h * (0.0012 + 0.001 * rng()))
      };
    },
    /* chuỗi 24 giờ (mực nước sông, mưa giờ) — lấy từ trạm thật nếu có, thiếu thì giả có hạt giống */
    series24h: function (center) {
      var st = (FT.data && FT.data.stations) || [];
      var lv = st.filter(function (s) { return s.c === center && s.role === 'boundary'; })[0];
      var rn = st.filter(function (s) { return s.c === center && s.role === 'rain' && s.lv >= 0; })[0];
      var rng = FT.rng(seedOf(center, 9)), level = [], rain = [];
      for (var t = -24; t <= 0; t += 1) {
        level.push([t, lv ? valAt(lv, t) : 0.5 + 0.4 * Math.sin(2 * Math.PI * (t + 2) / 12.4)]);
        rain.push([t, rn ? Math.max(0, valAt(rn, t)) : Math.max(0, d10(6 * rng() - 3))]);
      }
      return { level: level, rain: rain, real: { level: !!lv, rain: !!rn } };
    }
  });
  function valAt(s, t) {
    var d = s.data; for (var i = 1; i < d.length; i++) if (d[i][0] >= t) { var a = d[i - 1], b = d[i], k = (t - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * k; }
    return d[d.length - 1][1];
  }
})();
