/* Mục Dashboard · thiết kế design/2026-11-12/Dashboard.dc.html · không dùng FT.map (D8)
 * - Mức tình hình = cấp cao nhất của các trạm trung tâm lúc FT.NOW (biểu tượng + tên + màu).
 * - Trạm IoT: cùng công thức KPI với mục IoT. Biểu đồ 24 giờ: FT.mock.series24h (trạm thật nếu có).
 * - Sơ đồ ngập: SVG, mỗi ô 20 m sâu ≥ 0,1 m của kết quả 'now' (SC0 +3 giờ) = 1 rect; nút ± / Về khung đổi viewBox.
 * - Phường: FT.mock.wards (minh họa*, tổng khớp mô hình). Rủi ro: FT.model.riskOf(now) → FT.mock.riskByObject → FT.svgDonut.
 * mount chờ FT.scn.ensure() (kết quả 'now' dùng chung với Hiện trạng).
 */
(function () {
  'use strict';
  FT.views = FT.views || {};
  var root, zoom = 1, center = null;
  var NAME = { CM: 'Cà Mau', BL: 'Bạc Liêu' }, W = 760, H = 400;
  var DC = ['#BFDDF0', '#7FB8DD', '#1C6EA4', '#0B3954'];
  function $(s) { return root.querySelector(s); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function list(c) { return FT.data.stations.filter(function (s) { return s.c === c; }); }

  function render() {
    var c = FT.settings.center, r = FT.Flood3D.result('now', c); if (!r) return;
    var s = r.stats[12], L = list(c);
    $('#dashboard-h1').textContent = 'Tình hình hiện tại · ' + NAME[c];
    $('#db-upd').textContent = FT.clock(FT.NOW);
    FT.setSeg($('#db-centers'), c);
    /* mức tình hình */
    var live = L.filter(function (x) { return x.lv >= 0; }), maxLv = live.reduce(function (m, x) { return Math.max(m, x.lv); }, 0);
    var b = L.filter(function (x) { return x.role === 'boundary'; })[0], bd = FT.CENTERS[c].bd;
    var bdTxt = !b ? '' : b.now >= bd[2] ? 'vượt BĐ3' : b.now >= bd[1] ? 'vượt BĐ2' : b.now >= bd[0] ? 'vượt BĐ1' : 'dưới BĐ1';
    var W4 = FT.mock.wards(c, FT.scn.totals('now', c, 12)), top = W4.slice().sort(function (a, z) { return z.tot - a.tot; })[0];
    $('#db-status').className = 'db-status lv' + maxLv;
    $('#db-status-chip').innerHTML = FT.chip(maxLv, null, true);
    $('#db-status-txt').textContent = (b ? 'Mực nước sông tại ' + b.id + ' ' + FT.fmt(b.now, 2) + ' m, ' + bdTxt + '. ' : '') +
      FT.fmt(s.a10, 1) + ' ha đang ngập, sâu nhất ' + FT.fmt(s.dmax, 2) + ' m; ' + top.name + ' ngập nhiều nhất.';
    /* trạm IoT */
    var warn = L.filter(function (x) { return x.lv >= 2; }).length, off = L.length - live.length;
    $('#db-k-ok').textContent = live.length + '/' + L.length;
    $('#db-k-warn').textContent = warn;
    $('#db-k-warn-s').textContent = warn ? 'vượt ngưỡng báo động' : 'không vượt ngưỡng';
    $('#db-k-off').textContent = off;
    $('#db-k-off-s').textContent = off ? L.filter(function (x) { return x.lv < 0; }).map(function (x) { return x.id; }).join(', ') : 'không có';
    $('#db-k-new-s').textContent = 'nhận lúc ' + hm(new Date(FT.NOW.getTime() - 2 * 60e3));
    chart(c, b);
    schematic(c, r);
    wards(c, s, W4);
    risk(c, r);
  }

  /* ---------------- biểu đồ 24 giờ ---------------- */
  function chart(c, b) {
    var S = FT.mock.series24h(c), bd = FT.CENTERS[c].bd, box = $('#db-chart'), tipEl = $('#db-chart-tip');
    var X0 = 44, X1 = 748, x = function (t) { return X0 + (t + 24) / 24 * (X1 - X0); };
    var vmax = Math.max(1.2, Math.ceil(Math.max.apply(null, S.level.map(function (p) { return p[1]; })) * 5) / 5);
    /* mực nước có thể âm (triều rút) → trục bắt đầu từ min(0, giá trị nhỏ nhất) để đường không xuống dưới trục */
    var vmin = Math.min(0, Math.floor(Math.min.apply(null, S.level.map(function (p) { return p[1]; })) * 5) / 5);
    var y = function (v) { return 200 - (v - vmin) / (vmax - vmin) * 172; };
    var rmax = Math.max(5, Math.ceil(Math.max.apply(null, S.rain.map(function (p) { return p[1]; }))));
    var ry = function (v) { return 292 - v / rmax * 42; };
    var path = S.level.map(function (p, i) { return (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1); }).join('');
    var g = '', i, gy = vmin < 0 ? [vmin, 0, vmax / 2, vmax] : [0, vmax / 2, vmax];
    gy.forEach(function (v) { g += '<line x1="44" x2="748" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--ft-border-soft)"/><text x="36" y="' + (y(v) + 4) + '" text-anchor="end" class="ax">' + FT.fmt(v, 1) + '</text>'; });
    var TH = [{ c: '#F2C230', d: '6 5', l: 'BĐ1' }, { c: '#F08A24', d: '6 5', l: 'BĐ2' }, { c: '#D32F2F', d: '', l: 'BĐ3' }];
    bd.forEach(function (v, k) { g += '<line class="bd" data-v="' + v + '" x1="44" x2="748" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + TH[k].c + '" stroke-width="1.5"' + (TH[k].d ? ' stroke-dasharray="' + TH[k].d + '"' : '') + '/><text x="748" y="' + (y(v) - 4) + '" text-anchor="end" class="ax b" fill="' + TH[k].c + '">' + TH[k].l + ' ' + FT.fmt(v, 2) + '</text>'; });
    var bars = '', hits = '', bw = (X1 - X0) / 24 * 0.6;
    S.rain.forEach(function (p) { var h = 292 - ry(p[1]); bars += '<rect x="' + (x(p[0]) - bw / 2).toFixed(1) + '" y="' + ry(p[1]).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="2" fill="#7FB8DD"/>'; });
    for (i = 0; i < 25; i++) hits += '<rect class="hit" data-i="' + i + '" x="' + (x(i - 24) - (X1 - X0) / 48).toFixed(1) + '" y="24" width="' + ((X1 - X0) / 24).toFixed(1) + '" height="270" fill="transparent"/>';
    var xl = ''; for (i = -24; i <= 0; i += 3) xl += '<text x="' + x(i) + '" y="314" text-anchor="' + (i ? 'middle' : 'end') + '" class="ax">' + (i ? hm(new Date(FT.NOW.getTime() + i * 3600e3)) : 'Bây giờ') + '</text>';
    var last = S.level[S.level.length - 1];
    var o0 = box.querySelector(':scope > svg'); if (o0) box.removeChild(o0);
    box.insertAdjacentHTML('afterbegin', '<svg role="img" aria-label="Mực nước sông 24 giờ qua so với ngưỡng báo động, kèm lượng mưa theo giờ" viewBox="0 0 760 320" width="100%">' +
      '<text x="0" y="12" class="ttl">① Mực nước sông tại ' + (b ? 'tháp ' + b.id : 'biên kênh') + ' (m)' + '</text>' + g +
      '<path d="' + path + 'L' + x(0) + ' 200L' + x(-24) + ' 200Z" fill="#1C6EA4" opacity=".10"/><path class="lvl" d="' + path + '" fill="none" stroke="#1C6EA4" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<circle cx="' + x(0) + '" cy="' + y(last[1]) + '" r="5" fill="#1C6EA4" stroke="#fff" stroke-width="2"/>' +
      '<line x1="44" x2="748" y1="200" y2="200" stroke="var(--ft-line-2)"/><text x="0" y="230" class="ttl">② Lượng mưa từng giờ (mm/h)</text>' +
      '<line x1="44" x2="748" y1="292" y2="292" stroke="var(--ft-line-2)"/>' + bars +
      '<text x="36" y="254" text-anchor="end" class="ax">' + rmax + '</text><text x="36" y="295" text-anchor="end" class="ax">0</text>' + xl +
      '<line class="hov" x1="0" x2="0" y1="28" y2="292" stroke="#8FA3B3" visibility="hidden"/>' + hits + '</svg>');
    var hov = box.querySelector('.hov');
    FT.$$('.hit', box).forEach(function (h) {
      h.addEventListener('mouseenter', function () {
        var k = +h.getAttribute('data-i'), t = k - 24, lv = S.level[k], rn = S.rain[k];
        hov.setAttribute('x1', x(t)); hov.setAttribute('x2', x(t)); hov.setAttribute('visibility', 'visible');
        tipEl.innerHTML = '<b>' + (t ? hm(new Date(FT.NOW.getTime() + t * 3600e3)) : 'Bây giờ · ' + hm(FT.NOW)) + '</b><span>Mực nước <b>' + FT.fmt(lv[1], 2) + ' m</b></span><span>Mưa <b>' + FT.fmt(rn[1], 1) + ' mm</b></span>';
        tipEl.style.left = (x(t) / 760 * 100) + '%'; tipEl.hidden = false;
      });
      h.addEventListener('mouseleave', function () { tipEl.hidden = true; hov.setAttribute('visibility', 'hidden'); });
    });
  }

  /* ---------------- sơ đồ ngập (SVG) ---------------- */
  function schematic(c, r) {
    var G = FT.model.CEN[c], b = FT.CENTERS[c].bbox, d = r.run[12].d, box = $('#db-map');
    var sx = W / (b[2] - b[0]), sy = H / (b[3] - b[1]), k = Math.min(sx, sy), ox = (W - (b[2] - b[0]) * k) / 2, oy = (H - (b[3] - b[1]) * k) / 2;
    var px = function (lng) { return ox + (lng - b[0]) * k; }, py = function (lat) { return H - oy - (lat - b[1]) * k; };
    var cw = G.dx * k + 0.3, chh = G.dy * k + 0.3, cells = '';
    for (var i = 0; i < d.length; i++) {
      var v = d[i]; if (v < 0.1) continue;
      var x0 = G.bb[0] + (i % G.nx) * G.dx, y1 = G.bb[1] + (Math.floor(i / G.nx) + 1) * G.dy;
      cells += '<rect class="cell" x="' + px(x0).toFixed(1) + '" y="' + py(y1).toFixed(1) + '" width="' + cw.toFixed(2) + '" height="' + chh.toFixed(2) + '" fill="' + DC[v >= 1 ? 3 : v >= 0.5 ? 2 : v >= 0.3 ? 1 : 0] + '"/>';
    }
    var canals = ((window.FT_REAL.centers[c] || {}).kenh || []).map(function (ln) {
      return '<path d="' + ln.c.map(function (p, j) { return (j ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[1]).toFixed(1); }).join('') + '"/>';
    }).join('');
    var dots = list(c).map(function (s) {
      var col = s.lv < 0 ? '#8A94A0' : FT.LV[s.lv].c;
      return '<a class="stn" href="#/iot"><title>' + FT.esc(s.id + ' · ' + s.type + ' · ' + (s.lv < 0 ? 'Mất kết nối' : FT.LV[s.lv].n)) + '</title><circle cx="' + px(s.lnglat[0]).toFixed(1) + '" cy="' + py(s.lnglat[1]).toFixed(1) + '" r="6" fill="' + col + '" stroke="#fff" stroke-width="2"/>' +
        '<text x="' + (px(s.lnglat[0]) + 9).toFixed(1) + '" y="' + (py(s.lnglat[1]) + 4).toFixed(1) + '" class="sid">' + s.id + '</text></a>';
    }).join('');
    var old = box.querySelector(':scope > svg'); if (old) box.removeChild(old);
    box.insertAdjacentHTML('afterbegin', '<svg role="img" aria-label="Sơ đồ ngập hiện trạng ' + FT.esc(FT.CENTERS[c].name) + '" viewBox="0 0 ' + W + ' ' + H + '" width="100%" preserveAspectRatio="xMidYMid meet">' +
      '<rect class="bg" width="' + W + '" height="' + H + '"/><g class="canal">' + canals + '</g><g>' + cells + '</g><g>' + dots + '</g></svg>');
    zoom = 1; setView();
  }
  function setView() {
    var svg = $('#db-map > svg'); if (!svg) return;
    var w = W / zoom, h = H / zoom;
    svg.setAttribute('viewBox', zoom === 1 ? '0 0 ' + W + ' ' + H : ((W - w) / 2).toFixed(1) + ' ' + ((H - h) / 2).toFixed(1) + ' ' + w.toFixed(1) + ' ' + h.toFixed(1));
  }

  /* ---------------- phường ---------------- */
  function wards(c, s, W4) {
    var mx = Math.max.apply(null, W4.map(function (w) { return w.tot; })) || 1;
    $('#db-ward-tot').textContent = FT.fmt(s.a10, 1);
    var LB = ['0,1–0,3', '0,3–0,5', '0,5–1,0', '≥ 1,0'];
    $('#db-wards').innerHTML = W4.map(function (w) {
      return '<div class="wrow" tabindex="0"><span class="n">' + FT.esc(w.name) + '</span><div class="bar" style="width:' + (w.tot / mx * 100).toFixed(1) + '%">' +
        w.byDepth.map(function (v, i) { return v > 0 ? '<div style="flex:' + v + ';background:' + DC[i] + '"></div>' : ''; }).join('') + '</div><b>' + FT.fmt(w.tot, 1) + FT.MH + '</b>' +
        '<div class="pop"><b>' + FT.esc(w.name) + ' · ' + FT.fmt(w.tot, 1) + ' ha</b>' + w.byDepth.map(function (v, i) { return '<span><i class="sq" style="background:' + DC[i] + '"></i>' + LB[i] + ' m: <b>' + FT.fmt(v, 1) + '</b></span>'; }).join('') + '</div></div>';
    }).join('');
  }

  /* ---------------- rủi ro theo đối tượng ---------------- */
  function risk(c, r) {
    var R = FT.model.riskOf(c, r.run[12].d), all = FT.mock.riskByObject(c, R);
    $('#db-risk-lg').innerHTML = [5, 4, 3, 2, 1].map(function (l) { return '<span><i class="sq" style="background:' + FT.RISK[l].c + '"></i>Cấp ' + l + ' · ' + FT.RISK[l].n + '</span>'; }).join('');
    var box = $('#db-donuts'); box.innerHTML = '';
    FT.mock.OBJECTS.forEach(function (o) {
      var d = all[o.k], dec = o.k === 'giao_thong' ? 1 : 0, tot = d.v.reduce(function (a, z) { return a + z; }, 0);
      var el = document.createElement('div'); el.className = 'db-donut';
      el.innerHTML = '<b class="t">' + FT.esc(o.n) + '</b><div class="f"></div>';
      box.appendChild(el);
      FT.svgDonut(el.querySelector('.f'), [5, 4, 3, 2, 1].map(function (l) { return { name: 'Cấp ' + l + ' · ' + FT.RISK[l].n, v: d.v[l - 1], c: FT.RISK[l].c }; }),
        { label: FT.fmt(tot, dec), center: d.unit, unit: d.unit, dec: dec, size: 150, legend: false });
    });
  }

  FT.views.dashboard = {
    map: false,
    mount: function () {
      root = FT.$('[data-view="dashboard"]');
      FT.$$('#db-map [data-z]', root).forEach(function (bt) { bt.innerHTML = FT.icon({ fit: 'fit', in: 'plus', out: 'minus' }[bt.getAttribute('data-z')], 16, 2.4); });
      root.addEventListener('click', function (e) {
        var z = e.target.closest('[data-z]'); if (!z) return;
        var a = z.getAttribute('data-z');
        zoom = a === 'fit' ? 1 : a === 'in' ? Math.min(6, zoom * 1.5) : Math.max(1, zoom / 1.5); setView();
      });
      FT.bindSeg($('#db-centers'), function (v) { if (v !== FT.settings.center) FT.saveSettings({ center: v }); });
      document.addEventListener('ft:settings', function () { if (FT.isView('dashboard') && center !== FT.settings.center) { center = FT.settings.center; render(); } });
      return FT.scn.ensure();
    },
    enter: function () { center = FT.settings.center; render(); },
    leave: function () {}
  };
})();
