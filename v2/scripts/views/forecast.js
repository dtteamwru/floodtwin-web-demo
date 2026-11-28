/* Mục Dự báo lũ (forecast) · thiết kế design/2026-11-12/DuBao.dc.html
 * Đầu vào (D2): mưa mm/h × thời gian mưa h (1–3) + mực nước lũ m; FT.scn.setInputs kẹp về khoảng hợp lệ khi 'change'.
 * Kết quả = lần chạy gần nhất FT.scn.lastRun (FT.Flood3D.result('fc', …)); thanh thời gian 0 … dur×4 (15 phút/mốc).
 * Lần vào đầu tiên tự chạy đầu vào mặc định (để Rủi ro có kết quả). "Chạy mô phỏng" hiện nhật ký 5 bước (từ flood-page.js v1)
 * rồi gọi FT.scn.runForecast(); rời mục giữa chừng vẫn chạy xong, không tự phát ở mục khác.
 */
(function () {
  'use strict';
  FT.views = FT.views || {};
  var root, st = { canal: true, step: 12 }, timer = null, logBusy = false, view;
  var STEPS = ['Nạp quan trắc IoT 15 điểm, mưa – triều dự báo', 'Trích đặc trưng tĩnh – động (cao độ, kênh, nhà)', 'Mô hình AI thay thế: phân loại ngập + hồi quy độ sâu', 'Kiểm soát tin cậy so với thư viện kịch bản thủy lực', 'Xuất bản đồ các mốc 15 phút, cập nhật cảnh 3D'];
  var ICO = {
    school: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
    health: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
    road: '<path d="M8 3 5 21M16 3l3 18M12 4v3M12 11v3M12 18v2"/>',
    evac: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><path d="M9 10h6M12 7v6"/>'
  };
  function $(s) { return root.querySelector(s); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clockAt(k) { var d = new Date(FT.NOW.getTime() + k * 15 * 60e3); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function lab(k) {
    if (!k) return 'Bây giờ';
    var m = k * 15, h = Math.floor(m / 60), mm = m % 60;
    return h ? '+' + h + ' giờ' + (mm ? ' ' + mm + '′' : '') : '+' + mm + ' phút';
  }
  function nSteps() { return FT.scn.steps(FT.scn.lastRun); }
  function fmtIn(k, v) { return k === 'lvl' ? FT.fmt(v, 2) : k === 'dur' ? String(v) : FT.fmt(v, v % 1 ? 1 : 0); }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  function fillInputs() {
    ['rain', 'dur', 'lvl'].forEach(function (k) { var el = $('#fc-' + k); if (document.activeElement !== el) el.value = fmtIn(k, FT.scn.inputs[k]); });
    renderTotal();
  }
  /* tổng lượng mưa: theo giá trị đang gõ (kẹp tạm), không bao giờ NaN */
  function renderTotal() {
    var r = FT.scn.clamp('rain', $('#fc-rain').value), d = FT.scn.clamp('dur', $('#fc-dur').value);
    $('#fc-total').textContent = FT.fmt(r * d, (r * d) % 1 ? 1 : 0) + ' mm';
  }
  function renderInputsState() {
    var lr = FT.scn.lastRun;
    $('#fc-dirty').hidden = !FT.scn.dirty() || FT.scn.running;
    $('#fc-last').textContent = lr ? 'Kết quả đang xem: lần chạy ' + FT.clock(lr.at).split(' · ')[0] + ' · mưa ' + FT.fmt(lr.rain, lr.rain % 1 ? 1 : 0) + ' mm/h × ' + lr.dur + ' h · mực nước ' + FT.fmt(lr.lvl, 2) + ' m' : '–';
  }

  function render() {
    var c = FT.settings.center, r = FT.Flood3D.result('fc', c); if (!r || !FT.scn.lastRun) return;
    var n = nSteps(); st.step = Math.max(0, Math.min(n, st.step));
    var k = st.step, s = r.stats[k], L = lab(k);
    $('#forecast-h1').textContent = 'Dự báo ngập · ' + FT.CENTERS[c].name;
    $('#fc-note').innerHTML = 'điền sẵn theo bản tin ' + pad(FT.NOW.getHours()) + ':00' + FT.MH;
    var rg = $('#fc-step'); rg.max = n; rg.value = k; FT.rangeFill && FT.rangeFill(rg);
    $('#fc-tl-b').textContent = '+' + FT.scn.lastRun.dur + ' giờ';
    $('#fc-at-l').textContent = L; $('#fc-at-c').textContent = clockAt(k);
    $('#fc-res-h').textContent = 'Kết quả tại ' + L; $('#fc-res-c').textContent = clockAt(k);
    $('#fc-a10').textContent = FT.fmt(s.a10, 1) + ' ha';
    $('#fc-a30').textContent = FT.fmt(s.a30, 1) + ' ha';
    $('#fc-h30').textContent = FT.fmt(s.h30, 0);
    $('#fc-h').textContent = '~' + FT.fmt(Math.round(s.h / 100) * 100, 0) + ' nhà trong vùng ngập';
    $('#fc-dmax').textContent = FT.fmt(s.dmax, 2) + ' m';
    $('#fc-risk').innerHTML = 'Xem bản đồ rủi ro tại ' + FT.esc(L) + '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    FT.floodView.wardTable($('#fc-table'), 'fc', c, k, FT.CENTERS[c].name + ' – Diện tích ngập theo độ sâu, dự báo tại ' + L + ' (' + clockAt(k) + ' ' + FT.clock(FT.NOW).split(' · ')[1] + ')');
    renderObjects(c, k, L);
    renderInputsState();
    if (FT.isView('forecast')) FT.floodView.show('fc', k);
  }

  function renderObjects(c, k, L) {
    var o = FT.mock.objects(c, 'fc', k);
    var row = function (ico, t, sub, v) {
      return '<div class="fc-obj"><span class="i"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICO[ico] + '</svg></span>' +
        '<span class="t"><span>' + t + '</span><span class="s">' + FT.esc(sub) + '</span></span><b>' + v + FT.MH + '</b></div>';
    };
    $('#fc-objs-at').textContent = 'tại ' + L;
    $('#fc-objs').innerHTML =
      row('school', 'Trường học bị ngập', o.schools.n ? o.schools.name + ' · sâu ~' + FT.fmt(o.schools.depth, 1) + ' m' : 'chưa có trường bị ngập', FT.fmt(o.schools.n, 0)) +
      row('health', 'Trạm y tế bị ngập', o.health.n ? o.health.name : 'chưa có trạm bị ngập', FT.fmt(o.health.n, 0)) +
      row('road', 'Đường không đi được (≥ 0,3 m)', '[Tên đường chính]', FT.fmt(o.roadsKm, 1) + ' km') +
      row('evac', 'Điểm sơ tán bị ngập', 'còn dùng được ' + (o.evac.total - o.evac.flooded) + '/' + o.evac.total + ' điểm', o.evac.flooded + '/' + o.evac.total);
  }

  /* ---------------- phát diễn biến ---------------- */
  function play(on) {
    clearInterval(timer); timer = null; view._timer = null;
    var b = $('#fc-play');
    if (on && FT.isView('forecast')) {
      if (st.step >= nSteps()) st.step = 0;
      timer = view._timer = setInterval(function () {
        if (st.step >= nSteps()) { play(false); return; }
        st.step++; render();
      }, 800 / (FT.settings.speed || 1));
    }
    b.innerHTML = FT.icon(timer ? 'pause' : 'play', 16);
    b.setAttribute('aria-label', timer ? 'Tạm dừng' : 'Phát diễn biến');
  }

  /* ---------------- chạy mô phỏng ---------------- */
  function run() {
    if (logBusy || FT.scn.running) return;
    ['rain', 'dur', 'lvl'].forEach(function (k) { FT.scn.setInputs((function (o) { o[k] = $('#fc-' + k).value; return o; })({})); });
    fillInputs();
    play(false);
    logBusy = true;
    var btn = $('#fc-run'), log = $('#fc-log'), i = 0;
    btn.disabled = true; log.hidden = false;
    var draw = function () { log.innerHTML = STEPS.map(function (s, j) { return '<div class="' + (j < i ? 'done' : j === i ? 'cur' : '') + '"><i></i>' + s + '</div>'; }).join(''); };
    draw();
    (function next() {
      setTimeout(function () {
        i++; draw();
        if (i < STEPS.length) return next();
        FT.scn.runForecast().then(function () {
          logBusy = false; btn.disabled = false;
          setTimeout(function () { log.hidden = true; }, 1400);
          if (FT.isView('forecast')) { st.step = 0; render(); if (!reduced()) play(true); }
          else st.step = nSteps();  /* rời mục giữa chừng: giữ kết quả ở mốc cuối, không tự phát */
        }, function (e) { logBusy = false; btn.disabled = false; log.hidden = true; console.error(e); FT.toast('Lỗi khi chạy mô phỏng'); });
      }, 280);
    })();
  }

  view = FT.views.forecast = {
    map: true,
    _timer: null,
    play: play,
    mount: function () {
      root = FT.$('[data-view="forecast"]');
      FT.bindMapControls(FT.$('#forecast-mapcard [data-mapctl]'), 'forecast');
      FT.layerPanel(root, { viewId: 'forecast', onToggle: function (k, on) { FT.floodView.onToggle(st, k, on); } });
      FT.exportMenu($('#fc-export'), $('#fc-export-menu'));
      FT.$$('.fc-inputs input', root).forEach(function (el) {
        el.addEventListener('input', renderTotal);
        el.addEventListener('change', function () { var o = {}; o[el.getAttribute('data-k')] = el.value; FT.scn.setInputs(o); el.value = fmtIn(el.getAttribute('data-k'), FT.scn.inputs[el.getAttribute('data-k')]); renderTotal(); renderInputsState(); });
        el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { el.dispatchEvent(new Event('change')); run(); } });
      });
      $('#fc-run').addEventListener('click', run);
      $('#fc-play').addEventListener('click', function () { play(!timer); });
      $('#fc-step').addEventListener('input', function (e) { play(false); st.step = +e.target.value; render(); });
      $('#fc-risk').addEventListener('click', function () { FT.scn.viewStep = st.step; });
      document.addEventListener('ft:settings', function () { if (FT.isView('forecast')) render(); });
      document.addEventListener('ft:scn', function (e) { if (FT.isView('forecast') && e.detail.type === 'inputs') { fillInputs(); renderInputsState(); } });
      document.addEventListener('ft:mapmode', function (e) { if (e.detail.view === 'forecast' && FT.isView('forecast')) FT.floodView.mode('forecast'); });
      fillInputs();
      return FT.scn.ensure().then(function () {
        FT.floodView.register('forecast', { pop: $('#fc-pop'), tw: $('#fc-tw'), when: function () { return lab(st.step) + ' (' + clockAt(st.step) + ')'; } });
        if (!FT.scn.lastRun) return FT.scn.runForecast().then(function () { st.step = nSteps(); });
      });
    },
    enter: function () {
      FT.floodView.sync(root, st);
      fillInputs();
      FT.floodView.enter('forecast', st, 'fc', st.step);
      render();
      play(false);
    },
    leave: function () { play(false); FT.floodView.leave('forecast'); }
  };
})();
