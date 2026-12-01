// The standing portal picture: once as the game has it, once tinted blue.
import sharp from 'sharp';
import { join } from 'node:path';
import { get, canvas, decode } from './read.mjs';

export async function portalPictures(out) {
  const base = 'Map/MapHelper.img/portal/game/pv/default', n = get(base);
  const path = n?.['0'] ? `${base}/0` : `${base}/portalContinue/0`, f = get(path), c = f && canvas(f, path), px = c && decode(c);
  if (!px) return null;
  const raw = { raw: { width: c.w, height: c.h, channels: 4 } };
  await sharp(px, raw).webp({ lossless: true }).toFile(join(out, 'portal-plain.webp'));
  const d = Buffer.from(px);
  for (let i = 0; i < d.length; i += 4) {
    const l = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255, t = Math.max(0, Math.min(1, (l - 0.55) / 0.45)); // deep blue to pale blue
    const to = [30 + 150 * t * t, 110 + 115 * t, 255];
    for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] * 0.12 + to[k] * 0.88);
    d[i + 3] = Math.min(255, Math.round(d[i + 3] * 1.3));
  }
  await sharp(d, raw).webp({ lossless: true }).toFile(join(out, 'portal.webp'));
  return { w: c.w, h: c.h, ox: f.origin.x, oy: f.origin.y };
}
