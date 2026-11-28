/* Mục IoT Quan Trắc (iot) · bản đồ dùng chung FT.map (2D mặc định) · thiết kế design/2026-11-12/IoT.dc.html
 * Số liệu trạm: FT.data.stations (vị trí, giá trị = minh họa*, chuỗi 48 giờ bước 0,5 giờ).
 * Marker HTML (trạm, 2A, công trình, nhãn trung tâm): giữ đối tượng, leave → remove(), enter → addTo(FT.map).
 * Không có lớp riêng (tuyến thoát nước 2026 đã bỏ 13/11/2026). Kênh, sông là lớp chung — tắt ở đây thì leave bật lại.
 */
(function () {
  'use strict';
  FT.views = FT.views || {};
  var D, root, map, markers = {}, extra = [], tip = null;
  var st = { sel: null, show: { tower: true, rain: true, cam: true, a2: true, canal: true, works: true }, open: { tower: true, rain: false, cam: true, a2: false }, live: false, center: null };
  var ICO = { tower: 'tower', rain: 'rain', cam: 'cam' };
  var KINDS = [
    { k: 'tower', name: 'Tháp báo lũ' }, { k: 'rain', name: 'Trạm đo mưa' },
    { k: 'cam', name: 'Camera điểm ngập' }, { k: 'a2', name: 'Trạm báo động 2A' }
  ];
  function $(s) { return root.querySelector(s); }
  function C() { return FT.settings.center; }
  function byId(id) { return D.stations.filter(function (s) { return s.id === id; })[0]; }
  function a2List(c) { return D.alarm2A.filter(function (a) { return a.c === c; }).map(function (a, i) { return { id: '2A' + (i ? i + 1 : ''), kind: 'a2', a: a, lnglat: a.lnglat }; }); }
  function hm(d) { function p(n) { return (n < 10 ? '0' : '') + n; } return p(d.getHours()) + ':' + p(d.getMinutes()); }
  function ago(h) { return new Date(FT.NOW.getTime() - h * 3600e3); }
  /* giá trị chuỗi tại t (giờ, −48..0), nội suy tuyến tính */
  function at(s, t) {
    var d = s.data; if (!d || !d.length) return null;
    if (t <= d[0][0]) return d[0][1];
    for (var i = 1; i < d.length; i++) if (d[i][0] >= t) { var a = d[i - 1], b = d[i], k = (t - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * k; }
    return d[d.length - 1][1];
  }
  function lvOf(s, v) {
    if (s.role === 'boundary') { var bd = FT.CENTERS[s.c].bd; return v >= bd[2] ? 3 : v >= bd[1] ? 2 : v >= bd[0] ? 1 : 0; }
    return v >= 0.3 ? 3 : v >= 0.15 ? 2 : v >= 0.05 ? 1 : 0;
  }
  function chip(lv) { return lv < 0 ? FT.chip('x') : FT.chip(lv); }

  /* ---------------- marker ---------------- */
  function stationEl(s) {
    var el = document.createElement('div'), bad = s.lv < 0, L = bad ? null : FT.LV[s.lv];
    el.className = 'st'; el.setAttribute('data-id', s.id);
    el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', 'Chọn trạm ' + s.id + ', ' + s.type + ', ' + s.val);
    el.innerHTML = (s.lv >= 3 ? '<span class="pulse' + (s.lv === 4 ? ' lv4' : '') + '"></span>' : '') +
      '<span class="ico ' + (s.kind === 'rain' ? 'ci' : 'sq') + (bad ? ' bad' : '') + '" style="background:' + (bad ? '' : L.c) + ';color:' + (bad ? '' : L.ink) + '">' + FT.icon(ICO[s.kind], 16, 2.4) + '</span>' +
      '<span class="id">' + s.id + '</span>';
    el.addEventListener('click', function (e) { e.stopPropagation(); select(s.id, false); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(s.id, true); } });
    el.addEventListener('mouseenter', function () {
      var card = FT.$('#iot-mapcard'), r = el.getBoundingClientRect(), w = card.getBoundingClientRect();
      tip.show('<b>' + s.id + ' · ' + FT.esc(s.type) + '</b>' + chip(s.lv) + '<div style="margin-top:6px">' + FT.esc(s.val) + ' <span>· ' + FT.esc(s.note) + '</span></div>', r.left - w.left + 10, r.top - w.top + 10);
    });
    el.addEventListener('mouseleave', function () { tip.hide(); });
    return el;
  }
  function simple(html, lnglat, title, kind, anchor, offset) {
    var el = document.createElement('div'); el.innerHTML = html; el.title = title || '';
    var m = new maplibregl.Marker({ element: el, anchor: anchor || 'center', offset: offset || [0, 0] }).setLngLat(lnglat);
    extra.push({ m: m, el: el, kind: kind });
  }
  function addMarkers() {
    Object.keys(markers).forEach(function (k) { markers[k].addTo(FT.map); });
    extra.forEach(function (x) { x.m.addTo(FT.map); });
  }
  function removeMarkers() {
    Object.keys(markers).forEach(function (k) { markers[k].remove(); });
    extra.forEach(function (x) { x.m.remove(); });
  }

  /* ---------------- vẽ ---------------- */
  function render() {
    var c = C(), list = D.stations.filter(function (s) { return s.c === c; });
    $('#iot-h1').textContent = 'Mạng quan trắc · ' + (c === 'CM' ? 'Cà Mau' : 'Bạc Liêu');
    $('#iot-k-ok').textContent = list.filter(function (s) { return s.lv >= 0; }).length + '/' + list.length;
    $('#iot-k-warn').textContent = list.filter(function (s) { return s.lv >= 2; }).length;
    D.stations.forEach(function (s) {
      var el = markers[s.id].getElement();  /* chính là div.st (MapLibre thêm class maplibregl-marker) */
      el.style.display = s.c === c && st.show[s.kind] ? '' : 'none';
      el.classList.toggle('sel', s.id === st.sel);
    });
    extra.forEach(function (x) {
      if (x.kind === 'a2') x.el.style.display = st.show.a2 ? '' : 'none';
      if (x.kind === 'works') x.el.style.display = st.show.works ? '' : 'none';
    });
    renderGroups(); renderSel(); renderCharts();
  }

  function renderGroups() {
    var c = C(), box = $('#iot-groups'), html = '<span class="lp-h">Mạng quan trắc</span>';
    KINDS.forEach(function (g) {
      var list = g.k === 'a2' ? a2List(c) : D.stations.filter(function (s) { return s.c === c && s.kind === g.k; });
      if (!list.length) return;
      var on = !!st.show[g.k], open = !!st.open[g.k];
      var inner = g.k === 'a2' ? '<span class="a2i"></span>' : FT.icon(ICO[g.k], g.k === 'rain' ? 13 : 14, 2.6);
      html += '<div class="iot-grp' + (on ? '' : ' off') + '" data-kind="' + g.k + '"><div class="row">' +
        '<button type="button" class="tg" data-toggle="g:' + g.k + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Ẩn ' : 'Hiện ') + g.name + ' trên bản đồ" title="' + (on ? 'Ẩn ' : 'Hiện ') + g.name + '"><span class="box">' + inner + '</span></button>' +
        '<button type="button" class="ex" data-expand="' + g.k + '" aria-expanded="' + open + '"><span class="lbl">' + g.name + (g.k !== 'a2' ? FT.MH : '') + '</span><span class="cnt">' + list.length + '</span>' + FT.icon('chevr', 14, 2.4) + '</button></div>' +
        '<div class="items"' + (open ? '' : ' hidden') + '>' + list.map(function (s) {
          if (g.k === 'a2') return '<button type="button" class="it' + (st.sel === s.id ? ' sel' : '') + '" data-pick="' + s.id + '" title="Chọn và phóng tới ' + s.id + '"><span class="d" style="background:#fff;border-color:#0B3954"></span><b>2A</b><span class="v">' + FT.esc(s.a.name) + '</span></button>';
          var bad = s.lv < 0, L = bad ? null : FT.LV[s.lv];
          return '<button type="button" class="it' + (st.sel === s.id ? ' sel' : '') + '" data-pick="' + s.id + '" title="Chọn và phóng tới ' + s.id + '"><span class="d" style="background:' + (bad ? 'var(--lvx-bg)' : L.c) + ';border-color:' + (bad ? '#8A94A0' : L.c) + ';border-style:' + (bad ? 'dashed' : 'solid') + '"></span><b>' + s.id + '</b><span class="v">' + FT.esc(s.val) + '</span></button>';
        }).join('') + '</div></div>';
    });
    box.innerHTML = html;
  }

  function selected() {
    if (!st.sel) return null;
    var s = byId(st.sel);
    if (s && s.c === C()) return s;
    var a = a2List(C()).filter(function (x) { return x.id === st.sel; })[0];
    return a || null;
  }
  function renderSel() {
    var s = selected(), sel = $('#iot-sel');
    sel.hidden = !s; $('#iot-nosel').hidden = !!s;
    if (!s) { $('#iot-tower').hidden = true; return; }
    var cam = $('#iot-cam'), rain = $('#iot-rainnote'), b3 = $('#iot-open3d');
    if (s.kind === 'a2') {
      $('#iot-sel-name').textContent = s.a.name + ' · Trạm báo động 2A';
      $('#iot-sel-place').textContent = s.a.tip;
      $('#iot-sel-chip').innerHTML = '';
      $('#iot-sel-metric').textContent = 'Mực nước'; $('#iot-sel-v').textContent = '–'; $('#iot-sel-note').textContent = 'trạm của tỉnh, chưa nối số liệu';
      cam.hidden = true; rain.hidden = true; b3.hidden = true;
      return;
    }
    var bad = s.lv < 0;
    $('#iot-sel-name').textContent = s.id + ' · ' + s.type.replace(/ · .*$/, '');
    $('#iot-sel-place').textContent = FT.CENTERS[s.c].name + (s.kind === 'cam' ? ' · ước tính từ ảnh' : '');
    $('#iot-sel-chip').innerHTML = chip(s.lv);
    var camRiver = s.kind === 'cam' && s.role === 'boundary';
    var metric = s.kind === 'rain' ? 'Mưa 3 giờ' : camRiver ? 'Mực nước ước tính' : s.kind === 'cam' ? 'Ngập ước tính' : s.role === 'boundary' ? 'Mực nước' : 'Độ sâu ngập';
    var val = bad ? '–' : s.kind === 'rain' ? s.val : camRiver ? '~' + FT.fmt(s.now, 2) + ' m' : s.kind === 'cam' ? '~' + Math.round(s.now * 100) + ' cm' : FT.fmt(s.now, 2) + ' m';
    var note = bad ? s.note : s.kind === 'rain' ? 'cộng dồn 3 giờ' : camRiver ? 'ước từ ảnh thước nước, ±5 cm' : s.kind === 'cam' ? 'ước tính từ ảnh, ±5 cm' : 'lúc ' + hm(FT.NOW);
    $('#iot-sel-metric').innerHTML = FT.esc(metric) + FT.MH;
    $('#iot-sel-v').textContent = val; $('#iot-sel-note').textContent = note;
    b3.hidden = s.kind !== 'tower';
    rain.hidden = s.kind !== 'rain';
    if (s.kind === 'rain') rain.innerHTML = FT.esc(s.id) + ' là trạm đo mưa, không có đường mực nước. Lượng mưa 3 giờ: <b>' + FT.esc(s.val) + '</b>' + FT.MH + '.';
    cam.hidden = s.kind !== 'cam';
    if (s.kind === 'cam') {
      $('#iot-snap').hidden = st.live; $('#iot-live').hidden = !st.live;
      $('#iot-snap-time').textContent = hm(ago(5 / 60)) + ' · 5 phút trước';
      $('#iot-live-time').textContent = hm(FT.NOW) + ':12';
      var strip = '';
      for (var k = 5; k >= 0; k--) {
        var v = Math.max(0, at(s, -k) || 0);
        strip += '<div><span class="ph"><i style="height:' + Math.min(100, Math.round(v / 0.5 * 100)) + '%"></i></span><span class="t">' + hm(ago(k)) + '</span><span class="v">' + Math.round(v * 100) + ' cm</span></div>';
      }
      $('#iot-strip').innerHTML = strip;
    }
    if (s.kind !== 'tower') $('#iot-tower').hidden = true;
  }

  /* ---------------- biểu đồ 48 giờ ---------------- */
  var EST_COLORS = ['#8E5BB5', '#B8862E'];
  function renderCharts() {
    var c = C(), stations = D.stations.filter(function (s) { return s.c === c; }), bd = FT.CENTERS[c].bd;
    var river = stations.filter(function (s) { return s.role === 'boundary'; }).map(function (s) { return { s: s, label: s.id + (s.kind === 'cam' ? ' · camera biên kênh' : ' · biên kênh'), color: s.kind === 'cam' ? '#8E5BB5' : '#1C6EA4', est: s.kind === 'cam' }; });
    var ei = 0, depth = stations.filter(function (s) { return s.role === 'depth'; }).map(function (s) {
      var est = s.kind === 'cam';
      return { s: s, label: s.id + (est ? ' · camera' : ' · tháp báo ngập'), color: est ? EST_COLORS[ei++ % 2] : '#0B3954', est: est };
    });
    var camIds = depth.filter(function (x) { return x.est; }).map(function (x) { return x.s.id; }).join(', ');
    var towerIds = depth.filter(function (x) { return !x.est; }).map(function (x) { return x.s.id; }).join(', ');
    var charts = [
      { id: 'river', title: 'Mực nước trên sông (theo trạm)', sub: '48 giờ qua · m', ser: river, ymax: 1.6, yt: [0, 0.4, 0.8, 1.2, 1.6],
        refs: [{ y: bd[0], color: '#F2C230', dash: '6 5', label: 'BĐ1' }, { y: bd[1], color: '#F08A24', dash: '6 5', label: 'BĐ2' }, { y: bd[2], color: '#D32F2F', width: 2, label: 'BĐ3' }],
        foot: 'Trạm đo mực nước kênh, sông ở ' + FT.CENTERS[c].name + '. Ngưỡng BĐ1/2/3: ' + bd.map(function (v) { return FT.fmt(v, 2); }).join(' / ') + ' m' + (c === 'BL' ? ' (minh họa*)' : '') + '.' },
      { id: 'depth', title: 'Mực nước của tháp báo lũ (theo trạm)', sub: '48 giờ qua · độ sâu ngập, m', ser: depth, ymax: 1, yt: [0, 0.2, 0.4, 0.6, 0.8, 1],
        refs: [{ y: 0.3, color: '#D32F2F', dash: '6 5', label: '0,3 m' }],
        foot: (towerIds ? 'Tháp ' + towerIds + ' đo trực tiếp. ' : '') + (camIds ? 'Camera ' + camIds + ' là ước tính từ ảnh (nét đứt). ' : '') + 'Vạch đỏ: ngưỡng ngập 0,3 m.' }
    ].filter(function (ch) { return ch.ser.length; });
    var box = $('#iot-charts');
    box.innerHTML = charts.map(function (ch) {
      var has = ch.ser.some(function (x) { return x.s.id === st.sel; });
      return '<section class="iot-chart" data-chart="' + ch.id + '"><div class="hd"><h3>' + ch.title + FT.MH + '</h3><span class="sub">' + ch.sub + '</span></div>' +
        '<div class="iot-chips">' + ch.ser.map(function (x) {
          var on = x.s.id === st.sel, v = x.s.lv < 0 ? '–' : FT.fmt(x.s.now, 2) + ' m';
          return '<button type="button" data-pick="' + x.s.id + '" class="' + (on ? 'on' : has ? 'dim' : '') + '"><span class="ln' + (x.est ? ' est' : '') + '" style="border-top-color:' + x.color + '"></span>' + FT.esc(x.label) + ' <span class="val">' + v + '</span></button>';
        }).join('') + '</div><div class="plot"></div><span class="foot">' + ch.foot + '</span></section>';
    }).join('');
    charts.forEach(function (ch) {
      var has = ch.ser.some(function (x) { return x.s.id === st.sel; });
      var ser = ch.ser.slice().sort(function (a, b) { return (a.s.id === st.sel ? 1 : 0) - (b.s.id === st.sel ? 1 : 0); }).map(function (x) {
        var on = x.s.id === st.sel, full = !has || on;
        return { data: x.s.data, color: x.s.lv < 0 ? '#8A94A0' : x.color, width: on ? 3.2 : full ? 2 : 1.6, op: full ? 1 : 0.25, dash: x.est ? '6 4' : null };
      });
      FT.lineChart({
        el: box.querySelector('[data-chart="' + ch.id + '"] .plot'), height: 190, margin: [6, 44, 22, 34], x: [-48, 0], y: [0, ch.ymax],
        yt: ch.yt.map(function (v) { return { v: v, label: v ? FT.fmt(v, 1) : '0' }; }),
        xt: [{ v: -48, label: '−48 giờ' }, { v: -24, label: '−24 giờ' }, { v: 0, label: 'Bây giờ' }],
        refs: ch.refs, series: ser
      });
    });
  }

  /* ---------------- tháp 3D (phác thảo SVG theo thiết kế) ---------------- */
  function renderTower() {
    var s = selected(); if (!s || s.kind !== 'tower') return;
    var t = Number($('#iot-tw-t').value) || 0, v = Math.max(0, at(s, t) || 0), river = s.role === 'boundary';
    var lv = s.lv < 0 && t === 0 ? -1 : lvOf(s, v);
    var G = 384, K = 200, wy = G - Math.min(v, 1.6) * K, W = v > 0.004;
    var ticks = '', lines = '';
    for (var i = 1; i <= 15; i++) { var y = G - i * K / 10; ticks += 'M128 ' + y + 'h24v10h-24z'; lines += 'M' + (i % 5 === 0 ? 100 : 116) + ' ' + y + 'H128'; }
    var refs = river ? FT.CENTERS[s.c].bd.map(function (b, k) { return { v: b, l: 'BĐ' + (k + 1) }; }) : [{ v: 0.3, l: 'Ngưỡng ngập' }];
    $('#iot-tw-title').textContent = s.id + ' · ' + s.type;
    $('#iot-tw-svg').innerHTML = '<svg role="img" aria-label="Mô hình tháp báo lũ với mực nước ' + FT.fmt(v, 2) + ' m" width="260" height="440" viewBox="0 0 260 440">' +
      '<path d="M0 384 L260 384 L260 440 L0 440 Z" fill="#DCE5EC"/><path d="M78 388 L162 388 L190 372 L106 372 Z" fill="#4B5158"/><path d="M78 388 L162 388 L162 394 L78 394 Z" fill="#2B2F33"/><path d="M162 394 L190 378 L190 372 L162 388 Z" fill="#1F2327"/>' +
      '<path d="M98 60 L154 60 L154 384 L98 384 Z" fill="#3A3F45"/><path d="M154 60 L176 47 L176 371 L154 384 Z" fill="#24282C"/><path d="M98 60 L120 47 L176 47 L154 60 Z" fill="#555B62"/>' +
      '<path d="' + ticks + '" fill="#F2C230"/><path d="' + lines + '" stroke="#F2C230" stroke-width="1.6" fill="none"/>' +
      '<text x="102" y="281" font-family="Montserrat, sans-serif" font-size="11" font-weight="700" fill="#F2C230">0.5</text><text x="102" y="181" font-family="Montserrat, sans-serif" font-size="11" font-weight="700" fill="#F2C230">1M</text><text x="102" y="81" font-family="Montserrat, sans-serif" font-size="11" font-weight="700" fill="#F2C230">1.5</text>' +
      (W ? '<path d="M200 ' + wy + ' L222 ' + (wy - 13) + ' L222 379 L200 392 Z" fill="#1C6EA4" opacity=".22"/><path d="M30 ' + wy + ' L200 ' + wy + ' L200 392 L30 392 Z" fill="#1C6EA4" opacity=".34"/><path d="M30 ' + wy + ' L52 ' + (wy - 13) + ' L222 ' + (wy - 13) + ' L200 ' + wy + ' Z" fill="#7FB8DD" opacity=".55" stroke="#1C6EA4" stroke-width="1.5"/>' : '') +
      '<path d="' + refs.map(function (r) { return 'M30 ' + (G - r.v * K) + 'H222'; }).join('') + '" stroke="#D32F2F" stroke-width="1.5" stroke-dasharray="5 4" fill="none"/></svg>' +
      refs.map(function (r) { return '<span class="ref" style="top:' + (G - r.v * K) + 'px">' + r.l + '</span>'; }).join('') +
      '<span class="lvtag" style="top:' + Math.min(wy, G) + 'px">' + FT.fmt(v, 2) + ' m</span>';
    $('#iot-tw-level').textContent = FT.fmt(v, 2) + ' m';
    $('#iot-tw-chip').innerHTML = chip(lv) + FT.MH;
    $('#iot-tw-metric').textContent = river ? 'Mực nước tại tháp' : 'Độ sâu ngập tại chân tháp';
    var hh = Math.floor(-t), mm = Math.round((-t - hh) * 60);
    $('#iot-tw-time').textContent = t === 0 ? 'bây giờ (' + hm(FT.NOW) + ')' : '−' + hh + ' giờ' + (mm ? ' ' + mm + ' phút' : '') + ' (' + hm(ago(-t)) + ')';
    $('#iot-tw-refs').innerHTML = refs.map(function (r) { return '<span class="r"><span>' + r.l + '</span><b>' + FT.fmt(r.v, 2) + ' m</b></span>'; }).join('');
    FT.rangeFill($('#iot-tw-t'));
  }
  function openTower() { $('#iot-tw-t').value = 0; $('#iot-tower').hidden = false; renderTower(); var x = $('#iot-tower [data-close]'); if (x) x.focus(); }
  function closeTower() { var m = $('#iot-tower'); if (m.hidden) return; m.hidden = true; var b = $('#iot-open3d'); if (b && !b.hidden) b.focus(); }

  /* ---------------- chọn ---------------- */
  function select(id, fly) {
    st.sel = id; st.live = false; render();
    var s = selected();
    if (fly && s && FT.map) FT.map.flyTo({ center: s.lnglat, zoom: Math.max(FT.map.getZoom(), 16.5), duration: 900, padding: FT.mapPad() });
  }
  function defaultSel() {
    var first = D.stations.filter(function (s) { return s.c === C() && s.role === 'boundary'; })[0];
    st.sel = first ? first.id : null;
  }
  /* chế độ 3D (D5, Ruling P2): nhà trung tính (flood-nha-kho, setPlain) + cột báo lũ 3D (D10) với số đo mới nhất.
     Không đưa vào nhóm lớp của mục (nhóm hiện cả ở 2D) — bật/tắt tay ở đây; 2D và khi rời → ẩn. */
  function apply3d() {
    var note = FT.$('#iot-g3note'); if (note) note.hidden = !(FT.isView('iot') && FT.mapMode('iot') === '3d');
    FT.floodView.plain3d('iot', function () { return FT.Gauge3D.levelsLatest(); });
  }
  function setCanal(on) {
    FT.setVis(FT.map, ['kenh-vien', 'kenh', 'waterway', 'water-edge', 'water-fill'], on);
    if (FT.mapLabels) FT.mapLabels.setVisible(on);
  }

  FT.views.iot = {
    map: true,
    mount: function () {
      D = FT.data; root = FT.$('[data-view="iot"]'); map = FT.ensureMap();
      tip = FT.tip(FT.$('#iot-mapcard'));
      $('#iot-upd').textContent = FT.clock(FT.NOW);
      $('#iot-legend').innerHTML = [0, 1, 2, 3].map(function (l) { return '<span>' + FT.chip(l) + '</span>'; }).join('') + '<span class="wide">' + FT.chip('x', 'Mất kết nối, đứng số') + '</span>' +
        '<span class="wide" id="iot-g3note" hidden>Cột báo lũ theo tỷ lệ thật (cao 2,3 m) · phóng gần để thấy rõ</span>';
      FT.bindMapControls(FT.$('#iot-mapcard [data-mapctl]'), 'iot');
      D.stations.forEach(function (s) { markers[s.id] = new maplibregl.Marker({ element: stationEl(s), anchor: 'center' }).setLngLat(s.lnglat); });
      D.alarm2A.forEach(function (a) {
        simple('<div class="mk-2a"></div>', a.lnglat, a.tip, 'a2');
        simple('<div class="mk-lbl">' + FT.esc(a.name) + '</div>', a.lnglat, a.tip, 'a2', 'left', [14, 0]);
      });
      D.works.forEach(function (w) { simple('<div class="mk-work"></div>', w.lnglat, w.name, 'works'); });
      Object.keys(FT.CENTERS).forEach(function (k) {
        var b = FT.CENTERS[k].bbox;
        simple('<div class="mk-center">' + FT.CENTERS[k].name + '</div>', [b[0], b[3]], '', 'label', 'bottom-left', [0, -6]);
      });
      FT.markerScale(map);
      FT.onMap(function () { FT.mapGroup('iot', []); });  /* lớp tuyến thoát nước 2026 đã bỏ (13/11/2026); mục chỉ dùng marker + lớp chung */
      map.on('click', function (e) {
        if (!FT.isView('iot')) return;
        var tg = e.originalEvent && e.originalEvent.target;
        if (tg && tg.closest && tg.closest('.maplibregl-marker')) return;
        if (st.sel) { st.sel = null; render(); }
      });
      FT.layerPanel(root, {
        viewId: 'iot',
        onToggle: function (key, on) {
          if (key.indexOf('g:') === 0) { st.show[key.slice(2)] = on; render(); return; }
          st.show[key] = on;
          if (key === 'canal') setCanal(on);
          render();
        }
      });
      root.addEventListener('click', function (e) {
        var ex = e.target.closest('[data-expand]');
        if (ex) { var k = ex.getAttribute('data-expand'); st.open[k] = !st.open[k]; renderGroups(); return; }
        var pk = e.target.closest('[data-pick]');
        if (pk) { select(pk.getAttribute('data-pick'), !pk.closest('.iot-chips')); return; }
        var lv = e.target.closest('[data-live]');
        if (lv) { st.live = lv.getAttribute('data-live') === 'on'; renderSel(); return; }
        if (e.target.closest('#iot-open3d')) { openTower(); return; }
        if (e.target.closest('#iot-tower [data-close]') || e.target.id === 'iot-tower') closeTower();
      });
      $('#iot-tw-t').addEventListener('input', renderTower);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && FT.isView('iot')) closeTower(); });
      document.addEventListener('ft:settings', function () {
        if (!FT.isView('iot') || st.center === C()) return;
        st.center = C(); defaultSel(); render();
      });
      document.addEventListener('ft:mapmode', function (e) { if (e.detail.view === 'iot') apply3d(); });
    },
    enter: function () {
      if (st.center !== C()) { st.center = C(); defaultSel(); }
      addMarkers();
      setCanal(st.show.canal);
      render();
      apply3d();
    },
    leave: function () {
      FT.floodView.plainOff();
      removeMarkers();
      if (tip) tip.hide();
      $('#iot-tower').hidden = true;
      setCanal(true);  /* lớp kênh dùng chung: trả lại cho mục khác */
    }
  };
})();
