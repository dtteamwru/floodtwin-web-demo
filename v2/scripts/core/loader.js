/* FloodTwin 3D v2 · nạp file .js lúc cần bằng <script src> (chạy được trên file://, không dùng fetch).
 * FT.loadScript(path, cb): mỗi path chỉ một <script>; gọi nhiều lần → các callback xếp hàng.
 * cb(err): err = Error nếu tải lỗi (onerror), null nếu xong. */
(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  if (FT.loadScript) return;  /* nạp lại file này không xóa hàng đợi */
  var S = {};  /* path → {state: 'loading'|'ok'|'err', cbs: [], err} */
  FT.loadScript = function (path, cb) {
    cb = cb || function () {};
    var s = S[path];
    if (s) {
      if (s.state === 'loading') s.cbs.push(cb);
      else setTimeout(function () { cb(s.err || null); }, 0);
      return;
    }
    s = S[path] = { state: 'loading', cbs: [cb], err: null };
    var el = document.createElement('script');
    el.src = path; el.async = true;
    function finish(err) {
      s.state = err ? 'err' : 'ok'; s.err = err;
      var cbs = s.cbs; s.cbs = [];
      cbs.forEach(function (f) { try { f(err); } catch (e) { console.error(e); } });
    }
    el.onload = function () { finish(null); };
    el.onerror = function () { finish(new Error('Không tải được ' + path)); };
    document.head.appendChild(el);
  };
})();
