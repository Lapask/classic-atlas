// The sky and the land behind the maps, drawn from scratch. Files in art/ named background.sky.webp,
// background.clouds.webp or background.islands.webp are used instead if you have your own.
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ART } from './paths.mjs';

const LONG = 2048; // long side of the land picture
const own = (name) => existsSync(join(ART, `background.${name}.webp`));

export async function backdrop(out, manifest) {
  const made = {}, have = [];
  for (const name of ['sky', 'clouds', 'islands']) if (own(name)) { copyFileSync(join(ART, `background.${name}.webp`), join(out, `background.${name}.webp`)); have.push(name); }
  if (!have.includes('sky')) { await sky(join(out, 'background.sky.webp')); have.push('sky'); }
  if (!have.includes('islands')) { made.isles = await land(join(out, 'background.islands.webp'), manifest); have.push('islands'); }
  return { backdrop: have, ...made };
}

async function sky(file) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({ length: 220 }, () => `<circle cx="${(rnd() * 1148).toFixed(1)}" cy="${(rnd() * 420).toFixed(1)}" r="${(0.4 + rnd() * 1.1).toFixed(2)}" fill="#fff" opacity="${(0.25 + rnd() * 0.6).toFixed(2)}"/>`).join('');
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1148" height="608"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#050b2a"/><stop offset=".6" stop-color="#0c2150"/><stop offset="1" stop-color="#14386b"/></linearGradient></defs><rect width="1148" height="608" fill="url(#g)"/>${stars}<circle cx="960" cy="110" r="36" fill="#f4edcf"/><circle cx="975" cy="100" r="33" fill="#081334"/></svg>`)).webp({ quality: 90 }).toFile(file);
}

// Land under the maps that aren't hidden: their rectangles, grown and rounded, with a pale shore.
async function land(file, M) {
  const maps = M.maps.filter((m) => !m.hid), GROW = 2600, EDGE = 9000;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of maps) { const [x, y, w, h] = m.r; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }
  x0 -= EDGE; y0 -= EDGE; x1 += EDGE; y1 += EDGE;
  const k = LONG / Math.max(x1 - x0, y1 - y0), W = Math.round((x1 - x0) * k), H = Math.round((y1 - y0) * k);
  const boxes = maps.map(({ r: [x, y, w, h] }) => `<rect x="${(x - GROW - x0) * k}" y="${(y - GROW - y0) * k}" width="${(w + 2 * GROW) * k}" height="${(h + 2 * GROW) * k}" fill="#fff"/>`).join('');
  const soft = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%"/>${boxes}</svg>`)).blur(16).greyscale().raw().toBuffer({ resolveWithObject: true });
  const step = soft.info.channels, px = Buffer.alloc(W * H * 4), smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < W * H; i++) {
    const v = soft.data[i * step], sand = smooth(96, 106, v), grass = smooth(122, 140, v);
    px[i * 4] = 176 + (38 - 176) * grass; px[i * 4 + 1] = 154 + (82 - 154) * grass; px[i * 4 + 2] = 104 + (50 - 104) * grass;
    px[i * 4 + 3] = 255 * sand;
  }
  await sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88 }).toFile(file);
  const [ax, ay, aw, ah] = M.maps.find((m) => m.id === M.anchor).r;
  return [x0 - (ax + aw / 2), y0 - (ay + ah / 2), x1 - x0, y1 - y0];
}
