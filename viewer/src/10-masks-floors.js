// Softens the scenery in map pictures. mask/<id>.webp is white where platforms and objects are; the
// rest is blurred at low resolution, with platforms left out so they don't smear into it.
let mapDraws = 0, bgGl = null;
const masks = new Map(); // id -> texture | 'loading' | null
const SCENE_FADE = [110, 260]; // map widths on screen over which it fades in
function maskFor(m) {
  const t = masks.get(m.id);
  if (t !== undefined) { if (t && t !== 'loading') { masks.delete(m.id); masks.set(m.id, t); return t; } return null; }
  masks.set(m.id, 'loading');
  grab(`mask/${m.id}.webp`).then((b) => createImageBitmap(b)).then((bmp) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, bmp); bmp.close?.();
    for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    gl.generateMipmap(gl.TEXTURE_2D);
    masks.set(m.id, tex);
    for (const [id, o] of masks) { if (masks.size <= 120) break; if (o && o !== 'loading' && o !== tex) { gl.deleteTexture(o); masks.delete(id); } }
    invalidate();
  }).catch(() => masks.set(m.id, null));
  return null;
}
function bgProgram(fs, names) {
  const p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, `#version 300 es
    in vec2 a; uniform vec4 uDst; uniform vec2 uView; out vec2 vUv;
    void main() { vUv = a; gl_Position = vec4((uDst.xy + a * uDst.zw) / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0); }`));
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBlur; uniform vec2 uStep, uPx; uniform float uA, uS;' + fs));
  gl.bindAttribLocation(p, aLoc, 'a'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: Object.fromEntries(['uDst', 'uView', 'uTex', 'uBlur', 'uStep', 'uPx', 'uA', 'uS'].map((n) => [n, gl.getUniformLocation(p, n)])) };
}
function bgTargets(w, h) {
  if (bgGl.w === w && bgGl.h === h) return;
  for (const t of bgGl.t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
  bgGl.w = w; bgGl.h = h;
  bgGl.t = [0, 1].map(() => {
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb };
  });
}
function blurBackgrounds() {
  const on = [];
  for (const [m, sx, sy, sw, sh] of lifeOn) if (sw > SCENE_FADE[0]) { const t = maskFor(m); if (t) on.push([t, sx, sy, sw, sh]); }
  if (!on.length) return;
  bgGl ??= { w: 0, h: 0, t: [],
    cut: bgProgram('void main() { o = vec4(texture(uTex, vUv).r); }'),
    soft: bgProgram('void main() { vec2 q = gl_FragCoord.xy * uPx; vec4 c = vec4(0.0); float n = 0.0; for (int i = -20; i <= 20; i++) { float w = exp(-0.5 * float(i * i) / (uS * uS)); c += texture(uTex, q + uStep * float(i)) * w; n += w; } o = c / n; }'),
    put: bgProgram('void main() { vec4 c = texture(uBlur, gl_FragCoord.xy * uPx); float a = smoothstep(0.75, 0.15, texture(uTex, vUv).r) * uA * smoothstep(0.02, 0.1, c.a); o = vec4(c.rgb / max(c.a, 0.02), 1.0) * a; }') };
  const sigma = Math.max(3, Math.min(64, cam.s * 60));
  let d = 2; while (sigma / d > 8) d *= 2;
  const w = Math.max(2, Math.ceil(vw / d)), h = Math.max(2, Math.ceil(vh / d)), { cut, soft, put } = bgGl;
  bgTargets(w, h);
  const [A, B] = bgGl.t;
  gl.viewport(0, 0, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  for (let i = mapDraws; i < draws.length; i++) putQuad(draws[i]);
  gl.useProgram(cut.p); gl.uniform1i(cut.u.uTex, 0); gl.uniform2f(cut.u.uView, vw, vh);
  gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
  for (const [t, ...r] of on) { gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform4f(cut.u.uDst, ...r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  gl.disable(gl.BLEND);
  gl.useProgram(soft.p); gl.uniform1i(soft.u.uTex, 0); gl.uniform2f(soft.u.uView, vw, vh); gl.uniform4f(soft.u.uDst, 0, 0, vw, vh); gl.uniform2f(soft.u.uPx, 1 / w, 1 / h); gl.uniform1f(soft.u.uS, Math.max(0.6, sigma / d));
  for (const [from, to, x, y] of [[A, B, 1 / w, 0], [B, A, 0, 1 / h]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform2f(soft.u.uStep, x, y); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.useProgram(put.p); gl.uniform1i(put.u.uTex, 0); gl.uniform1i(put.u.uBlur, 1); gl.uniform2f(put.u.uView, vw, vh); gl.uniform2f(put.u.uPx, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, A.tex); gl.activeTexture(gl.TEXTURE0);
  for (const [t, ...r] of on) { gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform4f(put.u.uDst, ...r); gl.uniform1f(put.u.uA, fadeIn(r[2], SCENE_FADE)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
  gl.useProgram(prog);
}
let floorGl = null; // floor lines are drawn with the maps, so mobs and NPCs stand in front of them
function drawFloors() {
  if (!opts.floors || !lifeOn.length) return;
  let on = false;
  const half = Math.max(1, Math.min(2.5, cam.s * 2.5)) / 2 * opts.floorW;
  const H = gl.drawingBufferHeight, ky = H / vh, kx = gl.drawingBufferWidth / vw;
  for (const [m, sx, sy, sw, sh] of lifeOn) {
    const ov = sw >= detailMin() && ovCache.get(m.id);
    if (!ov || ov === 'loading' || !ov.floors?.length) continue;
    if (!floorGl) {
      const p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, `#version 300 es
        in vec2 a; in vec4 iSeg; uniform vec2 uView, uOrigin; uniform float uK, uHalf; out float vD;
        void main() {
          vec2 p = uOrigin + iSeg.xy * uK, q = uOrigin + iSeg.zw * uK, d = normalize(q - p + vec2(1e-5, 0.0));
          vD = (a.y * 2.0 - 1.0) * (uHalf + 2.0);
          vec2 s = mix(p, q, a.x) + vec2(-d.y, d.x) * vD;
          gl_Position = vec4(s / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
        }`));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float; in float vD; uniform float uHalf; out vec4 o;
        void main() {
          float d = abs(vD), w = fwidth(vD) * 0.5;
          float core = 0.6 * (1.0 - smoothstep(uHalf - w, uHalf + w, d)), edge = 0.45 * (1.0 - smoothstep(uHalf + 1.0 - w, uHalf + 1.0 + w, d));
          o = vec4(0.957, 0.925, 0.875, 1.0) * core + vec4(0.078, 0.047, 0.02, 1.0) * edge * (1.0 - core);
        }`));
      gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'iSeg');
      gl.linkProgram(p);
      const va = gl.createVertexArray(); gl.bindVertexArray(va);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribDivisor(1, 1);
      floorGl = { p, va, U: Object.fromEntries(['uView', 'uOrigin', 'uK', 'uHalf'].map((n) => [n, gl.getUniformLocation(p, n)])) };
    }
    if (!on) {
      on = true;
      gl.useProgram(floorGl.p); gl.bindVertexArray(floorGl.va);
      gl.uniform2f(floorGl.U.uView, vw, vh); gl.uniform1f(floorGl.U.uK, cam.s); gl.uniform1f(floorGl.U.uHalf, half);
    }
    if (!ov.floorBuf) {
      const r = [];
      for (const pl of ov.floors) for (let i = 0; i + 3 < pl.length; i += 2) r.push(pl[i], pl[i + 1], pl[i + 2], pl[i + 3]);
      ov.floorBuf = gl.createBuffer(); ov.floorN = r.length / 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, ov.floorBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(r), gl.STATIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, ov.floorBuf); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.uniform2f(floorGl.U.uOrigin, sx, sy);
    if (opts.crop) {
      const x0 = Math.max(0, Math.round(sx * kx)), x1 = Math.round((sx + sw) * kx), y0 = Math.max(0, Math.round(H - (sy + sh) * ky)), y1 = Math.round(H - sy * ky);
      if (x1 <= x0 || y1 <= y0) continue;
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ov.floorN);
  }
  gl.disable(gl.SCISSOR_TEST);
  if (on) { gl.useProgram(prog); gl.bindVertexArray(vao); }
}
const grows = new Map(); // instance number -> 0..1, for NPCs growing under the pointer
let growAt = 0;
function stepGrow() {
  const now = performance.now(), dt = Math.min(50, now - growAt), hot = opts.grow && !touchUI ? hover?.npc?.box?.no ?? -1 : -1;
  growAt = now;
  if (hot >= 0 && !grows.has(hot)) { if (grows.size > 3) grows.delete(grows.keys().next().value); grows.set(hot, 0); }
  const out = new Float32Array(8).fill(-1);
  let i = 0, moving = false;
  for (const [no, g] of grows) {
    const to = no === hot ? 1 : 0, n = still.matches ? to : to ? Math.min(1, g + dt / 140) : Math.max(0, g - dt / 180);
    if (n !== to) moving = true;
    if (!n && !to) { grows.delete(no); continue; }
    grows.set(no, n); out[i++] = no; out[i++] = 1 + 0.16 * n * (2 - n);
  }
  if (moving) invalidate();
  return out;
}
let lifeOn = []; // [map, x, y, w, h] on screen in the last full frame
function drawLife() {
  if (!life || !lifeOn.length || cam.s <= LIFE_FADE[0]) return;
  const t = Math.min(1, (cam.s - LIFE_FADE[0]) / (LIFE_FADE[1] - LIFE_FADE[0]));
  const L = life.U, F = 4;
  gl.useProgram(life.prog); gl.bindVertexArray(life.vao); gl.bindBuffer(gl.ARRAY_BUFFER, life.buf); gl.bindTexture(gl.TEXTURE_2D, life.tex);
  gl.uniform2f(L.uView, vw, vh); gl.uniform1i(L.uTex, 0); gl.uniform2fv(L.uSize, life.size); gl.uniform1f(L.uAlpha, t);
  const hot = hover?.mob?.n ?? mobHi;
  gl.uniform1f(L.uMobs, opts.mobs ? 1 : 0); gl.uniform1f(L.uEdge, opts.edges ? 1 : 0); gl.uniform1f(L.uNpcs, opts.npcs ? 1 : 0); gl.uniform1f(L.uNpcEdge, opts.npcEdge ? 1 : 0); gl.uniform2fv(L.uGrow, stepGrow());
  gl.uniform1f(L.uHot, hot ? life.names.indexOf(hot) : -1); gl.uniform1f(L.uHotAt, hover?.mob?.sprite ? hover.mob.no : -1);
  gl.enable(gl.SCISSOR_TEST);
  const H = gl.drawingBufferHeight, ky = H / vh, kx = gl.drawingBufferWidth / vw;
  for (const [m, sx, sy, sw, sh] of lifeOn) {
    const a = life.at.get(m.id); if (!a) continue;
    const x0 = Math.max(0, Math.round(sx * kx)), x1 = Math.round((sx + sw) * kx), y0 = Math.max(0, Math.round(H - (sy + sh) * ky)), y1 = Math.round(H - sy * ky);
    if (x1 <= x0 || y1 <= y0) continue;
    gl.scissor(x0, y0, x1 - x0, y1 - y0);
    gl.uniform2f(L.uOrigin, sx, sy); gl.uniform1f(L.uK, sw / m.iw);
    const off = a[0] * LIFE_FLOATS * F, st = LIFE_FLOATS * F;
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, st, off); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, st, off + 16); gl.vertexAttribPointer(3, 3, gl.FLOAT, false, st, off + 32);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, a[1]);
  }
  gl.disable(gl.SCISSOR_TEST);
  gl.useProgram(prog); gl.bindVertexArray(vao);
}
