// Draws one whole map, at 1 image pixel = 1 game pixel.
import { img, get, canvas, decode, list } from './read.mjs';
// Maps are kept in folders by the first digit of their number.
const FOLDERS = Array.from({ length: 10 }, (_, i) => `Map/Map/Map${i}`);
const folderOf = new Map(FOLDERS.flatMap((d) => list(d).map((f) => [f.replace('.img', ''), d])));
export const mapIds = () => [...folderOf.keys()].filter((id) => /^\d{9}$/.test(id)).sort();
export const mapData = (id) => img(`${folderOf.get(id)}/${id}.img`);
export function frame(g) {
  const i = g.info ?? {}, mm = g.miniMap;
  if (i.VRRight != null) return { w: i.VRRight - i.VRLeft, h: i.VRBottom - i.VRTop, cx: -i.VRLeft, cy: -i.VRTop };
  return mm?.width ? { w: mm.width, h: mm.height, cx: mm.centerX, cy: mm.centerY } : null;
}
export const missing = new Map();
const cache = new Map();
function sprite(path) {
  if (cache.has(path)) return cache.get(path);
  let p = path, n = get(p), r = null;
  if (n && !n.$ && !n._outlink && !n._inlink && n['0']) { p += '/0'; n = get(p); }
  const c = canvas(n, p), px = c && decode(c);
  if (px) r = { w: c.w, h: c.h, px, ox: n.origin?.x ?? 0, oy: n.origin?.y ?? 0, z: n.z ?? 0 };
  else missing.set(path, c ? `format ${c.fmt}` : 'not found');
  cache.set(path, r); return r;
}
// The point of a creature that stands on its spot. Mob pictures carry none, so use the bottom centre
// of what is visible.
function anchor(s) {
  if (s.ox || s.oy) return { x: s.ox, y: s.oy };
  if (s.at) return s.at;
  let x0 = s.w, x1 = -1, y1 = -1;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.px[(y * s.w + x) * 4 + 3] > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; y1 = y; }
  return (s.at = x1 < 0 ? { x: s.w >> 1, y: s.h } : { x: Math.round((x0 + x1 + 1) / 2), y: y1 + 1 });
}
const vals = (o) => Object.values(o ?? {}).filter((v) => v && typeof v === 'object');
// Plain colour sheets used as a base under the scenery.
function seam(s) { // does it show a line when stacked?
  if (s.seam != null) return s.seam;
  let d = 0, n = 0; const e = (s.h - 1) * s.w * 4;
  for (let k = 0; k < s.w * 4; k += 4) if (s.px[k + 3] > 200 && s.px[e + k + 3] > 200) { n++; d += Math.max(...[0, 1, 2].map((j) => Math.abs(s.px[k + j] - s.px[e + k + j]))); }
  return (s.seam = n > s.w * 0.5 && d / n > 18);
}
// Where a piece's visible part starts and stops sideways, and whether it ends there in a straight cut.
function sides(s) {
  if (s.sides) return s.sides;
  const col = (x) => { let n = 0; for (let y = 0; y < s.h; y++) if (s.px[(y * s.w + x) * 4 + 3] > 120) n++; return n; };
  let l = 0, r = s.w - 1; while (l < r && col(l) < 3) l++; while (r > l && col(r) < 3) r--;
  let t = s.h, b = 0; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x += 2) if (s.px[(y * s.w + x) * 4 + 3] > 120) { if (y < t) t = y; b = y; break; }
  const cut = (x) => { const n = col(Math.max(0, Math.min(s.w - 1, x))); return n >= 30 && n >= (b - t) * 0.12; };
  return (s.sides = { l, r: r + 1, t, b, lcut: cut(l + 1), rcut: cut(r - 1) });
}
function caps(s) {
  if (s.caps) return s.caps;
  const e = sides(s), row = (y) => { let n = 0; for (let x = 0; x < s.w; x++) if (s.px[(Math.max(0, Math.min(s.h - 1, y)) * s.w + x) * 4 + 3] > 120) n++; return n > (e.r - e.l) * 0.6; };
  return (s.caps = { t: row(e.t + 1), b: row(e.b - 1) });
}
// A fade to carry on below a piece that ends in a straight line.
function tail(s, up) {
  const key = up ? 'tailUp' : 'tail'; if (s[key]) return s[key];
  const { t, b } = sides(s), row = up ? t + 1 : Math.max(0, b - 1), h = Math.max(24, Math.min(160, Math.round(s.h * 0.4))), px = Buffer.alloc(s.w * h * 4), R = 12;
  for (let x = 0; x < s.w; x++) {
    const c = [0, 0, 0]; let a = 0, n = 0;
    for (let d = -R; d <= R; d++) { const k = (row * s.w + Math.max(0, Math.min(s.w - 1, x + d))) * 4, w = s.px[k + 3]; n++; a += w; for (let j = 0; j < 3; j++) c[j] += s.px[k + j] * w; }
    if (!a) continue;
    for (let y = 0; y < h; y++) { const f = up ? (y + 0.5) / h : 1 - (y + 0.5) / h, k = (y * s.w + x) * 4; for (let j = 0; j < 3; j++) px[k + j] = c[j] / a; px[k + 3] = (a / n) * f * f * (3 - 2 * f); }
  }
  return (s[key] = { w: s.w, h, px, dy: up ? row - h : row + 1 });
}
const FLAT_BOTTOM = new Set(['back_decayedCave/6', 'back_decayedCave/7', 'back_decayedCave/8', 'back_midForest/3', 'back_midForest/4', 'back_darkSwamp/1', 'back_grassySoil/1', 'back_dryRock/8']);
const FLAT_TOP = new Set(['back_decayedCave/1', 'back_decayedCave/2', 'back_decayedCave/3']);
const NO_MIRROR = /^back_metroSubway/; // these are meant to have straight sides
function upside(s) { if (!s.up) { const px = Buffer.alloc(s.px.length), r = s.w * 4; for (let y = 0; y < s.h; y++) s.px.copy(px, (s.h - 1 - y) * r, y * r, (y + 1) * r); s.up = { w: s.w, h: s.h, px }; } return s.up; }
function flat(s) {
  if (s.flat != null) return s.flat;
  const lo = [255, 255, 255], hi = [0, 0, 0]; let n = 0;
  for (let k = 0; k < s.px.length; k += 4) if (s.px[k + 3] > 100) { n++; for (let j = 0; j < 3; j++) { const v = s.px[k + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; } }
  return (s.flat = !n || Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < 24);
}
const MAX_ZOOM = 3; // most a backdrop is enlarged
const FADE = 0.3;   // how much of the map's height a fade to the plain colour takes
export function render(g) {
  const S = frame(g); let W = S.w, H = S.h, o = Buffer.alloc(W * H * 4);
  const blit = (s, X, Y, flip, al = 255) => {
    X = Math.round(X); Y = Math.round(Y);
    const y1 = Math.min(s.h, H - Y), x0 = Math.max(0, -X), x1 = Math.min(s.w, W - X);
    for (let y = Math.max(0, -Y); y < y1; y++) {
      let k = ((y + Y) * W + x0 + X) * 4;
      for (let x = x0; x < x1; x++, k += 4) {
        const q = (y * s.w + (flip ? s.w - 1 - x : x)) * 4;
        const a = (s.px[q + 3] * al) / 255; if (!a) continue;
        if (a >= 255) { o[k] = s.px[q]; o[k + 1] = s.px[q + 1]; o[k + 2] = s.px[q + 2]; o[k + 3] = 255; continue; }
        const f = a / 255, da = o[k + 3] / 255, na = f + da * (1 - f);
        for (let j = 0; j < 3; j++) o[k + j] = (s.px[q + j] * f + o[k + j] * da * (1 - f)) / na;
        o[k + 3] = na * 255;
      }
    }
  };
  // Backdrops move with the camera in the game, and only ever fill one screen.
  let camx = W / 2 - S.cx, camy = H / 2 - S.cy, CX = S.cx, CY = S.cy;
  const isFixed = (b) => (b.rx ?? 0) <= -95 && (b.ry ?? 0) <= -95; // moves with the ground
  // only: 'base' = plain colours, 'art' = scenery
  let placed = null; // pieces drawn, when recorded
  let stacked = 0; // shortest stacking height of scenery that shows a seam
  const backs = (front, pick = () => true, only = null) => {
    const all = vals(g.back).filter((b) => b.bS && (b.front ? 1 : 0) === front && b.ani !== 2 && pick(b));
    const items = all.map((b) => ({ b, s: sprite(`Map/Back/${b.bS}.img/${b.ani === 1 ? 'ani' : 'back'}/${b.no}`) })).filter((x) => x.s && (!only || flat(x.s) === (only === 'base')));
    for (const x of items) {
      const { b, s } = x;
      x.x = b.x + (camx * (100 + (b.rx ?? 0))) / 100 + CX - (b.f ? s.w - s.ox : s.ox);
      x.y = b.y + (camy * (100 + (b.ry ?? 0))) / 100 + CY - s.oy;
      const t = b.type ?? 0;
      x.px = [1, 3, 4, 6, 7].includes(t) ? b.cx || s.w : 0;
      x.py = [2, 3, 5, 6, 7].includes(t) ? b.cy || s.h : 0;
    }
    // This dark canopy hugs a corner of the screen in the game: keep it in the corner of the map.
    if (front) for (const x of items) if (`${x.b.bS}/${x.b.no}` === 'back_grassyCave/15' && !x.px && !x.py) {
      if (x.b.f) x.x = Math.min(x.x, 0); else x.x = Math.max(x.x, W - x.s.w);
      x.y = Math.min(x.y, 0);
    }
    if (only === 'art') for (const x of items) if (x.py && seam(x.s) && x.s.h > 100) stacked = Math.min(stacked || 1e9, x.py);
    // A piece placed once that ends in a straight cut carries on as its mirror image. Pieces side by
    // side count as one.
    if (!front && only === 'art') {
      const list = items.filter((x) => !x.px && x.s.w >= 280 && !NO_MIRROR.test(x.b.bS)).map((x) => {
        const e = sides(x.s), f = !!x.b.f;
        return { x, lo: x.x + (f ? x.s.w - e.r : e.l), hi: x.x + (f ? x.s.w - e.l : e.r), lcut: f ? e.rcut : e.lcut, rcut: f ? e.lcut : e.rcut, y0: x.y + e.t, y1: x.y + e.b, g: null };
      }).filter((a) => a.lcut || a.rcut);
      const groups = [];
      for (const a of list) { if (a.g) continue; const g = [a]; a.g = g; groups.push(g); for (let i = 0; i < g.length; i++) for (const c of list) if (!c.g && c.x.b.bS === g[i].x.b.bS && (Math.abs(c.lo - g[i].hi) <= 5 || Math.abs(c.hi - g[i].lo) <= 5) && Math.min(c.y1, g[i].y1) - Math.max(c.y0, g[i].y0) > 20) { c.g = g; g.push(c); } }
      for (const g of groups) {
        const lo = Math.min(...g.map((a) => a.lo)) + 1, hi = Math.max(...g.map((a) => a.hi)) - 1;
        const L = g.some((a) => a.lcut && a.lo <= lo + 4), R = g.some((a) => a.rcut && a.hi >= hi - 4);
        if (!L && !R) continue;
        for (const { x } of g) {
          const at = (x.more = []);
          if (L && R) { const P = 2 * (hi - lo); for (let k = -Math.ceil((hi + W) / P) - 1; k * P < W + P; k++) { if (k) at.push([x.x + k * P, 0]); at.push([2 * hi - x.x - x.s.w + k * P, 1]); } }
          else at.push([2 * (R ? hi : lo) - x.x - x.s.w, 1]);
        }
      }
    }
    // Wide pieces placed once only fill a screen in the game: repeat the run of pieces they belong to.
    if (!front) for (const x of items) {
      if (x.px || x.more || x.s.w < 900 || Math.abs(x.b.rx ?? 0) > 60) continue;
      const run = items.filter((z) => (z.b.type ?? 0) === 0 && !z.more && z.s.w >= 900 && z.b.bS === x.b.bS && Math.abs(z.y - x.y) < 8 && z.b.rx === x.b.rx);
      const lo = Math.min(...run.map((z) => z.x)), hi = Math.max(...run.map((z) => z.x + z.s.w));
      if (hi - lo <= run.reduce((a, z) => a + z.s.w, 0) + 8) x.px = Math.max(x.s.w, hi - lo - (run.length > 1 ? run.length - 1 : 0));
    }
    for (const { b, s, x, y, px, py, more } of items) {
      const x0 = px > 0 ? x - Math.ceil((x + s.w) / px) * px : x, y0 = py > 0 ? y - Math.ceil((y + s.h) / py) * py : y;
      // Tall stacked pictures that don't join are stacked as mirror images.
      const turn = only === 'art' && py > 0 && s.h >= 500 && Math.abs(py - s.h) <= 2 && seam(s), soft = only === 'art' && !py && FLAT_BOTTOM.has(`${b.bS}/${b.no}`), softT = only === 'art' && !py && FLAT_TOP.has(`${b.bS}/${b.no}`);
      for (let yy = y0; yy < H; yy += py) {
        const im = turn && Math.round((yy - y) / py) % 2 ? upside(s) : s;
        const draw = (xx, f) => { if (xx >= W || xx + s.w <= 0) return; if (softT) { const t = tail(s, true); blit(t, xx, yy + t.dy, f, b.a ?? 255); } if (soft) { const t = tail(s); blit(t, xx, yy + t.dy, f, b.a ?? 255); } blit(im, xx, yy, f, b.a ?? 255); placed?.push({ s: im, X: Math.round(xx), Y: Math.round(yy), flip: f, b }); };
        for (const [xx, f] of more ?? []) draw(xx, !!b.f !== !!f);
        for (let xx = x0; xx < W; xx += px) { draw(xx, !!b.f); if (!(px > 0)) break; }
        if (!(py > 0)) break;
      }
    }
  };
  // Draw the backdrop as seen by a camera with the map's shape, choosing the largest view the scenery
  // fills without a hard edge, then enlarge that over the map.
  const info = {};
  {
    const W0 = W, H0 = H, o0 = o, cx0 = camx, loose = (b) => !isFixed(b);
    const aim = (vh, cy) => { H = Math.round(vh); W = Math.max(2, Math.round((W0 * vh) / H0)); o = Buffer.alloc(W * H * 4); camx = cx0; camy = cy; CX = W / 2 - camx; CY = H / 2 - camy; };
    // The scenery's outline: where it starts and stops in each column, and whether that is a straight cut.
    const outline = (px, w, h) => {
      const top = new Int32Array(w).fill(-1), bot = new Int32Array(w).fill(-1);
      for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) if (px[(y * w + x) * 4 + 3] > 200) { top[x] = y; break; } for (let y = h - 1; y >= 0; y--) if (px[(y * w + x) * 4 + 3] > 200) { bot[x] = y; break; } }
      const side = (e, lim) => {
        const v = [...e].filter((y) => y >= 0), n = v.length; if (n < w * 0.9) return { cut: false };
        v.sort((a, b) => a - b); const count = new Map(); for (const y of v) count.set(y >> 2, (count.get(y >> 2) ?? 0) + 1);
        const peak = [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0] * 4 + 2, near = v.filter((y) => Math.abs(y - peak) <= 6), mid = near[near.length >> 1], cut = v.filter((y) => Math.abs(y - mid) <= 6).length > n * 0.35 && Math.abs(mid - lim) > 3;
        const c = [0, 0, 0]; let k = 0;
        for (let x = 0; x < w; x++) if (e[x] >= 0 && Math.abs(e[x] - mid) <= 6) { const q = (e[x] * w + x) * 4; for (let j = 0; j < 3; j++) c[j] += px[q + j]; k++; }
        return { cut, mid, c: c.map((z) => z / Math.max(1, k)) };
      };
      return { top, bot, t: side(top, 0), b: side(bot, h - 1) };
    };
    const view = (vh, cy) => {
      placed = []; aim(vh, cy); backs(0, loose, 'base'); const base = o;
      o = Buffer.alloc(W * H * 4); stacked = 0; backs(0, loose, 'art');
      const r = { art: o, base, W, H, cy, placed, ...outline(o, W, H) };
      placed = null;
      const differs = (e, y) => { const k = (Math.max(0, Math.min(H - 1, y)) * W + (W >> 1)) * 4; return base[k + 3] < 200 || Math.max(...e.c.map((z, j) => Math.abs(z - base[k + j]))) > 20; };
      r.bad = (r.t.cut && differs(r.t, r.t.mid - 8) ? r.t.mid / H : 0) + (r.b.cut && differs(r.b, r.b.mid + 8) ? 1 - r.b.mid / H : 0);
      // Big pieces placed at one height that end in a straight line inside the view.
      r.ends = 0;
      for (const { s, Y, b } of r.placed) {
        const t = b.type ?? 0; if (![0, 1, 4, 6].includes(t) || s.w < (t ? 40 : 500) || s.h < 450 || flat(s)) continue;
        const c = { ...caps(s) }, e = sides(s); if (t && s.capT == null) { let n = 0; for (let x = 0; x < s.w; x++) if (s.px[((e.t + 1) * s.w + x) * 4 + 3] > 120) n++; s.capT = n > s.w * 0.2; }
        if (t) c.t ||= s.capT;
        const y0 = Y + e.t, y1 = Y + e.b;
        if (c.t && y0 > 4 && y0 < H * 0.9) r.ends = Math.max(r.ends, y0 / H);
        if (c.b && y1 < H * 0.85 && y1 > 0) r.ends = Math.max(r.ends, 1 - y1 / H);
      }
      let n = 0, t = 0; for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 7) { t++; const k = (y * W + x) * 4 + 3; if (o[k] + base[k] < 200) n++; }
      r.bad = Math.max(r.bad, n / t, stacked && H > stacked ? 1 - stacked / H : 0);
      return r;
    };
    const low = Math.min(H0, Math.max(600, H0 / MAX_ZOOM)), sizes = [];
    for (let vh = H0; vh > low; vh *= 0.88) sizes.push(vh); sizes.push(low);
    let best = null, first = null;
    const tried = (vh, f) => view(vh, vh / 2 - S.cy + (H0 - vh) * f), spots = (vh) => (vh === H0 ? [0.5] : [0.5, 0.65, 0.35, 0.8, 0.2, 1, 0]);
    search: for (const vh of sizes) for (const f of spots(vh)) {
      const v = tried(vh, f);
      first ??= v;
      if (!best || v.bad < best.bad - 0.015) best = v;
      if (v.bad < 0.02) { best = v; break search; }
    }
    if (best.bad > first.bad * 0.5) best = first; // enlarging doesn't help here
    // Among views just as good by that measure, prefer one where big pieces don't end in plain sight.
    if (best.ends > 0.03) {
      const limit = best.bad + 0.02;
      tune: for (const vh of sizes) for (const f of spots(vh)) {
        const v = tried(vh, f);
        if (v.bad <= limit && v.ends < best.ends - 0.05) best = v;
        if (best.ends <= 0.03) break tune;
      }
    }
    info.ends = best.ends;
    info.zoom = H0 / best.H; info.bad = best.bad;
    const B = best, w = B.W, h = B.H, out = Buffer.alloc(w * h * 4), fade = Math.max(1, FADE * h);
    const mean = (px) => { const c = [0, 0, 0]; let n = 0; for (let k = 0; k < px.length; k += 44) if (px[k + 3] > 200) { for (let j = 0; j < 3; j++) c[j] += px[k + j]; n++; } return n ? c.map((v) => v / n) : null; };
    const spare = mean(B.base) ?? B.t.c ?? B.b.c ?? mean(B.art) ?? [0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, u = B.base[k + 3] / 255, c = [0, 1, 2].map((j) => B.base[k + j] * u + spare[j] * (1 - u));
      // Past a straight cut: above, fade from the edge colour to the plain one; below, keep the edge colour.
      if (B.t.cut && (B.top[x] < 0 || y <= B.top[x])) { let f = Math.min(1, Math.max(0, (B.t.mid - y) / fade)); f = f * f * (3 - 2 * f); for (let j = 0; j < 3; j++) c[j] = B.t.c[j] * (1 - f) + c[j] * f; }
      else if (B.b.cut && y >= B.bot[x]) for (let j = 0; j < 3; j++) c[j] = B.b.c[j];
      const a = B.art[k + 3] / 255; for (let j = 0; j < 3; j++) out[k + j] = B.art[k + j] * a + c[j] * (1 - a);
      out[k + 3] = 255;
    }
    W = W0; H = H0; o = o0; CX = S.cx; CY = S.cy; camx = cx0; camy = H / 2 - S.cy;
    if (w === W && h === H) out.copy(o);
    else {
      const kx = w / W, ky = h / H;
      for (let y = 0; y < H; y++) {
        const sy = Math.max(0, (y + 0.5) * ky - 0.5), y0 = Math.min(h - 1, sy | 0), y1 = Math.min(h - 1, y0 + 1), fy = sy - y0;
        for (let x = 0; x < W; x++) {
          const sx = Math.max(0, (x + 0.5) * kx - 0.5), x0 = Math.min(w - 1, sx | 0), x1 = Math.min(w - 1, x0 + 1), fx = sx - x0, k = (y * W + x) * 4;
          const p0 = (y0 * w + x0) * 4, p1 = (y0 * w + x1) * 4, p2 = (y1 * w + x0) * 4, p3 = (y1 * w + x1) * 4;
          for (let j = 0; j < 3; j++) o[k + j] = (out[p0 + j] * (1 - fx) + out[p1 + j] * fx) * (1 - fy) + (out[p2 + j] * (1 - fx) + out[p3 + j] * fx) * fy;
          o[k + 3] = 255;
        }
      }
    }
    backs(0, isFixed);
  }
  for (let L = 0; L < 8; L++) {
    const ly = g[L]; if (!ly) continue;
    const num = (x) => Object.entries(x ?? {}).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => [v, +k]);
    const by = (z) => (a, b) => z(a) - z(b) || (a[0].zM ?? 0) - (b[0].zM ?? 0) || a[1] - b[1];
    for (const [v] of num(ly.obj).filter(([v]) => v.oS && !v.hide).sort(by((a) => a[0].z ?? 0))) {
      const s = sprite(`Map/Obj/${v.oS}.img/${v.l0}/${v.l1}/${v.l2}/0`);
      if (s) blit(s, v.x + S.cx - (v.f ? s.w - s.ox : s.ox), v.y + S.cy - s.oy, v.f);
    }
    const tS = ly.info?.tS; if (!tS) continue;
    for (const [v, , s] of num(ly.tile).filter(([v]) => v.u).map(([v, k]) => [v, k, sprite(`Map/Tile/${tS}.img/${v.u}/${v.no}`)]).filter((x) => x[2]).sort(by((a) => a[2].z))) blit(s, v.x + S.cx - s.ox, v.y + S.cy - s.oy, 0);
  }
  backs(1);
  for (let k = 3; k < o.length; k += 4) o[k] = 255;
  return { px: o, w: W, h: H, info };
}

// Mobs and NPCs aren't drawn into the picture: the viewer draws them on top. x, y = where the feet go.
// kind: 1 = NPC, 2 = flies.
export function lifeOf(g) {
  const S = frame(g), out = [];
  for (const l of vals(g.life).filter((l) => l.id && !l.hide)) {
    const p = l.type === 'm' ? `Mob/_Canvas/${l.id}.img` : `Npc/${l.id}.img`;
    for (const a of ['stand', 'fly', 'move']) {
      if (!get(`${p}/${a}/0`)) continue;
      const s = sprite(`${p}/${a}/0`); if (!s) break;
      const { x: ax, y: ay } = anchor(s);
      // Flyers hover at their spawn height; everything else stands on its floor.
      const floor = l.cy ?? l.y, y = a === 'fly' ? Math.min(l.y, floor) : floor;
      out.push({ key: `${p}/${a}`, id: l.id, s, ax, ay, x: l.x + S.cx, y: y + S.cy, f: l.f ? 1 : 0, kind: (l.type === 'm' ? 0 : 1) + (a === 'fly' ? 2 : 0) });
      break;
    }
  }
  return out;
}
