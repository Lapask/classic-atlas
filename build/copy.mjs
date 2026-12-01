// Copies the few data files the build reads into work/temp. The game's own files are only ever read.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { TEMP } from './paths.mjs';
import { mustBeClosed } from './guard.mjs';

// Folder -> what it is for. Only files named <folder>_<number>.wz directly inside are copied.
export const FOLDERS = {
  'String': 'names of maps, mobs and NPCs',
  'Map': 'portal picture',
  'Map/_Canvas': 'portal picture',
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`Map/Map/Map${i}`, 'each map: size, platforms, portals, spawns'])),
  'Map/Back': 'scenery', 'Map/Back/_Canvas': 'scenery pictures',
  'Map/Obj': 'map objects', 'Map/Obj/_Canvas': 'map object pictures',
  'Map/Tile': 'ground tiles', 'Map/Tile/_Canvas': 'ground tile pictures',
  'Mob/_Canvas': 'mob pictures',
  'Npc': 'NPCs', 'Npc/_Canvas': 'NPC pictures',
};

export function plan(data) {
  const files = [];
  for (const dir of Object.keys(FOLDERS)) {
    const from = join(data, dir), name = dir.split('/').pop();
    if (!existsSync(from)) continue;
    for (const f of readdirSync(from).sort()) {
      if (!f.startsWith(name + '_') || !/^\d{3}\.wz$/.test(f.slice(name.length + 1))) continue;
      const s = lstatSync(join(from, f));
      if (s.isFile()) files.push({ dir, from: join(from, f), size: s.size, time: s.mtimeMs });
    }
  }
  return files;
}

export function copy(data, files, say = () => {}) {
  cleanUp();
  if (existsSync(TEMP)) throw new Error('Another build is running. Wait for it to finish.');
  const to = join(TEMP, String(process.pid));
  mkdirSync(TEMP, { recursive: true, mode: 0o700 });
  writeFileSync(join(TEMP, '.metadata_never_index'), ''); // keeps macOS search out
  let done = 0; const total = files.reduce((a, f) => a + f.size, 0);
  for (const f of files) {
    mustBeClosed(); // checked again before every single file
    const out = join(to, relative(data, f.from));
    mkdirSync(dirname(out), { recursive: true, mode: 0o700 });
    copyFileSync(f.from, out);
    const s = lstatSync(f.from);
    if (s.size !== f.size || s.mtimeMs !== f.time || lstatSync(out).size !== f.size) throw new Error(`${relative(data, f.from)} changed while it was being copied (is the game updating?). Try again later.`);
    say(done += f.size, total);
  }
  mustBeClosed();
  return to;
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }; // signal 0 only asks
// Deletes this build's temporary copies, and any left by one that was cut short.
export function cleanUp() {
  if (!existsSync(TEMP)) return;
  const others = readdirSync(TEMP).filter((d) => /^\d+$/.test(d) && +d !== process.pid && alive(+d));
  for (const d of readdirSync(TEMP)) if (!others.includes(d) && !(others.length && !/^\d+$/.test(d))) rmSync(join(TEMP, d), { recursive: true, force: true, maxRetries: 5 });
  if (!others.length) rmSync(TEMP, { recursive: true, force: true, maxRetries: 5 });
}
