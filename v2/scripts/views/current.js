/* Mục Mô phỏng hiện trạng (current) · thiết kế design/2026-11-12/HienTrang.dc.html
 * "Bây giờ" (D3, D6) = kịch bản mặc định FT.model.SC0 (200 mm, đỉnh triều 1,21 m, cống tự động) tại mốc 12 (+3 giờ),
 * thời điểm hiển thị = FT.NOW. Số liệu = FT.Flood3D.result('now', trung tâm); bảng phường = FT.mock.wards (minh họa*, D4).
 * Cảnh 3D, lớp, popup trạm: FT.floodView (core/floodview.js). mount trả Promise (nạp 36.161 nhà lần đầu).
 */
(function () {
  'use strict';
  FT.views = FT.views || {};
  var STEP = 12, root, st = { canal: true };
  var NAME = { CM: 'Cà Mau', BL: 'Bạc Liêu' }, BOUND = { CM: 'Gành Hào', BL: 'Kênh Bạc Liêu – Cà Mau' };
  function $(s) { return root.querySelector(s); }
  function hm(d) { function p(n) { return (n < 10 ? '0' : '') + n; } return p(d.getHours()) + ':' + p(d.getMinutes()); }

  /* so mực nước với BĐ1/2/3 của trung tâm */
  function bdText(v, bd) {
    for (var i = 2; i >= 0; i--) if (v >= bd[i]) return 'vượt BĐ' + (i + 1) + ' ' + FT.fmt(v - bd[i], 2) + ' m';
    return 'dưới BĐ1 ' + FT.fmt(bd[0] - v, 2) + ' m';
  }

  function render() {
    var c = FT.settings.center, r = FT.Flood3D.result('now', c); if (!r) return;
    var s = r.stats[STEP], sc = FT.model.SC0, C = FT.CENTERS[c];
    $('#current-h1').textContent = 'Hiện trạng ngập · ' + NAME[c];
    $('#cur-upd').textContent = FT.clock(FT.NOW);
    $('#cur-rain-l').textContent = 'Mưa 3 giờ qua · trạm ' + NAME[c];
    $('#cur-rain').innerHTML = FT.fmt(sc.rain, 0) + ' mm' + FT.MH;
    $('#cur-lvl-l').textContent = 'Mực nước biên · ' + BOUND[c];
    $('#cur-lvl').innerHTML = FT.fmt(sc.tide, 2) + ' m' + FT.MH;
    $('#cur-bd').textContent = bdText(sc.tide, C.bd);
    var list = FT.data.stations.filter(function (x) { return x.c === c; });
    $('#cur-iot').innerHTML = list.filter(function (x) { return x.lv >= 0; }).length + '/' + list.length + FT.MH;
    $('#cur-now').textContent = hm(FT.NOW);
    $('#cur-a10').textContent = FT.fmt(s.a10, 1) + ' ha';
    $('#cur-a30').textContent = FT.fmt(s.a30, 1) + ' ha';
    $('#cur-h30').textContent = FT.fmt(s.h30, 0);
    $('#cur-h').textContent = '~' + FT.fmt(Math.round(s.h / 100) * 100, 0) + ' nhà trong vùng ngập';
    $('#cur-dmax').textContent = FT.fmt(s.dmax, 2) + ' m';
    FT.floodView.wardTable($('#cur-table'), 'now', c, STEP, FT.CENTERS[c].name + ' – Diện tích ngập theo độ sâu, hiện trạng lúc ' + FT.clock(FT.NOW).replace(' · ', ' '));
  }

  FT.views.current = {
    map: true,
    mount: function () {
      root = FT.$('[data-view="current"]');
      FT.bindMapControls(FT.$('#current-mapcard [data-mapctl]'), 'current');
      FT.layerPanel(root, { viewId: 'current', onToggle: function (k, on) { FT.floodView.onToggle(st, k, on); } });
      FT.exportMenu($('#cur-export'), $('#cur-export-menu'));
      document.addEventListener('ft:settings', function () { if (FT.isView('current')) { render(); FT.floodView.show('now', STEP); } });
      document.addEventListener('ft:mapmode', function (e) { if (e.detail.view === 'current' && FT.isView('current')) FT.floodView.mode('current'); });
      return FT.scn.ensure().then(function () {
        FT.floodView.register('current', { pop: $('#cur-pop'), tw: $('#cur-tw'), when: function () { return 'hiện trạng ' + hm(FT.NOW); } });
      });
    },
    enter: function () {
      FT.floodView.sync(root, st);
      FT.floodView.enter('current', st, 'now', STEP);
      render();
    },
    leave: function () { FT.floodView.leave('current'); }
  };
})();
