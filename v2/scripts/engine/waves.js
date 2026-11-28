/* FloodTwin 3D · mặt nước sóng động bằng WebGL (MapLibre custom layer, renderingMode '3d')
 * - Dùng chung bộ đệm độ sâu với các lớp fill-extrusion: nhà đứng trước che nước, mặt nước cắt ngang tường.
 * - Mỗi ô ~20 m là một tấm ở độ cao d_t × k (+2 cm). Sóng tạo trong fragment shader bằng tổng các sóng sin
 *   theo tọa độ mét (liền mạch giữa các ô), tính pháp tuyến → khuếch tán + phản chiếu.
 * - Đổi mốc t hoặc k: chỉ cập nhật bộ đệm đỉnh (bufferSubData), không dựng lại nguồn MapLibre.
 */
(function () {
  'use strict';
  var VS = [
    'uniform mat4 u_matrix;',
    'attribute vec3 a_pos;',      /* mercator x, y, z */
    'attribute vec3 a_w;',        /* mét x, y (gốc khung) + độ sâu */
    'varying vec3 v_w;',
    'void main(){ v_w = a_w; gl_Position = u_matrix * vec4(a_pos, 1.0); }'
  ].join('\n');
  var FS = [
    'precision highp float;',
    'varying vec3 v_w;',
    'uniform float u_time; uniform float u_amp; uniform float u_alpha;',
    'uniform vec3 u_shallow; uniform vec3 u_deep;',
    /* 3 sóng phẳng, đạo hàm giải tích → rẻ: 3 sin + 3 cos mỗi điểm ảnh */
    'vec3 wave(vec2 p, vec2 k, float w, float a, float t){ float ph = dot(p, k) + t*w; return vec3(a*sin(ph), a*cos(ph)*k); }',
    'void main(){',
    '  float d = v_w.z;',
    '  if (d < 0.1) discard;',
    '  vec2 p = v_w.xy;',
    '  vec3 g = wave(p, vec2(0.11, 0.02), 0.9, 0.5, u_time) + wave(p, vec2(-0.03, 0.09), -0.75, 0.45, u_time) + wave(p, vec2(0.19, 0.19), 1.4, 0.25, u_time);',
    '  vec3 n = normalize(vec3(-g.y*u_amp, -g.z*u_amp, 1.0));',
    '  vec3 L = normalize(vec3(-0.35, 0.45, 0.82));',
    '  vec3 V = normalize(vec3(0.15, -0.55, 0.82));',
    '  float diff = clamp(dot(n, L), 0.0, 1.0);',
    '  float spec = pow(clamp(dot(reflect(-L, n), V), 0.0, 1.0), 24.0);',
    '  float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);',
    '  vec3 base = mix(u_shallow, u_deep, smoothstep(0.1, 1.0, d));',
    '  vec3 col = base * (0.62 + 0.45*diff) + vec3(0.85, 0.93, 1.0) * (spec*0.32 + fres*0.10);',
    '  gl_FragColor = vec4(col * u_alpha, u_alpha);',   /* premultiplied alpha như MapLibre */
    '}'
  ].join('\n');

  function hex(c) { var v = parseInt(c.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; }

  function WaveLayer(opt) {
    this.id = opt.id || 'song'; this.type = 'custom'; this.renderingMode = '3d';
    this.animate = opt.animate !== false; this.alpha = opt.alpha || 0.8; this.amp = opt.amp || 3.0; this.fps = opt.fps || 10; this.minZoom = opt.minZoom || 15.5;
    this.shallow = hex(opt.shallow || '#1C6EA4'); this.deep = hex(opt.deep || '#0B2A40');
    this.cells = []; this.t = 12; this.k = 1; this.n = 0; this.visible = true; this.t0 = performance.now();
  }
  WaveLayer.prototype.onAdd = function (map, gl) {
    this.map = map; this.gl = gl;
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    var p = (this.prog = gl.createProgram());
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    this.loc = { pos: gl.getAttribLocation(p, 'a_pos'), w: gl.getAttribLocation(p, 'a_w'), m: gl.getUniformLocation(p, 'u_matrix'),
      time: gl.getUniformLocation(p, 'u_time'), amp: gl.getUniformLocation(p, 'u_amp'), alpha: gl.getUniformLocation(p, 'u_alpha'),
      sh: gl.getUniformLocation(p, 'u_shallow'), dp: gl.getUniformLocation(p, 'u_deep') };
    this.vbo = gl.createBuffer(); this.ibo = gl.createBuffer();
    this.upload(true);
  };
  /* cells: [{ ring:[[lng,lat]x4], d:[13 giá trị] }] */
  WaveLayer.prototype.setCells = function (cells) { this.cells = cells; this.upload(true); };
  WaveLayer.prototype.setTK = function (t, k) { this.t = t; this.k = k; this.upload(false); };
  WaveLayer.prototype.upload = function (full) {
    var gl = this.gl; if (!gl) return;
    var C = this.cells, n = C.length;
    if (full) {
      /* mercator x,y cố định cho từng đỉnh; tọa độ mét theo gốc chung để sóng liền mạch */
      this.mx = new Float64Array(n * 8); this.wm = new Float32Array(n * 8); this.zs = new Float64Array(n);
      var o = (this.origin = maplibregl.MercatorCoordinate.fromLngLat([105.4, 9.2], 0)), mpu = o.meterInMercatorCoordinateUnits();
      for (var i = 0; i < n; i++) for (var v = 0; v < 4; v++) {
        var m = maplibregl.MercatorCoordinate.fromLngLat(C[i].ring[v], 0);
        this.mx[i * 8 + v * 2] = m.x - o.x; this.mx[i * 8 + v * 2 + 1] = m.y - o.y; /* tương đối gốc để đủ chính xác float32 */
        this.wm[i * 8 + v * 2] = (m.x - o.x) / mpu; this.wm[i * 8 + v * 2 + 1] = -(m.y - o.y) / mpu;
        if (v === 0) this.zs[i] = m.meterInMercatorCoordinateUnits();
      }
      var idx = new Uint32Array(n * 6);
      for (var q = 0; q < n; q++) { var b = q * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], q * 6); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      this.data = new Float32Array(n * 4 * 6);
    }
    var a = this.data, t = this.t, k = this.k;
    for (var c = 0; c < n; c++) {
      var d = C[c].d[t] || 0, z = (d * k) * this.zs[c];
      for (var w = 0; w < 4; w++) {
        var j = (c * 4 + w) * 6;
        a[j] = this.mx[c * 8 + w * 2]; a[j + 1] = this.mx[c * 8 + w * 2 + 1]; a[j + 2] = z;
        a[j + 3] = this.wm[c * 8 + w * 2]; a[j + 4] = this.wm[c * 8 + w * 2 + 1]; a[j + 5] = d;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW);
    this.n = n * 6;
    if (this.map) this.map.triggerRepaint();
  };
  WaveLayer.prototype.render = function (gl, matrix) {
    if (!this.visible || !this.n) return;
    if (!gl.getExtension('OES_element_index_uint') && !(window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext)) return;
    gl.useProgram(this.prog);
    var o = this.origin, M = Array.prototype.slice.call(matrix);
    for (var r = 0; r < 4; r++) M[12 + r] = matrix[r] * o.x + matrix[4 + r] * o.y + matrix[12 + r];
    gl.uniformMatrix4fv(this.loc.m, false, new Float32Array(M));
    gl.uniform1f(this.loc.time, this.animate ? (performance.now() - this.t0) / 1000 : 0);
    if (!this.timer && this.animate) this.tick();
    gl.uniform1f(this.loc.amp, this.amp); gl.uniform1f(this.loc.alpha, this.alpha);
    gl.uniform3fv(this.loc.sh, this.shallow); gl.uniform3fv(this.loc.dp, this.deep);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(this.loc.pos); gl.vertexAttribPointer(this.loc.pos, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(this.loc.w); gl.vertexAttribPointer(this.loc.w, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_INT, 0);
    gl.depthMask(true);
  };
  /* Nhịp vẽ thấp: chỉ yêu cầu vẽ lại ~fps lần/giây, khi lớp đang hiện, tab đang mở và đủ gần để thấy sóng.
     Mỗi lần vẽ lại MapLibre phải vẽ cả cảnh (36k nhà), nên đây là chỗ tiết kiệm chính. */
  WaveLayer.prototype.tick = function () {
    var self = this; clearInterval(this.timer); this.timer = null;
    if (!this.animate) return;
    this.timer = setInterval(function () {
      if (!self.map || !self.visible || document.hidden || self.map.getZoom() < self.minZoom) return;
      self.map.triggerRepaint();
    }, 1000 / this.fps);
  };
  WaveLayer.prototype.setAnimate = function (on) { this.animate = on; this.tick(); if (this.map) this.map.triggerRepaint(); };
  WaveLayer.prototype.setFps = function (f) { this.fps = f; this.tick(); };
  WaveLayer.prototype.onRemove = function () { clearInterval(this.timer); this.timer = null; };
  WaveLayer.prototype.setVisible = function (on) { this.visible = on; if (this.map) this.map.triggerRepaint(); };
  window.FTWaveLayer = WaveLayer;
})();
