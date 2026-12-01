// For whoever hosts a copy.
//   node site/host.mjs page <folder>    the page only, no game data: what GitHub deploys from main
//   node site/host.mjs data <folder>    the scrambled data, from work/site: uploaded from your own computer
//   node site/host.mjs key              make a key in custom/key.json, once
// See HOSTING.md.
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CUSTOM, ROOT, SITE } from '../build/paths.mjs';
import { writePage } from '../build/page.mjs';
import { dataFiles, siteFiles } from './hosting.mjs';
import { scramble } from './scramble.mjs';

const [cmd, dir] = process.argv.slice(2), HOST = JSON.parse(readFileSync(join(ROOT, 'site', 'hosted.json'), 'utf8')), KEY = join(CUSTOM, 'key.json');
const fresh = () => { if (!dir) throw new Error('Say which folder to write to.'); const d = resolve(dir); if (existsSync(d) && !existsSync(join(d, 'robots.txt'))) throw new Error(`${d} exists and wasn't made by this script.`); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); return d; };
try {
  if (cmd === 'page') {
    if (!/^https:\/\/[\w.-]+\/$/.test(HOST.data)) throw new Error('site/hosted.json has no data address yet. See HOSTING.md.');
    const d = fresh();
    writePage(d, { data: HOST.data, scrambled: true });
    siteFiles(d);
    console.log(`The page is in ${dir}`);
  } else if (cmd === 'data') {
    if (!existsSync(join(SITE, 'manifest.json'))) throw new Error('Build first:  node atlas.mjs build');
    if (!existsSync(KEY)) throw new Error('Make a key first:  node site/host.mjs key');
    const d = fresh(), n = scramble(SITE, d, JSON.parse(readFileSync(KEY, 'utf8')));
    dataFiles(d, HOST.site);
    console.log(`${n} scrambled files are in ${dir}`);
  } else if (cmd === 'key') {
    if (existsSync(KEY)) throw new Error('custom/key.json is already there.');
    mkdirSync(CUSTOM, { recursive: true });
    writeFileSync(KEY, JSON.stringify(Array.from({ length: 4 }, () => randomInt(1, 2 ** 31))), { mode: 0o600 });
    console.log('Made custom/key.json. Keep it to yourself.');
  } else throw new Error('Use: page <folder>, data <folder> or key');
} catch (e) { console.error(`STOPPED: ${e.message}`); process.exitCode = 1; }
