// Draws maps one at a time, in a worker thread: the tile pack, the thumbnail and the platform mask.
import { parentPort, workerData, threadId } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { render, mapData, missing } from './scene.mjs';
import { maskOf } from './mask.mjs';
const { OUT, TILE, THUMB, FORCE, SIZES } = workerData;
sharp.concurrency(2); sharp.cache(false);
const levelsFor = (w, h) => Math.max(0, Math.ceil(Math.log2(Math.max(w, h) / TILE)));
// One file per picture: every tile's bytes back to back (zoom level, then row, then column). The sizes
// go in the manifest, so the viewer can ask for just the part it needs.
function gridOf(img) {
  const out = [];
  for (let z = 0; z <= levelsFor(img.w, img.h); z++) {
    const nx = Math.ceil(Math.ceil(img.w / 2 ** z) / TILE), ny = Math.ceil(Math.ceil(img.h / 2 ** z) / TILE);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) out.push(`${z}/${x}_${y}`);
  }
  return out;
}
async function buildTiles(img, px) {
  const file = join(OUT, 'packs', `${img.key}.bin`);
  const known = SIZES[img.key];
  if (!FORCE && known && existsSync(file) && statSync(file).size === known.reduce((a, b) => a + b, 0)) return false;
  const tmp = join(OUT, 'packs', `.tmp-${threadId}-${img.key}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  // libvips writes a Deep Zoom pyramid: <name>_files/<L>/<col>_<row>.webp with L = log2(maxside) at native size.
  await sharp(px, { raw: { width: img.w, height: img.h, channels: 4 }, limitInputPixels: false })
    .removeAlpha().webp({ quality: 82, effort: 4 })
    .tile({ size: TILE, overlap: 0, layout: 'dz', depth: 'onetile', container: 'fs' })
    .toFile(join(tmp, 'p'));
  const files = join(tmp, 'p_files');
  const Ls = readdirSync(files).map(Number).sort((a, b) => b - a);
  const parts = gridOf(img).map((k) => { const [z, xy] = k.split('/'); return readFileSync(join(files, String(Ls[+z]), `${xy}.webp`)); });
  SIZES[img.key] = parts.map((b) => b.length);
  writeFileSync(join(tmp, 'all'), Buffer.concat(parts)); renameSync(join(tmp, 'all'), file);
  rmSync(tmp, { recursive: true, force: true });
  return true;
}

parentPort.on('message', async (id) => {
  const r = render(mapData(id));
  const img = { key: createHash('sha1').update(`${r.w}x${r.h}`).update(r.px).digest('hex').slice(0, 24), w: r.w, h: r.h };
  const k = THUMB / Math.max(r.w, r.h);
  const thumb = await sharp(r.px, { raw: { width: r.w, height: r.h, channels: 4 }, limitInputPixels: false })
    .resize(Math.max(1, Math.round(r.w * k)), Math.max(1, Math.round(r.h * k)), { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
  const made = await buildTiles(img, r.px);
  await maskOf(id, join(OUT, 'mask', `${id}.webp`));
  parentPort.postMessage({ img, thumb, sizes: SIZES[img.key], made, why: [...missing] });
});
