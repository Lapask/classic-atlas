function bakeGlow() {
  glow.timer = 0;
  const town = opts.glow === 'town';
  const on = maps.filter(shown), pad = 2400, R = 780;
  const x0 = Math.min(...on.map((m) => m.x)) - pad, y0 = Math.min(...on.map((m) => m.y)) - pad;
  const w = Math.max(...on.map((m) => m.x + m.w)) + pad - x0, h = Math.max(...on.map((m) => m.y + m.h)) + pad - y0;
  const c = document.createElement('canvas'), k = 2048 / Math.max(w, h), far = 8192;
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d'), paths = new Map(); // color -> its maps
  for (const m of on) { const col = town ? townById.get(returnTown(m))?.color : '#ecac42'; if (col) (paths.get(col) ?? paths.set(col, new Path2D()).get(col)).rect((m.x - x0) * k - far, (m.y - y0) * k, m.w * k, m.h * k); }
  g.shadowOffsetX = far; g.fillStyle = '#000'; // the maps themselves are off the picture, only their glow lands on it
  for (const [size, a] of [[2.2, 0.38], [0.8, 0.3]]) for (const [col, path] of paths) { g.shadowBlur = R * size * k; g.shadowColor = col + Math.round(a * 255).toString(16).padStart(2, '0'); g.fill(path); }
  createImageBitmap(c, { premultiplyAlpha: 'premultiply' }).then((bmp) => {
    if (glow.tex) gl.deleteTexture(glow.tex);
    glow.tex = makeTexture(bmp, true); glow.box = [x0, y0, w, h]; bmp.close?.(); invalidate();
  }).catch((e) => console.warn('glow not made:', e)).finally(() => { glow.ready = true; });
}
function drawGlow() {
  if (opts.glow === 'none') { glow.ready = true; return; }
  let key = 0;
  for (let i = 0; i < maps.length; i++) if (shown(maps[i])) key += (maps[i].x * 3 + maps[i].y * 7 + 1 + (opts.glow === 'town' ? (TOWNS.indexOf(townById.get(returnTown(maps[i]))) + 2) * 1e6 : 0)) * (i + 1);
  if (key !== glow.key) { glow.key = key; clearTimeout(glow.timer); if (!glow.tex) bakeGlow(); else glow.timer = setTimeout(bakeGlow, 250); }
  if (!glow.tex) return;
  const [x, y] = toScreen(glow.box[0], glow.box[1]);
  draws.push({ tex: glow.tex, d: [x, y, glow.box[2] * cam.s, glow.box[3] * cam.s], s: [0, 0, 1, 1], a: 1 });
}
let dirty = false;
function invalidate() {
  if (!dirty) { dirty = true; requestAnimationFrame(frame); }
}

let lastFrameAt = 0;
const draws = [];

// Past 1.4% zoom the backdrop gets a Gaussian blur that grows with the zoom, so its big pixels don't
// compete with the maps. It is drawn small into a texture, blurred across then down, and stretched back.
const BLUR_FROM = 0.014, BLUR_FULL = 0.1;
const blur = { prog: null, u: null, t: [] };
function blurSigma(s) { // in CSS px
  if (s <= BLUR_FROM) return 0;
  return Math.min(140, ISLANDS[2] / 502 * s * 0.75 * Math.min(1, Math.log(s / BLUR_FROM) / Math.log(BLUR_FULL / BLUR_FROM)));
}
function blurTargets(w, h) {
  if (blur.t.length && blur.t[0].w === w && blur.t[0].h === h) return blur.t;
  for (const o of blur.t) { gl.deleteFramebuffer(o.fb); gl.deleteTexture(o.tex); }
  return (blur.t = [0, 1].map(() => {
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }));
}
function blurProgram() {
  if (blur.prog) return;
  const p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, `#version 300 es
    in vec2 a; out vec2 vUv; void main() { gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0); vUv = a; }`));
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; uniform float uSigma; out vec4 o;
    void main() {
      vec4 c = texture(uTex, vUv); float n = 1.0;
      for (int k = 0; k < 5; k++) { float i = float(k) * 2.0 + 1.0, a = exp(-0.5 * i * i / (uSigma * uSigma)), b = exp(-0.5 * (i + 1.0) * (i + 1.0) / (uSigma * uSigma)), w = a + b; if (w < 1e-5) break; float at = i + b / w; c += w * (texture(uTex, vUv + uStep * at) + texture(uTex, vUv - uStep * at)); n += 2.0 * w; }
      o = c / n;
    }`));
  gl.bindAttribLocation(p, aLoc, 'a');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) fail(gl.getProgramInfoLog(p));
  blur.prog = p; blur.u = Object.fromEntries(['uTex', 'uStep', 'uSigma'].map((n) => [n, gl.getUniformLocation(p, n)]));
}
// Blurs the first n draws and puts the result over them, fading in where the blur starts.
function drawBlurred(n, sigma) {
  let d = 1; while (sigma / d > 3) d *= 2;
  const w = Math.max(2, Math.ceil(vw / d)), h = Math.max(2, Math.ceil(vh / d));
  blurProgram();
  const [A, B] = blurTargets(w, h);
  gl.viewport(0, 0, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); gl.clear(gl.COLOR_BUFFER_BIT);
  for (let i = 0; i < n; i++) putQuad(draws[i]);
  gl.useProgram(blur.prog); gl.disable(gl.BLEND);
  gl.uniform1i(blur.u.uTex, 0); gl.uniform1f(blur.u.uSigma, Math.max(0.3, sigma / d));
  for (const [from, to, x, y] of [[A, B, 1 / w, 0], [B, A, 0, 1 / h]]) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.bindTexture(gl.TEXTURE_2D, from.tex);
    gl.uniform2f(blur.u.uStep, x, y); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); gl.useProgram(prog);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  putQuad({ tex: A.tex, d: [0, 0, vw, vh], s: [0, 1, 1, -1], a: Math.min(1, sigma / 1.5) });
}
// Featured maps' circles, behind every picture: a soft dark disc with a thin gold ring.
let discP = null; // null: not made yet; false: this browser couldn't make it
function discProgram() {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, `#version 300 es
        in vec2 a; uniform vec3 uC; uniform vec2 uView; out vec2 vP; void main() { vP = (a * 2.0 - 1.0) * (uC.z + 4.0); gl_Position = vec4((uC.xy + vP) / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0); }`], [gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float; in vec2 vP; uniform vec3 uC; uniform float uDpr, uW, uA; out vec4 o;
        vec4 over(vec4 a, vec4 b) { return a + b * (1.0 - a.a); }
        float band(float d, float w) { return clamp((w * 0.5 - abs(d)) * uDpr + 0.5, 0.0, 1.0); }
        void main() { float d = length(vP), t = clamp((d / uC.z - 0.35) / 0.65, 0.0, 1.0); float g = t < 0.8 ? mix(0.10, 0.05, t / 0.8) : mix(0.05, 0.0, (t - 0.8) / 0.2);
          float ins = clamp((uC.z - d) * uDpr + 0.5, 0.0, 1.0); vec3 gold = vec3(240.0, 193.0, 74.0) / 255.0;
          vec4 c = over(vec4(gold, 1.0) * g * ins, vec4(vec3(14.0, 11.0, 8.0) / 255.0, 1.0) * 0.55 * ins);
          c = over(vec4(vec3(20.0, 12.0, 5.0) / 255.0, 1.0) * 0.6 * band(d - uC.z, uW + 2.0) * uA, c); c = over(vec4(gold, 1.0) * 0.7 * band(d - uC.z, uW) * uA, c); o = c; }`]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.bindAttribLocation(p, aLoc, 'a'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('circles drawn the slow way:', gl.getProgramInfoLog(p)); return false; }
  return { p, u: Object.fromEntries(['uC', 'uView', 'uDpr', 'uW', 'uA'].map((n) => [n, gl.getUniformLocation(p, n)])) };
}
function drawDiscs() {
  if (discP === null) discP = discProgram();
  if (!discP) return; // drawOverlay draws them instead
  for (const m of featured) {
    const [sx, sy] = toScreen(m.x + m.w / 2, m.y + m.h / 2), r = m.padR * cam.s;
    if (r < 3 || sx + r < 0 || sy + r < 0 || sx - r > vw || sy - r > vh) continue;
    gl.useProgram(discP.p); const u = discP.u; gl.uniform3f(u.uC, sx, sy, r); gl.uniform2f(u.uView, vw, vh); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uW, Math.max(1, Math.min(2, r / 120))); gl.uniform1f(u.uA, route && !route.index.has(m) ? 0.35 : 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.useProgram(prog);
}
function putQuad(q) {
  if (q.tint) gl.uniform4fv(U.uTint, q.tint);
  else { gl.uniform4f(U.uTint, 0, 0, 0, 0); gl.bindTexture(gl.TEXTURE_2D, q.tex); gl.uniform4fv(U.uSrc, q.s); }
  gl.uniform4fv(U.uDst, q.d);
  gl.uniform1f(U.uAlpha, q.a);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
let backDraws = 0; // how many of the draws are the backdrop

function paint() {
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.clearColor(...(opts.bg === 'solid' ? bgFill : [0.055, 0.047, 0.039]), 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(U.uView, vw, vh);
  const sigma = backDraws && opts.bgBlur ? blurSigma(cam.s) : 0;
  for (let i = 0; i < draws.length; i++) {
    if (i === backDraws && sigma > 0.05) drawBlurred(backDraws, sigma);
    if (i === backDraws) drawDiscs();
    putQuad(draws[i]);
  }
  if (backDraws === draws.length) drawDiscs();
  if (backDraws === draws.length && sigma > 0.05) drawBlurred(backDraws, sigma);
  if (opts.blurBg) blurBackgrounds();
  drawFloors();
  drawLife();
}

function frame(now) {
  dirty = false;
  if (vw < 1 || vh < 1) return; // pane hidden or collapsed: nothing to draw
  const t0 = performance.now();
  frameNo++;
  if (stepFlight(now)) invalidate();
  stepInertia(now);
  uploadSome(now);

  const [vx0, vy0] = toWorld(0, 0), [vx1, vy1] = toWorld(vw, vh);
  const mx = (vx1 - vx0) * PREFETCH, my = (vy1 - vy0) * PREFETCH;
  const visible = query(vx0 - mx, vy0 - my, vx1 + mx, vy1 + my);
  wanted = [];
  draws.length = 0;
  lifeOn = [];
  stats.drawn = stats.fallback = 0;
  stats.maps = 0;
  let animating = false;
  if (!boot.done) { boot.missing = 0; boot.seen = []; }

  drawBackdrop();
  const nBack = backDraws = draws.length;
  drawGlow();
  mapDraws = draws.length;

  for (const m of visible) {
    const [sx, sy] = toScreen(m.x, m.y);
    const sw = m.w * cam.s, sh = m.h * cam.s;
    m.onScreen = sx < vw && sy < vh && sx + sw > 0 && sy + sh > 0;
    if (!m.onScreen) continue;
    stats.maps++;
    if (!boot.done) boot.seen.push(m);
    if (m.img) lifeOn.push([m, sx, sy, sw, sh]);
    if (opts.skeleton) draws.push({ tint: [0.085, 0.075, 0.063, 1], d: [sx, sy, sw, sh], a: 1 });
    else if (m.thumb && sheets[m.thumb[0]]) {
      const [si, tx, ty, tw, th] = m.thumb;
      draws.push({ tex: sheets[si], d: [sx, sy, sw, sh], s: [tx / M.sheet, ty / M.sheet, tw / M.sheet, th / M.sheet], a: 1 });
    } else {
      draws.push({ tint: [0.13, 0.15, 0.18, 1], d: [sx, sy, sw, sh], a: 1 });
    }
  }
  const nThumbs = draws.length - nBack;

  // Pass 2: tiles at the level matching screen density; coarser cached tiles stand in while loading.
  const fallbacks = [], exact = [];
  for (const m of visible) {
    if (!m.img || opts.skeleton) continue;
    const devPerImgPx = cam.s * dpr * (m.w / m.iw);              // device pixels per image pixel
    const thumbLong = m.thumb ? Math.max(m.thumb[3], m.thumb[4]) : 0;
    if (Math.max(m.iw, m.ih) * devPerImgPx <= thumbLong * 1.15) continue; // the thumbnail is sharp enough
    const z = Math.max(0, Math.min(m.zmax, Math.floor(Math.log2(1 / devPerImgPx))));
    const f = 2 ** z, T = M.tile;
    const lw = Math.ceil(m.iw / f), lh = Math.ceil(m.ih / f);
    const k = m.iw / m.w;                                          // image px per world unit
    // Part of this map inside the (prefetch-expanded) view, in level-z pixels.
    const ix0 = Math.max(0, ((vx0 - mx) - m.x) * k / f), iy0 = Math.max(0, ((vy0 - my) - m.y) * k / f);
    const ix1 = Math.min(lw, ((vx1 + mx) - m.x) * k / f), iy1 = Math.min(lh, ((vy1 + my) - m.y) * k / f);
    if (ix1 <= ix0 || iy1 <= iy0) continue;
    for (let ty = Math.floor(iy0 / T); ty <= Math.floor((iy1 - 1e-6) / T); ty++) {
      for (let tx = Math.floor(ix0 / T); tx <= Math.floor((ix1 - 1e-6) / T); tx++) {
        const px0 = tx * T, py0 = ty * T, pw = Math.min(T, lw - px0), ph = Math.min(T, lh - py0);
        const wx = m.x + (px0 * f) / k, wy = m.y + (py0 * f) / k, ww = (pw * f) / k, wh = (ph * f) / k;
        const [sx, sy] = toScreen(wx, wy);
        const d = [sx, sy, ww * cam.s, wh * cam.s];
        const onScreen = sx < vw && sy < vh && sx + d[2] > 0 && sy + d[3] > 0;
        const key = tileKey(m, z, tx, ty);
        const e = cache.get(key);
        if (e) {
          e.used = frameNo;
          if (!onScreen) continue;
          const a = Math.min(1, (now - e.born) / FADE_MS);
          if (a < 1) animating = true;
          exact.push({ tex: e.tex, d, s: [0, 0, 1, 1], a });
          if (a >= 1) continue; // fully faded in: no need for a stand-in underneath
        } else {
          const cx = sx + d[2] / 2 - vw / 2, cy = sy + d[3] / 2 - vh / 2;
          request(key, (onScreen ? 0 : 1e7) + cx * cx + cy * cy);
          if (!onScreen) continue;
          boot.missing++;
        }
        // Stand-in: the nearest coarser level already in memory, cropped to this tile.
        for (let zz = z + 1; zz <= m.zmax; zz++) {
          const r = 2 ** (zz - z);
          const ptx = Math.floor(tx / r), pty = Math.floor(ty / r);
          const pe = cache.get(tileKey(m, zz, ptx, pty));
          if (!pe) continue;
          pe.used = frameNo;
          const ox = (px0 / r - ptx * T) / pe.w, oy = (py0 / r - pty * T) / pe.h;
          fallbacks.push({ tex: pe.tex, d, s: [ox, oy, pw / r / pe.w, ph / r / pe.h], a: 1 });
          break;
        }
      }
    }
  }
  stats.fallback = fallbacks.length;
  stats.drawn = exact.length;
  draws.push(...fallbacks, ...exact);

  paint();
  stats.draws = draws.length;
  stats.thumbs = nThumbs;

  drawOverlay(visible);
  drawNpcPin();
  updateMobSummary();
  pump(now);
  evict();

  stats.cpu = stats.cpu * 0.9 + (performance.now() - t0) * 0.1;
  if (lastFrameAt && now - lastFrameAt > 1 && now - lastFrameAt < 100) stats.fps = stats.fps * 0.9 + (1000 / (now - lastFrameAt)) * 0.1;
  lastFrameAt = now;
  boot.animating = animating; boot.frames++;
  if (animating || flight || inertiaActive) invalidate();
  drawHud();
  saveHashSoon();
}
