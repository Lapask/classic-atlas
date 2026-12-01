// Finds the game's Data folder. Only looks at folder names; opens nothing.
import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { ROOT } from './paths.mjs';

export const NEEDED = ['Map', 'Npc', 'Mob', 'String'];
const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
const isData = (p) => NEEDED.every((d) => isDir(join(p, d)));
const inside = (p) => { try { return readdirSync(p).map((f) => join(p, f)).filter(isDir); } catch { return []; } };
const GAME = join('Nexon', 'Library', 'maplestorycw');

export function usualPlaces(os = platform(), env = process.env, home = homedir()) {
  if (os === 'darwin') {
    const bottles = join(home, 'Library', 'Application Support', 'MapleStoryNA', 'Bottles');
    return inside(bottles).map((b) => join(b, 'drive_c', GAME));
  }
  if (os === 'win32') {
    const tops = [env.SystemDrive ?? 'C:', ...'CDEFGHIJ'.split('').map((d) => `${d}:`)].map((d) => d + '\\');
    const roots = [...tops, env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA, ...tops.flatMap((d) => [join(d, 'Games'), join(d, 'Program Files'), join(d, 'Program Files (x86)')])];
    return [...new Set(roots.filter(Boolean).map((r) => join(r, GAME)))];
  }
  const prefixes = [env.WINEPREFIX, join(home, '.wine'), ...inside(join(home, '.local', 'share', 'bottles', 'bottles'))].filter(Boolean);
  return prefixes.map((p) => join(p, 'drive_c', GAME));
}

// Accepts the Data folder itself, or the folder the game is installed in.
export function dataIn(p) {
  for (const t of [p, join(p, 'Data'), join(p, 'appdata', 'Data'), join(p, GAME, 'appdata', 'Data')]) if (isData(t)) return t;
  return null;
}

export function locate(given) {
  if (given) {
    const p = resolve(given);
    if (!existsSync(p)) throw new Error(`There is no folder at ${p}`);
    const d = dataIn(p);
    if (!d) throw new Error(`${p} doesn't look like the game's Data folder: it should hold folders named ${NEEDED.join(', ')}.`);
    return checked(d);
  }
  const places = usualPlaces();
  for (const p of places) { const d = dataIn(p); if (d) return checked(d); }
  throw new Error(`The game wasn't found in the usual places:\n${places.map((p) => '  ' + p).join('\n') || '  (none for this system)'}\nTell the script where it is:  node atlas.mjs build --data "<game folder>"`);
}

// The game's folder and this repository must not be inside each other.
function checked(d) {
  const a = realpathSync(d) + sep, b = realpathSync(ROOT) + sep;
  if (a.startsWith(b) || b.startsWith(a)) throw new Error('This repository and the game folder must be in separate places.');
  return realpathSync(d);
}
