// A small grey picture per map: white where platforms and objects are. The viewer uses it to blur the
// scenery without smearing the platforms.
import sharp from 'sharp';
import { get, canvas, decode } from './read.mjs';
import { mapData, frame } from './scene.mjs';

const cache = new Map();
function shape(path) { // how solid each pixel of a picture is
  if (cache.has(path)) return cache.get(path);
  let p = path, n = get(p), r = null;
  if (n && !n.$ && !n._outlink && !n._inlink && n['0']) { p += '/0'; n = get(p); }
  const c = canvas(n, p), px = c && decode(c);
  if (px) r = { w: c.w, h: c.h, a: Uint8Array.from({ length: c.w * c.h }, (_, i) => px[i * 4 + 3]), ox: n.origin?.x ?? 0, oy: n.origin?.y ?? 0 };
  cache.set(path, r);
  return r;
}
const vals = (o) => Object.values(o ?? {}).filter((v) => v && typeof v === 'object');

export async function maskOf(id, file) {
  const g = mapData(id), F = frame(g), W = F.w, H = F.h, o = Buffer.alloc(W * H);
  const stamp = (s, X, Y, flip) => {
    X = Math.round(X); Y = Math.round(Y);
    for (let y = Math.max(0, -Y); y < s.h && Y + y < H; y++) for (let x = Math.max(0, -X); x < s.w && X + x < W; x++) {
      const a = s.a[y * s.w + (flip ? s.w - 1 - x : x)], k = (Y + y) * W + X + x;
      if (a > o[k]) o[k] = a;
    }
  };
  for (let L = 0; L < 8; L++) {
    const layer = g[L];
    if (!layer) continue;
    for (const v of vals(layer.obj).filter((v) => v.oS && !v.hide)) {
      const s = shape(`Map/Obj/${v.oS}.img/${v.l0}/${v.l1}/${v.l2}/0`);
      if (s) stamp(s, v.x + F.cx - (v.f ? s.w - s.ox : s.ox), v.y + F.cy - s.oy, v.f);
    }
    const set = layer.info?.tS;
    if (!set) continue;
    for (const v of vals(layer.tile).filter((v) => v.u)) {
      const s = shape(`Map/Tile/${set}.img/${v.u}/${v.no}`);
      if (s) stamp(s, v.x + F.cx - s.ox, v.y + F.cy - s.oy, 0);
    }
  }
  await sharp(o, { raw: { width: W, height: H, channels: 1 } })
    .resize(Math.ceil(W / 4), Math.ceil(H / 4), { kernel: 'cubic', fit: 'fill' }).webp({ quality: 60, effort: 5 }).toFile(file);
}
