// Pictures go out scrambled, under made-up names, so they can't simply be listed and saved. It discourages
// bulk copying; it is not secrecy, since the page itself has to be able to undo it.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ICONS } from '../build/icons.mjs';
import { VIEWER } from '../build/paths.mjs';

export function scramble(from, to, key) {
  const { veilName, unveil } = new Function('veil', readFileSync(join(VIEWER, 'veil.js'), 'utf8') + ';return { veilName, unveil };')(key);
  mkdirSync(join(to, 'd'), { recursive: true });
  const all = (d) => readdirSync(join(from, d)).map((f) => `${d}/${f}`);
  const files = [...readdirSync(from).filter((f) => /^background\..*\.webp$/.test(f)), 'life.webp', ...all('packs'), ...all('atlas'), ...all('mask')];
  const used = new Set();
  for (const f of files) {
    const name = veilName(f);
    if (used.has(name)) throw new Error(`two files with one name: ${f}`);
    used.add(name);
    writeFileSync(join(to, 'd', `${name}.bin`), unveil(new Uint8Array(readFileSync(join(from, f))), f));
  }
  writeFileSync(join(to, 'm.bin'), unveil(new Uint8Array(readFileSync(join(from, 'manifest.json'))), 'manifest'));
  mkdirSync(join(to, 'ov'));
  for (const f of readdirSync(join(from, 'ov'))) copyFileSync(join(from, 'ov', f), join(to, 'ov', f));
  for (const f of ['life.json', 'npcs.json', 'portal.webp', 'portal-plain.webp', ...ICONS]) copyFileSync(join(from, f), join(to, f));
  return used.size + 1;
}
