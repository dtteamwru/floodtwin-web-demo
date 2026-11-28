/* FloodTwin 3D · cột báo lũ 3D trên bản đồ (D10) — MapLibre custom layer 'gauge3d', renderingMode '3d'
 * - Mô hình từ data/gauge.js (window.FT_GAUGE, sinh bởi tools/prep/prep_gauge.py): mét, Y lên, vạch 0 = mặt đất.
 * - Mỗi trạm loại tháp (FT.data.stations kind 'tower') = 1 bản vẽ, ĐÚNG TỶ LỆ THẬT (SCALE 1: cao 2,3 m, thước 0–2 m).
 *   Trước đây phóng ×8 (≈ 18 m, cao hơn nhà; dải nước trên cột lệch ×8 so với mặt nước 3D) — bỏ 12/11/2026.
 *   Thấy rõ ở zoom ≥ 21 (maxZoom 23); ở xa thì vị trí tháp do lớp chấm trạm (scn-tw / marker IoT) chỉ ra.
 * - Ma trận mỗi bản vẽ tính bằng số thực 64 bit trong JS (gốc mercator gộp vào ma trận như waves.js) → không rung float32.
 * - Dải nước trong suốt quanh cột ở mức m (m) của mốc đang xem, màu = màu cấp cảnh báo, alpha 0,55.
 * - Lớp ẩn (visibility none) → MapLibre không gọi render, không tốn gì.
 */
(function () {
  'use strict';
  var SCALE = 1, BAND_A = 0.55, PICK_PX = 18;
  var VS = [
    'uniform mat4 u_matrix; uniform float u_ysc;',
    'attribute vec3 a_pos; attribute vec2 a_uv; attribute vec3 a_nrm;',
    'varying vec2 v_uv; varying vec3 v_n;',
    'void main(){ v_uv = a_uv; v_n = a_nrm; vec3 p = a_pos; p.y *= u_ysc; gl_Position = u_matrix * vec4(p, 1.0); }'
  ].join('\n');
  var FS = [
    'precision mediump float;',
    'varying vec2 v_uv; varying vec3 v_n;',
    'uniform sampler2D u_tex; uniform vec4 u_col; uniform float u_band;',
    'void main(){',
    '  if (u_band > 0.5) { gl_FragColor = vec4(u_col.rgb * u_col.a, u_col.a); return; }',
    '  vec3 L = normalize(vec3(-0.4, 0.8, 0.45));',
    '  float l = 0.55 + 0.45 * max(dot(normalize(v_n), L), 0.0);',
    '  vec4 c = texture2D(u_tex, vec2(v_uv.x, 1.0 - v_uv.y));',
    '  gl_FragColor = vec4(c.rgb * l, 1.0);',
    '}'
  ].join('\n');

  /* hộp đơn vị cho dải nước: y 0..1 (nhân u_ysc = mực nước), rộng hơn cột 0,26 m một chút */
  function bandBox() {
    var w = 0.17, P = [], N = [], U = [];
    var faces = [
      [[-w, 0, w], [w, 0, w], [w, 1, w], [-w, 1, w], [0, 0, 1]], [[w, 0, -w], [-w, 0, -w], [-w, 1, -w], [w, 1, -w], [0, 0, -1]],
      [[w, 0, w], [w, 0, -w], [w, 1, -w], [w, 1, w], [1, 0, 0]], [[-w, 0, -w], [-w, 0, w], [-w, 1, w], [-w, 1, -w], [-1, 0, 0]],
      [[-w, 1, w], [w, 1, w], [w, 1, -w], [-w, 1, -w], [0, 1, 0]]
    ];
    faces.forEach(function (f) { [0, 1, 2, 0, 2, 3].forEach(function (i) { P.push.apply(P, f[i]); N.push.apply(N, f[4]); U.push(0, 0); }); });
    return { pos: P, nrm: N, uv: U };
  }
  function rgb(hex) { var v = parseInt(hex.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; }
  /* P (ma trận chiếu, cột trước) × mô hình (đặt tại x0,y0 mercator, Y lên → Z bản đồ, phóng s) — số thực 64 bit */
  function mvp(P, x0, y0, s) {
    var Mo = [s, 0, 0, 0, 0, 0, s, 0, 0, s, 0, 0, x0, y0, 0, 1], out = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var v = 0; for (var k = 0; k < 4; k++) v += P[k * 4 + r] * Mo[c * 4 + k];
      out[c * 4 + r] = v;
    }
    return out;
  }

  var G = {
    count: 0, frames: 0, texReady: false, levels: {}, inst: [], layer: null, map: null,
    /* cấp cảnh báo của một số đo (giống iot.js lvOf) */
    lvOf: function (s, v) {
      if (s.role === 'boundary') { var bd = FT.CENTERS[s.c].bd; return v >= bd[2] ? 3 : v >= bd[1] ? 2 : v >= bd[0] ? 1 : 0; }
      return v >= 0.3 ? 3 : v >= 0.15 ? 2 : v >= 0.05 ? 1 : 0;
    },
    /* mức từ kết quả mô hình: tháp biên = mực nước kênh tại mốc; tháp báo ngập = độ sâu ô chứa tháp */
    levelsFrom: function (key, step) {
      var out = {};
      G.inst.forEach(function (it) {
        var s = it.s, r = FT.Flood3D.result(key, s.c); if (!r) return;
        var R = r.run[Math.max(0, Math.min(12, step | 0))], C = FT.model.CEN[s.c];
        var ix = Math.floor((s.lnglat[0] - C.bb[0]) / C.dx), iy = Math.floor((s.lnglat[1] - C.bb[1]) / C.dy);
        var m = s.role === 'boundary' ? R.canal : (ix >= 0 && iy >= 0 && ix < C.nx && iy < C.ny ? R.d[iy * C.nx + ix] : 0);
        m = Math.max(0, m || 0);
        out[s.id] = { m: m, lv: G.lvOf(s, m) };
      });
      return out;
    },
    /* số đo mới nhất của trạm (mục IoT) */
    levelsLatest: function () {
      var out = {};
      G.inst.forEach(function (it) { var s = it.s; out[s.id] = { m: Math.max(0, s.now || 0), lv: s.lv < 0 ? 'x' : s.lv }; });
      return out;
    },
    setLevels: function (lv) { G.levels = lv || {}; if (G.map) G.map.triggerRepaint(); },
    setVisible: function (on) {
      var m = G.map; if (m && m.getLayer('gauge3d')) m.setLayoutProperty('gauge3d', 'visibility', on ? 'visible' : 'none');
    },
    visible: function () { var m = G.map; return !!(m && m.getLayer('gauge3d') && m.getLayoutProperty('gauge3d', 'visibility') !== 'none'); },
    /* trạm dưới con trỏ: khoảng cách màn hình tới chân cột ≤ 18 px; chỉ khi lớp đang hiện */
    pick: function (pt) {
      var m = G.map; if (!m || !G.visible()) return null;
      var best = null, bd = PICK_PX;
      G.inst.forEach(function (it) {
        if (it.s.c !== FT.settings.center) return;
        var p = m.project(it.s.lnglat), d = Math.hypot(p.x - pt.x, p.y - pt.y);
        if (d <= bd) { bd = d; best = it.s.id; }
      });
      return best;
    },
    attach: function (map) {
      if (G.layer) return;
      var D = window.FT_GAUGE; if (!D) return;
      G.map = map;
      G.inst = FT.data.stations.filter(function (s) { return s.kind === 'tower'; }).map(function (s) { return { s: s }; });
      G.count = G.inst.length;
      G.layer = {
        id: 'gauge3d', type: 'custom', renderingMode: '3d',
        onAdd: function (m, gl) {
          var sh = function (type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
          var p = (this.prog = gl.createProgram());
          gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
          this.loc = { pos: gl.getAttribLocation(p, 'a_pos'), uv: gl.getAttribLocation(p, 'a_uv'), nrm: gl.getAttribLocation(p, 'a_nrm'),
            m: gl.getUniformLocation(p, 'u_matrix'), ysc: gl.getUniformLocation(p, 'u_ysc'), tex: gl.getUniformLocation(p, 'u_tex'),
            col: gl.getUniformLocation(p, 'u_col'), band: gl.getUniformLocation(p, 'u_band') };
          var buf = function (arr) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
          this.model = { pos: buf(D.pos), uv: buf(D.uv), nrm: buf(D.nrm), n: D.pos.length / 3 };
          var B = bandBox();
          this.band = { pos: buf(B.pos), uv: buf(B.uv), nrm: buf(B.nrm), n: B.pos.length / 3 };
          var self = this, left = 0;
          this.tex = {};
          D.parts.forEach(function (pt) {
            var src = D.tex[pt.mtl]; if (!src || self.tex[pt.mtl]) return;
            var t = (self.tex[pt.mtl] = gl.createTexture()); left++;
            var img = new Image();
            img.onload = function () {
              gl.bindTexture(gl.TEXTURE_2D, t);
              gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              if (--left === 0) G.texReady = true;
              m.triggerRepaint();
            };
            img.src = src;
          });
        },
        bind: function (gl, B) {
          var L = this.loc;
          gl.bindBuffer(gl.ARRAY_BUFFER, B.pos); gl.enableVertexAttribArray(L.pos); gl.vertexAttribPointer(L.pos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, B.uv); gl.enableVertexAttribArray(L.uv); gl.vertexAttribPointer(L.uv, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, B.nrm); gl.enableVertexAttribArray(L.nrm); gl.vertexAttribPointer(L.nrm, 3, gl.FLOAT, false, 0, 0);
        },
        render: function (gl, matrix) {
          if (!G.texReady) return;
          var L = this.loc, P = Array.prototype.slice.call(matrix), c = FT.settings.center, self = this;
          gl.useProgram(this.prog);
          gl.activeTexture(gl.TEXTURE0); gl.uniform1i(L.tex, 0);
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
          var list = G.inst.filter(function (it) { return it.s.c === c; });
          /* 1) cột đặc */
          gl.depthMask(true); gl.disable(gl.BLEND);
          gl.uniform1f(L.band, 0); gl.uniform1f(L.ysc, 1);
          this.bind(gl, this.model);
          list.forEach(function (it) {
            if (!it.mc) { it.mc = maplibregl.MercatorCoordinate.fromLngLat(it.s.lnglat, 0); it.u = it.mc.meterInMercatorCoordinateUnits() * SCALE; }
            gl.uniformMatrix4fv(L.m, false, mvp(P, it.mc.x, it.mc.y, it.u));
            FT_GAUGE.parts.forEach(function (pt) { gl.bindTexture(gl.TEXTURE_2D, self.tex[pt.mtl]); gl.drawArrays(gl.TRIANGLES, pt.first, pt.count); });
          });
          /* 2) dải nước trong suốt */
          gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.uniform1f(L.band, 1);
          this.bind(gl, this.band);
          list.forEach(function (it) {
            var lv = G.levels[it.s.id]; if (!lv || !(lv.m > 0.004)) return;
            var L0 = FT.LV[lv.lv] || null, col = rgb(lv.lv === 'x' || !L0 ? '#8A94A0' : L0.c);
            gl.uniform1f(L.ysc, Math.min(lv.m, FT_GAUGE.h));
            gl.uniform4f(L.col, col[0], col[1], col[2], BAND_A);
            gl.uniformMatrix4fv(L.m, false, mvp(P, it.mc.x, it.mc.y, it.u));
            gl.drawArrays(gl.TRIANGLES, 0, self.band.n);
          });
          gl.depthMask(true);
          G.frames++;
        }
      };
      FT.onMap(function (m) { if (!m.getLayer('gauge3d')) { m.addLayer(G.layer); m.setLayoutProperty('gauge3d', 'visibility', 'none'); } });
    }
  };
  FT.Gauge3D = G;
})();
