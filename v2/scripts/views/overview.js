/* Mục Tổng Quan (overview) · nội dung viết thẳng trong src/views/overview.html.
 * - Logo: tự hiện nếu file có trong assets/img
 *   (build ghi danh sách vào window.FT_IMG; thiếu thì giữ ô trống, không thử nạp → không lỗi 404).
 * - Video (nền D9 + 5 video demo thẻ nội dung, assets/video/nd*.mp4): dừng khi rời mục, phát lại khi vào;
 *   không bao giờ phát khi prefers-reduced-motion; play() bị chặn (autoplay, codec) → bỏ qua lặng lẽ, ảnh poster vẫn hiện. */
(function () {
  'use strict';
  FT.views = FT.views || {};
  var videos = [], mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mq && mq.matches); }
  function pauseAll() { videos.forEach(function (v) { v.pause(); }); }
  function play() {
    if (reduced()) { pauseAll(); return; }
    videos.forEach(function (v) {
      var p; try { p = v.play(); } catch (e) { return; }
      if (p && p.catch) p.catch(function () { /* autoplay bị chặn → poster */ });
    });
  }
  FT.views.overview = {
    map: false,
    mount: function () {
      var root = FT.$('[data-view="overview"]');
      videos = FT.$$('video', root);
      videos.forEach(function (v) {
        v.muted = true;
        v.addEventListener('error', function () { /* file thiếu/codec lạ → poster */ }, true);
      });
      if (reduced()) pauseAll();  /* pause() cũng tắt autoplay của phần tử */
      if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (reduced()) pauseAll(); else if (FT.isView('overview')) play(); });
      function has(path) { return (window.FT_IMG || []).indexOf(path.split('/').pop()) >= 0; }
      FT.$$('[data-img]', root).forEach(function (box) {
        if (!has(box.getAttribute('data-img'))) return;
        var im = new Image();
        im.onload = function () { box.innerHTML = ''; box.style.background = 'center/cover no-repeat url(' + im.src + ')'; };
        im.src = box.getAttribute('data-img');
      });
      FT.$$('[data-img-logo]', root).forEach(function (box) {
        if (!has(box.getAttribute('data-img-logo'))) return;
        var im = new Image();
        im.onload = function () { im.alt = 'Logo Chi cục Thủy lợi tỉnh Cà Mau'; box.removeAttribute('aria-hidden'); box.appendChild(im); };
        im.src = box.getAttribute('data-img-logo');
      });
    },
    enter: function () { play(); },
    leave: function () { pauseAll(); }
  };
})();
