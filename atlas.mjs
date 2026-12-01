#!/usr/bin/env node
// The one script to run. `node atlas.mjs help` lists what it can do.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ART, CUSTOM, ROOT, SITE, STATE, TEMP, WORK } from './build/paths.mjs';
import { locate } from './build/locate.mjs';
import { mustBeClosed } from './build/guard.mjs';
import { cleanUp, copy, FOLDERS, plan } from './build/copy.mjs';
import { applyEdits, loadLayout, readEdits, readSettings, saveLayout } from './build/edits.mjs';
import { serve } from './build/serve.mjs';

const HELP = `Classic Atlas: builds the map page from your own copy of the game.

  node atlas.mjs build                 build the page
  node atlas.mjs update                build again after a game update and list what changed
  node atlas.mjs serve [--port 8420]   open the finished page on this computer
  node atlas.mjs page                  rebuild only the page's code, without the game files
  node atlas.mjs merge <edits.json>    write exported edits into data/ (for contributors)
  node atlas.mjs clean                 delete everything the script has made (keeps custom/ and art/)

  build and update also take:
    --data <folder>      where the game is, if it isn't found by itself
    --edits <file>       add edits exported from the page to the layout (kept in custom/)
    --settings <file>    use settings exported from the page as the defaults (kept in custom/)
    --reset              forget the edits and settings kept in custom/
    --dry-run            say what would happen, and stop
    --yes                don't ask before starting
`;
const CUSTOM_EDITS = join(CUSTOM, 'edits'), CUSTOM_SETTINGS = join(CUSTOM, 'settings.json');
const size = (n) => (n > 1e9 ? `${(n / 1e9).toFixed(2)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
const here = (p) => relative(ROOT, p) || '.';
const { values: opt, positionals: [cmd = 'help', arg] } = parseArgs({
  allowPositionals: true,
  options: { data: { type: 'string' }, edits: { type: 'string' }, settings: { type: 'string' }, port: { type: 'string' }, reset: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' } },
});

// Says exactly what is about to be done, before anything is read.
function explain(data, files) {
  const per = new Map();
  for (const f of files) { const e = per.get(f.dir) ?? per.set(f.dir, [0, 0]).get(f.dir); e[0]++; e[1] += f.size; }
  console.log(`
WHAT THIS WILL DO

  1. Read  ${data}
     Copies ${files.length} data files (${size(files.reduce((a, f) => a + f.size, 0))}) and no others:
${[...per].map(([d, [n, b]]) => `       ${d.padEnd(20)} ${String(n).padStart(3)} file${n === 1 ? ' ' : 's'}  ${size(b).padStart(8)}   ${FOLDERS[d]}`).join('\n')}
     The game's files are opened for reading only, one at a time, and closed again.

  2. Put the copies in  ${here(TEMP)}  inside this folder, and delete them when the build ends,
     also when it fails or you stop it.

  3. Keep only what the page uses, in  ${here(SITE)} :
     map, mob, NPC and portal pictures as WebP, and text (JSON) with names, sizes, spots and links.

WHAT IT WON'T DO

  - Change, move, rename or delete anything in the game's folder, or add anything to it.
  - Run while the game, its launcher or its background programs are open. It looks at the list of running
    programs before it starts and before every file, and stops if it sees one.
  - Touch the running game, its memory, its network traffic or its anti-cheat software.
  - Break encryption: only plain data files are read. Encrypted packs are never copied or opened, and a data
    file in an unexpected format stops the build.
  - Send anything anywhere, or write outside this folder.

AT YOUR OWN RISK

  This is an unofficial fan project, not made, approved or supported by the game's publisher. Reading the
  game's data files may go against its terms of service, and the pictures and names belong to its publisher.
  Nobody can promise how the publisher sees this. With the above in mind, whether to run it is your own
  decision, and so are the consequences, for your account as well. There is no warranty of any kind.
`);
}

async function agreed() {
  if (opt.yes) { console.log('Going ahead (--yes).\n'); return true; }
  if (!process.stdin.isTTY) throw new Error('Nobody is here to answer, so nothing was done. Read the above, then add --yes to go ahead.');
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const a = await ask.question('Type yes to go ahead: ');
  ask.close(); console.log();
  return /^yes$/i.test(a.trim());
}

// Edits and settings given once are kept in custom/ and used for every build after. Each edits file adds to
// the ones before it, in the order they were given.
function custom() {
  if (opt.reset) { rmSync(CUSTOM_EDITS, { recursive: true, force: true }); rmSync(CUSTOM_SETTINGS, { force: true }); }
  mkdirSync(CUSTOM_EDITS, { recursive: true });
  const kept = () => readdirSync(CUSTOM_EDITS).filter((f) => /^\d{3}\.json$/.test(f)).sort().map((f) => join(CUSTOM_EDITS, f));
  if (opt.edits) {
    const text = readFileSync(resolve(opt.edits), 'utf8'), all = kept();
    if (!all.some((f) => readFileSync(f, 'utf8') === text)) writeFileSync(join(CUSTOM_EDITS, `${String(all.length + 1).padStart(3, '0')}.json`), text);
  }
  if (opt.settings) writeFileSync(CUSTOM_SETTINGS, readFileSync(resolve(opt.settings)));
  return { edits: kept().map(readEdits), settings: existsSync(CUSTOM_SETTINGS) ? readSettings(CUSTOM_SETTINGS) : null };
}

async function build(update) {
  if (update && !existsSync(join(SITE, 'manifest.json'))) throw new Error('There is no build to update yet. Run:  node atlas.mjs build');
  const data = locate(opt.data);
  mustBeClosed();
  const files = plan(data);
  for (const d of ['String', 'Map/Back', 'Map/Obj', 'Map/Tile', 'Mob/_Canvas', 'Npc']) if (!files.some((f) => f.dir === d)) throw new Error(`No data files in ${d}. The game's files may be laid out differently from what this script knows, or not fully installed.`);
  explain(data, files);
  if (opt['dry-run']) { console.log('Dry run: folder names and file sizes were looked at; no game file was opened and nothing was written.'); return; }
  if (opt.edits) readEdits(resolve(opt.edits)); // refuse a wrong file before starting
  if (opt.settings) readSettings(resolve(opt.settings));
  if (!(await agreed())) { console.log('Nothing was done.'); return; }

  const t0 = Date.now(), say = (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s] ${s}`);
  const stopNow = () => { cleanUp(); process.exit(130); };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, stopNow);
  process.on('exit', cleanUp);
  mkdirSync(STATE, { recursive: true }); mkdirSync(SITE, { recursive: true });
  let result;
  const { edits, settings } = custom();
  try {
    process.env.ATLAS_SRC = copy(data, files);
    say('copied; the game folder is not used from here on');
    const [{ build: run }, { backdrop }, { icons }, { writePage }] = await Promise.all([import('./build/build.mjs'), import('./build/backdrop.mjs'), import('./build/icons.mjs'), import('./build/page.mjs')]);
    const layout = loadLayout(), odd = [];
    result = await run({
      out: SITE, layout, defaults: settings, say,
      before: (sizeOf) => { for (const e of edits) { const r = applyEdits(layout, e, sizeOf); odd.push(...r.odd.map((x) => `edits: ${x}`)); say(`your edits: ${Object.entries(r.done).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'nothing to change'}`); } },
    });
    result.odd.push(...odd);
    Object.assign(result.manifest, await backdrop(SITE, result.manifest));
    writeFileSync(join(SITE, 'manifest.json'), JSON.stringify(result.manifest));
    await icons(SITE);
    writePage(SITE);
    result.layout = layout;
  } finally { cleanUp(); }
  say('temporary copies deleted');
  await finish(result, update);
}

async function finish({ manifest: M, odd, fresh, layout }, update) {
  const { compare, loadSnapshot, saveSnapshot, snapshot, verify } = await import('./build/report.mjs');
  const file = join(STATE, 'last.json'), was = loadSnapshot(file), now = snapshot(M, SITE), { check, stop } = verify(M, layout, SITE, was);
  const show = (title, list, n = 40) => { if (!list.length) return; console.log(`  ${title}: ${list.length}`); for (const x of list.slice(0, n)) console.log(`    ${x}`); if (list.length > n) console.log(`    and ${list.length - n} more`); };
  if (was) {
    const c = compare(was, now);
    console.log('\nSince the last build');
    show('new maps', c.maps.add); show('removed maps', c.maps.gone); show('changed maps', c.maps.changed);
    show('new mobs', c.mobs.add); show('removed mobs', c.mobs.gone); show('new NPCs', c.npcs.add); show('removed NPCs', c.npcs.gone);
    if (![...Object.values(c.maps), ...Object.values(c.mobs), ...Object.values(c.npcs)].flat().length) console.log('  nothing changed');
  }
  if (fresh.length) console.log(`\n${fresh.length} map(s) have no place in the layout yet. They are hidden, in the block of unused maps at the bottom right.\nTo place one: turn on Hidden maps and Edit mode in the page, press X over it to show it, drag it into place, and use Export edits.`);
  if (odd.length + check.length) { console.log('\nWorth a look'); for (const x of [...odd, ...check].slice(0, 40)) console.log(`  ${x}`); }
  if (stop.length) { console.log('\nPROBLEMS'); for (const x of stop) console.log(`  ${x}`); throw new Error('The build has problems, so it may not work properly.'); }
  saveSnapshot(file, now);
  console.log(`\n${update ? 'Updated' : 'Built'}: ${M.maps.length} maps, ${now.mobs.length} mobs, ${now.npcs.length} NPCs, ${size(folder(SITE))} in ${here(SITE)}.\nOpen it with:  node atlas.mjs serve`);
}
const folder = (d) => readdirSync(d, { withFileTypes: true }).reduce((a, f) => a + (f.isDirectory() ? folder(join(d, f.name)) : statSync(join(d, f.name)).size), 0);

const commands = {
  help: () => console.log(HELP),
  build: () => build(false),
  update: () => build(true),
  async page() {
    if (!existsSync(join(SITE, 'manifest.json'))) throw new Error('Build first:  node atlas.mjs build');
    (await import('./build/page.mjs')).writePage(SITE);
    console.log('The page was put together again.');
  },
  async serve() {
    if (!existsSync(join(SITE, 'manifest.json'))) throw new Error('Build first:  node atlas.mjs build');
    const port = +(opt.port ?? 8420);
    await serve(SITE, port);
    console.log(`Classic Atlas is at  http://127.0.0.1:${port}/  (only on this computer). Ctrl+C stops it.`);
  },
  merge() {
    if (!arg) throw new Error('Say which file:  node atlas.mjs merge classic-atlas-edits.json');
    if (!existsSync(join(SITE, 'manifest.json'))) throw new Error('Build first, so the sizes of the maps are known:  node atlas.mjs build');
    const M = JSON.parse(readFileSync(join(SITE, 'manifest.json'), 'utf8')), sizes = new Map(M.maps.map((m) => [m.id, m.r.slice(2)]));
    const D = loadLayout(), r = applyEdits(D, readEdits(resolve(arg)), (id) => sizes.get(id) ?? null);
    saveLayout(D);
    for (const x of r.odd) console.log(`  not used: ${x}`);
    console.log(`Written into data/: ${Object.entries(r.done).map(([k, n]) => `${n} ${k}`).join(', ')}. Build again to see it.`);
  },
  clean() { rmSync(WORK, { recursive: true, force: true }); console.log(`Deleted ${here(WORK)}. ${here(CUSTOM)} and ${here(ART)} were kept.`); },
};

try {
  if (opt.help) commands.help();
  else if (!commands[cmd]) { console.log(HELP); throw new Error(`There is no command "${cmd}".`); }
  else await commands[cmd]();
} catch (e) {
  console.error(`\nSTOPPED: ${e.message}`);
  process.exitCode = 1;
}
