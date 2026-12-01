const LIFE_FADE = [0.05, 0.1];  // zoom range over which they appear
let life = null;                // { prog, vao, tex, U, at: map id -> [first, count] }
async function loadLife() {
  const [d, bmp] = await Promise.all([
    fetch(`${DATA}life.json`).then((r) => r.json()),
    grab('life.webp', `?${M.builtAt}`).then((b) => createImageBitmap(b, { premultiplyAlpha: 'premultiply' })),
  ]);
  const p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, `#version 300 es
    in vec2 a; in vec4 iRect; in vec4 iAt; in vec3 iFeet;        // iAt: x, y, flags, number; iFeet: x, y, name
    uniform vec2 uView, uOrigin; uniform float uK, uHot, uHotAt, uMobs, uNpcs; uniform vec2 uGrow[4];
    out vec2 vP; flat out vec4 vRect; flat out float vLook; flat out float vLine;
    void main() {
      float fl = iAt.z, turned = mod(fl, 2.0), npc = mod(floor(fl / 2.0), 2.0);
      bool same = npc < 0.5 && uHot >= 0.0 && abs(iFeet.z - uHot) < 0.5;
      vLook = npc > 0.5 ? 0.0 : same ? 2.0 : 1.0;
      vLine = max(2.0, floor(0.5 / uK + 0.5)) * (same && abs(iAt.w - uHotAt) < 0.5 ? 2.0 : 1.0);
      if (npc < 0.5 ? uMobs < 0.5 : uNpcs < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 ext = vec2(vLine + 2.0);                                 // room for the outline, in picture px
      vec2 q = mix(-ext, iRect.zw + ext, a);                      // px inside the sprite
      vP = q; if (turned > 0.5) vP.x = iRect.z - q.x;
      vec2 feet = vec2(turned > 0.5 ? iRect.z - iFeet.x : iFeet.x, iFeet.y);
      if (npc > 0.5) for (int i = 0; i < 4; i++) if (abs(iAt.w - uGrow[i].x) < 0.5) q = mix(vec2(iRect.z * 0.5, iRect.w), q, uGrow[i].y); // from the ground up
      vec2 o = q - feet;
      vec2 s = uOrigin + (iAt.xy + o) * uK;
      gl_Position = vec4(s / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
      vRect = iRect;
    }`));
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec2 vP; flat in vec4 vRect; flat in float vLook; flat in float vLine;
    uniform sampler2D uTex; uniform vec2 uSize; uniform float uAlpha, uEdge, uNpcEdge; out vec4 o;
    vec4 at(vec2 p, float lod) {
      if (p.x < 0.0 || p.y < 0.0 || p.x > vRect.z || p.y > vRect.w) return vec4(0.0);
      return textureLod(uTex, (vRect.xy + p) / uSize, lod);
    }
    void main() {
      vec2 w = max(fwidth(vP), vec2(1e-4));
      float lod = clamp(log2(max(w.x, w.y)), 0.0, 3.0);
      vec2 b = floor(vP + 0.5); vec2 p = b + clamp((vP - b) / w, -0.5, 0.5); // crisp pixels, smooth edges
      if (lod > 0.0) p = vP;
      vec4 c = at(p, lod);
      if (vLook < 0.5 ? uNpcEdge < 0.5 : uEdge < 0.5 && vLook < 1.5) { o = c * uAlpha; return; }
      float r = vLine, n = 0.0, f = 0.0;
      for (int i = 0; i < 12; i++) {
        float t = float(i) * 0.5235988; vec2 d = vec2(cos(t), sin(t));
        n = max(n, at(p + floor(d * r + 0.5), lod).a); f = max(f, at(p + floor(d * (r + 1.0) + 0.5), lod).a);
      }
      n = smoothstep(0.25, 0.7, n); f = smoothstep(0.25, 0.7, f);
      // Picked mobs: pink at the top to red at the feet, like critical hit numbers.
      vec3 edge = vLook < 0.5 ? vec3(0.20, 0.95, 0.42) : vLook < 1.5 ? vec3(1.0, 0.93, 0.54) : mix(vec3(1.0, 0.50, 0.84), vec3(0.96, 0.04, 0.14), smoothstep(0.15, 0.8, vP.y / vRect.w));
      vec4 e = vec4(edge, 1.0) * n; e += vec4(0.0, 0.0, 0.0, 0.7) * f * (1.0 - e.a);
      o = (c + e * (1.0 - c.a)) * uAlpha;
    }`));
  gl.bindAttribLocation(p, 0, 'a'); gl.bindAttribLocation(p, 1, 'iRect'); gl.bindAttribLocation(p, 2, 'iAt'); gl.bindAttribLocation(p, 3, 'iFeet');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const rows = [], at = new Map(), list = new Map(), npcs = new Map(), names = [...new Set(d.n)];
  for (const [id, v] of Object.entries(d.m)) {
    const own = []; list.set(id, own);
    at.set(id, [rows.length / LIFE_FLOATS, v.length / 4]);
    for (let i = 0; i < v.length; i += 4) {
      const s = d.s[v[i]], n = d.n[v[i]], no = rows.length / LIFE_FLOATS, turned = v[i + 3] & 1;
      rows.push(s[0], s[1], s[2], s[3], v[i + 1], v[i + 2], v[i + 3], no, s[4], s[5], names.indexOf(n));
      const left = turned ? s[2] - s[4] : s[4];
      if (!n) (npcs.get(id) ?? npcs.set(id, []).get(id)).push({ no, fx: v[i + 1], fy: v[i + 2], l: -left, y0: v[i + 2] - s[5], w: s[2], h: s[3] });
      if (n) own.push({ n, no, sprite: true, x0: v[i + 1] - (turned ? s[2] - s[4] : s[4]), y0: v[i + 2] - s[5], w: s[2], h: s[3] });
    }
  }
  const vaoL = gl.createVertexArray(); gl.bindVertexArray(vaoL);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.STATIC_DRAW);
  for (const l of [1, 2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
  gl.bindVertexArray(vao);
  const tex = makeTexture(bmp, true); bmp.close?.();
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3);
  life = { prog: p, vao: vaoL, buf, tex, at, list, npcs, names, size: [d.w, d.h], U: Object.fromEntries(['uView', 'uOrigin', 'uK', 'uTex', 'uSize', 'uAlpha', 'uHot', 'uHotAt', 'uMobs', 'uEdge', 'uNpcs', 'uNpcEdge', 'uGrow'].map((n) => [n, gl.getUniformLocation(p, n)])) };
  invalidate();
}
const LIFE_FLOATS = 11;
// The mob whose picture is under a point of a map, nearest to the front first.
function mobAt(m, sx, sy) {
  if (!life || !opts.mobs || cam.s <= LIFE_FADE[0]) return null;
  const [mx, my] = toScreen(m.x, m.y), k = (m.w * cam.s) / m.iw, own = life.list.get(m.id) ?? [];
  const x = (sx - mx) / k, y = (sy - my) / k, pad = Math.max(0, 3 / k);
  for (let i = own.length - 1; i >= 0; i--) { const o = own[i]; if (x >= o.x0 - pad && y >= o.y0 - pad && x <= o.x0 + o.w + pad && y <= o.y0 + o.h + pad) return o; }
  return null;
}
const drawn = (n) => !!life && life.names.includes(n); // has a picture
