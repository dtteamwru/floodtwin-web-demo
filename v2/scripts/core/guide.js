/* FloodTwin 3D v2 · "Hướng dẫn sử dụng": nút trên header + tour từng mục (nạp ngay trước core/router.js).
 * Kế hoạch: docs/2026-11-16-huong-dan-su-dung-plan.md · Thiết kế: design/2026-11-16-huongdan/
 * - Nút chỉ hiện ở mục có FT.GUIDES[id]; không bao giờ tự mở tour.
 * - Mỗi bước: { g: data-guide của phần tử đích, t: tiêu đề, d: mô tả }. Một g có thể gắn vào nhiều phần tử:
 *   lấy phần tử đầu tiên đang hiện. Bước có đích đang ẩn bị bỏ qua; "Bước x/n" chỉ đếm bước đang hiện.
 * - Đóng khi: ×, Xong, Esc, bấm lại nút, chuyển mục (ft:view). Lỗi → đóng tour, console.error; mục vẫn chạy.
 */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});

  FT.GUIDES = {
    dashboard: [
      { g: 'db-status', t: 'Mức tình hình', d: 'Cho biết tình hình chung lúc này. Bấm "Xem hiện trạng" để xem chi tiết trên bản đồ.' },
      { g: 'db-iot', t: 'Trạm IoT', d: 'Số trạm bình thường, đang cảnh báo và mất tín hiệu.' },
      { g: 'db-chart', t: 'Mực nước và mưa 24 giờ', d: 'Đường mực nước vượt vạch BĐ1, BĐ2, BĐ3 là lúc cần chú ý. Rê chuột lên biểu đồ để xem từng giờ.' },
      { g: 'db-map', t: 'Bản đồ ngập hiện trạng', d: 'Sơ đồ vùng đang ngập. Dùng nút + / − để phóng to, thu nhỏ.' },
      { g: 'db-wards', t: 'Ngập theo phường', d: 'Diện tích ngập của từng phường, chia màu theo độ sâu.' },
      { g: 'db-risk', t: 'Rủi ro hiện tại', d: 'Rê chuột vào từng phần của biểu đồ để xem cấp rủi ro và số lượng.' }
    ],
    iot: [
      { g: 'iot-map', t: 'Chọn trạm trên bản đồ', d: 'Bấm vào tháp mực nước, trạm mưa hoặc camera để xem chi tiết.' },
      { g: 'iot-kpis', t: 'Tình trạng mạng trạm', d: 'Số trạm đang có số liệu và số trạm đang cảnh báo.' },
      { g: 'iot-sel', t: 'Trạm đang chọn', d: 'Số đo mới nhất và mức cảnh báo. Tháp: bấm "Xem tháp 3D". Camera: xem ảnh gần nhất, bấm "Xem trực tiếp" để phát.' },
      { g: 'iot-nosel', t: 'Trạm đang chọn', d: 'Chưa chọn trạm nào. Bấm một trạm trên bản đồ để xem số đo tại đây.' },
      { g: 'iot-layers', t: 'Lớp bản đồ', d: 'Bật hoặc tắt các lớp hiển thị. Bấm mũi tên để thu gọn hoặc mở lại khung này.' },
      { g: 'iot-48', t: 'Mực nước 48 giờ', d: 'So mực nước với các vạch báo động để biết đang lên hay xuống.' }
    ],
    current: [
      { g: 'cur-now', t: 'Ngập lúc này', d: 'Bản đồ và số liệu là tình hình tại thời điểm ghi ở "Cập nhật lúc".' },
      { g: 'cur-input', t: 'Đầu vào đã đo', d: 'Mưa và mực nước đo từ trạm, dùng để tính ngập hiện tại.' },
      { g: 'cur-map', t: 'Đọc màu ngập', d: 'Màu càng đậm là ngập càng sâu, xem chú giải ở góc dưới trái. Bấm tháp báo lũ để xem mực nước tại chỗ.' },
      { g: 'cur-sum', t: 'Tóm tắt theo phường', d: 'Diện tích, số nhà, số dân bị ngập. Bấm "Xuất" để tải PDF hoặc Excel.' },
      { g: 'cur-go', t: 'Xem 3 giờ tới', d: 'Muốn biết tình hình sắp tới, bấm đây để sang mục Dự báo lũ.' }
    ],
    forecast: [
      { g: 'fc-in', t: 'Kiểm tra đầu vào', d: 'Lượng mưa, thời gian mưa và mực nước lũ đã điền sẵn theo bản tin. Sửa lại nếu cần.' },
      { g: 'fc-run', t: 'Chạy mô phỏng', d: 'Bấm để tính ngập từ bây giờ đến hết thời gian mưa. Sửa đầu vào mà chưa chạy thì sẽ có dòng nhắc.' },
      { g: 'fc-tl', t: 'Xem tại từng mốc', d: 'Kéo thanh trượt hoặc bấm nút phát để xem ngập theo thời gian.' },
      { g: 'fc-res', t: 'Kết quả tại mốc đang xem', d: 'Các số chính tại mốc đã chọn. Bấm "Xem bản đồ rủi ro tại …" để sang mục Rủi ro.' },
      { g: 'fc-map', t: 'Bản đồ ngập', d: 'Màu càng đậm là ngập càng sâu, thay đổi theo mốc đang xem.' },
      { g: 'fc-sum', t: 'Tóm tắt và đối tượng', d: 'Ngập theo phường và các đối tượng sẽ bị ảnh hưởng. Bấm "Xuất" để tải bảng.' }
    ],
    risk: [
      { g: 'rk-run', t: 'Theo dự báo nào', d: 'Bản đồ rủi ro lập từ lần chạy ở mục Dự báo lũ. Dòng này cho biết đang dùng lần chạy nào.' },
      { g: 'rk-norun', t: 'Chưa có dự báo', d: 'Chưa có dự báo cho đầu vào này. Bấm "Sang trang Dự báo để chạy" trước.' },
      { g: 'rk-tl', t: 'Xem tại từng mốc', d: 'Rủi ro được tính dồn từ bây giờ đến mốc đã chọn.' },
      { g: 'rk-obj', t: 'Đối tượng và các cấp', d: 'Chọn Dân cư, Nhà ở, Công trình công cộng, Giao thông hoặc Hạ tầng kỹ thuật. Rê chuột lên biểu đồ để xem số lượng theo cấp.' },
      { g: 'rk-areas', t: 'Khu vực rủi ro cao', d: 'Các khu vực cần ưu tiên theo đối tượng đang chọn.' },
      { g: 'rk-map', t: 'Bản đồ rủi ro', d: 'Mỗi ô tô màu theo cấp rủi ro, từ xanh (thấp) đến tím (rất cao).' },
      { g: 'rk-bottom', t: 'Phường đang chọn', d: 'Chọn phường để xem phân tích và xếp hạng phương án giảm thiểu.' }
    ]
  };

  var W_GAP = 18, EDGE = 16, PAD = 6;
  var btn, layer, spot, box, elN, elT, elD, elDots, bPrev, bNext, bDone;
  var view = null, steps = [], idx = 0, open = false, raf = 0;

  function $(q, r) { return (r || document).querySelector(q); }
  function shown(el) {
    if (!el || el.closest('[hidden]')) return false;
    var r = el.getBoundingClientRect();
    return el.getClientRects().length > 0 && r.width > 0 && r.height > 0;
  }
  function target(v, g) {
    var sec = $('section[data-view="' + v + '"]'); if (!sec) return null;
    var list = sec.querySelectorAll('[data-guide="' + g + '"]');
    for (var i = 0; i < list.length; i++) if (shown(list[i])) return list[i];
    return null;
  }
  function chromeH() {
    var h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ft-chrome'));
    return isFinite(h) ? h : 124;
  }

  function place() {
    if (!open) return;
    var s = steps[idx], el = s && target(view, s.g);
    if (!el) return;
    var vw = window.innerWidth, vh = window.innerHeight, r = el.getBoundingClientRect();
    var x = r.left - PAD, y = r.top - PAD, w = r.width + 2 * PAD, h = r.height + 2 * PAD;
    /* chỉ tô phần đang nằm trong màn hình */
    var y0 = Math.max(y, 4), y1 = Math.min(y + h, vh - 4); if (y1 < y0) y1 = y0;
    var x0 = Math.max(x, 4), x1 = Math.min(x + w, vw - 4); if (x1 < x0) x1 = x0;
    spot.style.left = x0 + 'px'; spot.style.top = y0 + 'px';
    spot.style.width = (x1 - x0) + 'px'; spot.style.height = (y1 - y0) + 'px';
    x = x0; y = y0; w = x1 - x0; h = y1 - y0;

    var BW = box.offsetWidth, BH = box.offsetHeight, bx, by;
    if (x + w + W_GAP + BW <= vw - EDGE) { bx = x + w + W_GAP; by = y; }
    else if (x - W_GAP - BW >= EDGE) { bx = x - W_GAP - BW; by = y; }
    else if (y + h + W_GAP + BH <= vh - EDGE) { bx = x; by = y + h + W_GAP; }
    else { bx = x + (w - BW) / 2; by = y - W_GAP - BH; }
    if (h > vh - chromeH() - 2 * EDGE && (bx >= x + w || bx + BW <= x)) by = Math.max(by, chromeH() + EDGE);
    bx = Math.max(EDGE, Math.min(bx, vw - BW - EDGE));
    by = Math.max(EDGE, Math.min(by, vh - BH - EDGE));
    box.style.left = Math.round(bx) + 'px'; box.style.top = Math.round(by) + 'px';
  }
  function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { raf = requestAnimationFrame(place); }); }

  function render() {
    var s = steps[idx], n = steps.length, el = target(view, s.g);
    if (!el) { steps.splice(idx, 1); if (!steps.length) return close(); if (idx >= steps.length) idx = steps.length - 1; return render(); }
    elN.textContent = 'Bước ' + (idx + 1) + '/' + n;
    elT.textContent = s.t; elD.textContent = s.d;
    while (elDots.firstChild) elDots.removeChild(elDots.firstChild);
    for (var i = 0; i < n; i++) { var d = document.createElement('span'); if (i === idx) d.className = 'on'; elDots.appendChild(d); }
    bPrev.hidden = idx === 0; bNext.hidden = idx === n - 1; bDone.hidden = idx !== n - 1;
    var tall = el.getBoundingClientRect().height > window.innerHeight - chromeH() - 2 * EDGE;
    try { el.scrollIntoView({ block: tall ? 'start' : 'nearest', inline: 'nearest' }); } catch (e) { el.scrollIntoView(); }
    if (tall) window.scrollBy(0, -(chromeH() + EDGE));
    place(); schedule();
  }

  function go(d) {
    try { var j = idx + d; if (j < 0 || j >= steps.length) return; idx = j; render(); }
    catch (e) { fail(e); }
  }
  function fail(e) { console.error('[FloodTwin] hướng dẫn:', e); close(); }

  function focusables() { return [].filter.call(box.querySelectorAll('button'), function (b) { return !b.hidden; }); }
  function onKey(e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); return; }
    if (e.key === 'Tab') {
      var f = focusables(); if (!f.length) return;
      var a = document.activeElement, i = f.indexOf(a);
      if (!box.contains(a)) { e.preventDefault(); f[0].focus(); return; }
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }

  function openTour(v) {
    try {
      v = v || (FT.current && FT.current());
      var all = FT.GUIDES[v]; if (!all) return false;
      steps = all.filter(function (s) { return !!target(v, s.g); });
      if (!steps.length) return false;
      view = v; idx = 0; open = true;
      layer.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', schedule);
      window.addEventListener('scroll', schedule, true);
      render();
      try { box.focus({ preventScroll: true }); } catch (e) { box.focus(); }
      return true;
    } catch (e) { fail(e); return false; }
  }
  function close() {
    if (!open) return;
    open = false; cancelAnimationFrame(raf);
    layer.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('scroll', schedule, true);
    if (!btn.hidden) { try { btn.focus({ preventScroll: true }); } catch (e) { btn.focus(); } }
  }

  FT.guide = {
    open: openTour, close: close,
    isOpen: function () { return open; },
    step: function () { return open ? { i: idx, n: steps.length, g: steps[idx].g } : null; }
  };

  function init() {
    btn = $('#ft-guide-btn'); layer = $('#ft-guide');
    if (!btn || !layer) return;
    spot = $('.ft-guide-spot', layer); box = $('.ft-guide-box', layer);
    elN = $('#ft-guide-n'); elT = $('#ft-guide-t'); elD = $('#ft-guide-d'); elDots = $('#ft-guide-dots');
    bPrev = $('[data-g="prev"]', box); bNext = $('[data-g="next"]', box); bDone = $('[data-g="done"]', box);
    btn.addEventListener('click', function () { if (open) close(); else openTour(); });
    /* lớp tối phủ cả header: bấm đúng chỗ nút sách vẫn đóng tour */
    $('.ft-guide-catch', layer).addEventListener('click', function (e) {
      var r = btn.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) close();
    });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      var a = b.getAttribute('data-g');
      if (a === 'next') go(1); else if (a === 'prev') go(-1); else close();
    });
    document.addEventListener('ft:view', function (e) {
      try {
        var to = e.detail && e.detail.to;
        close();
        btn.hidden = !FT.GUIDES[to];
      } catch (err) { console.error('[FloodTwin] hướng dẫn:', err); }
    });
  }
  init();
})();
