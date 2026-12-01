// The tab and home screen icons, from viewer/icon.svg, or from files of the same names in art/.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ART, VIEWER } from './paths.mjs';

const SIZES = { 'favicon-32.png': 32, 'favicon-192.png': 192, 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable.png': 512, 'apple-touch-icon.png': 180 };
export const ICONS = ['favicon.ico', ...Object.keys(SIZES)];

export async function icons(out) {
  const svg = readFileSync(join(VIEWER, 'icon.svg')), png = (n) => sharp(svg, { density: 300 }).resize(n, n).png().toBuffer();
  for (const name of ICONS) {
    const own = join(ART, name), to = join(out, name);
    if (existsSync(own)) copyFileSync(own, to);
    else if (name === 'favicon.ico') writeFileSync(to, ico(await png(32), 32));
    else writeFileSync(to, await png(SIZES[name]));
  }
}
function ico(png, n) { // one PNG in an .ico wrapper
  const h = Buffer.alloc(22);
  h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4); h[6] = n; h[7] = n; h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12);
  h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18);
  return Buffer.concat([h, png]);
}
