// Nothing here needs the game.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT, TEMP } from '../build/paths.mjs';
import { dataIn, locate, usualPlaces } from '../build/locate.mjs';
import { pick, running } from '../build/guard.mjs';
import { cleanUp, copy, plan } from '../build/copy.mjs';
import { applyEdits, loadLayout, readEdits, readSettings } from '../build/edits.mjs';
import { placeMaps } from '../build/place.mjs';
import { compare } from '../build/report.mjs';
import { writePage } from '../build/page.mjs';
import { robots, siteFiles } from '../site/hosting.mjs';

const dir = (t) => { const d = mkdtempSync(join(tmpdir(), 'atlas-test-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const fakeGame = (d) => { const p = join(d, 'appdata', 'Data'); for (const x of ['Map/Back', 'Npc', 'Mob/_Canvas', 'String']) mkdirSync(join(p, x), { recursive: true }); for (const f of ['Map/Back/Back_000.wz', 'Npc/Npc_000.wz', 'Npc/Npc_000.ms', 'Npc/readme.txt', 'String/String_000.wz', 'String/Other_000.wz']) writeFileSync(join(p, f), 'x'.repeat(10)); return p; };

test('finds the data folder from any folder above it', (t) => {
  const d = dir(t), p = fakeGame(d);
  for (const x of [p, join(d, 'appdata'), d]) assert.equal(dataIn(x), p);
  assert.throws(() => locate(join(d, 'nope')), /no folder/);
  assert.throws(() => locate(join(d, 'appdata', 'Data', 'Map')), /doesn't look like/);
});
test('knows the usual places on each system', () => {
  assert.ok(usualPlaces('win32', { SystemDrive: 'C:', ProgramFiles: 'C:\\Program Files' }).length > 5);
  assert.ok(Array.isArray(usualPlaces('linux', {}, '/nowhere')));
});
test('copies only the needed files, changes nothing, and cleans up', (t) => {
  const d = dir(t), p = fakeGame(d), files = plan(p);
  assert.deepEqual(files.map((f) => f.from.slice(p.length + 1).replaceAll('\\', '/')).sort(), ['Map/Back/Back_000.wz', 'Npc/Npc_000.wz', 'String/String_000.wz']);
  const before = readFileSync(join(p, 'Npc/Npc_000.wz'), 'utf8');
  if (running().length) { t.skip('the game is open'); return; }
  const to = copy(p, files);
  assert.ok(to.startsWith(TEMP) && existsSync(join(to, 'Npc', 'Npc_000.wz')));
  cleanUp();
  assert.ok(!existsSync(TEMP));
  assert.equal(readFileSync(join(p, 'Npc/Npc_000.wz'), 'utf8'), before);
});
test('stops when a file changes while it is copied', (t) => {
  const d = dir(t), p = fakeGame(d), files = plan(p);
  if (running().length) { t.skip('the game is open'); return; }
  files[0].size++;
  assert.throws(() => copy(p, files), /changed while/);
  cleanUp();
});
test('notices the game', () => {
  assert.equal(pick('"MapleStory.exe","1234","Console"\n"chrome.exe","1","Console"', 'win32').length, 1);
  assert.equal(pick('"nexon_launcher.exe","1","Console"', 'win32').length, 1);
  assert.equal(pick('C:\\game\\MapleStory.exe\n/usr/bin/vim', 'darwin').length, 1);
  assert.equal(pick('/bin/zsh -c echo maplestory.exe', 'darwin').length, 0);
});

const world = () => { const D = loadLayout(); return { D, maps: Object.keys(D.positions).map((id) => ({ id, w: 2000, h: 1000 })) }; };
test('every map in the layout gets a place, and new ones are hidden in the unused block', () => {
  const { D, maps } = world(), a = placeMaps(maps.map((m) => ({ ...m })), D);
  assert.equal(a.fresh.length, 0);
  const all = [...maps, { id: '010999001', w: 3000, h: 1500 }, { id: '020000000', w: 1800, h: 900 }], b = placeMaps(all, D);
  assert.deepEqual(b.fresh, ['010999001', '020000000']);
  for (const id of b.fresh) { assert.ok(b.hidden.has(id) && b.block.includes(id)); const m = all.find((x) => x.id === id); assert.ok(Number.isFinite(m.x) && Number.isFinite(m.y)); }
  const known = all.filter((m) => !b.fresh.includes(m.id)), fresh = all.filter((m) => b.fresh.includes(m.id));
  for (const f of fresh) for (const m of all) if (m !== f) assert.ok(f.x + f.w <= m.x || m.x + m.w <= f.x || f.y + f.h <= m.y || m.y + m.h <= f.y, `${f.id} is on top of ${m.id}`);
  const A = known.find((m) => m.id === D.layout.anchor), o = maps.find((m) => m.id === D.layout.anchor);
  assert.ok(A && o);
});
test('edits are laid over the layout', () => {
  const { D } = world(), sizeOf = (id) => (D.positions[id] || id === '020000000' ? [2000, 1000] : null);
  const E = { anchor: { id: D.layout.anchor, x: 0, y: 0, w: 2000, h: 1000 }, moves: [{ id: '010000000', x: 5000, y: 100 }, { id: D.layout.locked[0], x: 1, y: 1 }, { id: '555', x: 0, y: 0 }], hidden: ['010002090'], shown: [{ id: '020000000', x: 9000, y: 0 }], returnTown: [], banners: [{ on: '000', dx: 1, dy: 2 }] };
  const locked = [...D.positions[D.layout.locked[0]]], r = applyEdits(D, E, sizeOf);
  assert.deepEqual(D.positions['010000000'], [5000, 100]);
  assert.deepEqual(D.positions['020000000'], [9000, 0]);
  assert.deepEqual(D.positions[D.layout.locked[0]], locked);
  assert.deepEqual(D.hidden, ['010002090']);
  assert.deepEqual(D.banners['000'], [1, 2]);
  assert.equal(r.odd.length, 1);
  assert.throws(() => applyEdits(D, { ...E, anchor: { id: '1' } }, sizeOf), /made around/);
});
test('wrong files are refused', (t) => {
  const d = dir(t), f = join(d, 'a.json');
  writeFileSync(f, '{"hello":1}');
  assert.throws(() => readEdits(f), /isn't an edits file/);
  assert.throws(() => readSettings(f), /isn't a settings file/);
  writeFileSync(f, JSON.stringify({ type: 'Classic Atlas settings', options: { mobs: false, edit: true, lineW: 2, bad: {} } }));
  assert.deepEqual(readSettings(f), { mobs: false, lineW: 2 });
});
test('an update says what is new', () => {
  const m = (n) => ({ n, size: '1x1', picture: 'a', mobs: '', portals: '', returns: '' });
  const c = compare({ maps: { 1: m('One'), 2: m('Two') }, mobs: ['Snail'], npcs: [] }, { maps: { 1: { ...m('One'), picture: 'b' }, 3: m('Three') }, mobs: ['Snail', 'Stump'], npcs: ['Roger'] });
  assert.deepEqual([c.maps.add, c.maps.gone, c.maps.changed], [['Three (3)'], ['Two (2)'], ['One (1): picture']]);
  assert.deepEqual([c.mobs.add, c.npcs.add], [['Stump'], ['Roger']]);
});
test('the page is put together and is valid JavaScript', (t) => {
  const d = dir(t);
  writePage(d, { data: 'https://example.test/', scrambled: true });
  writeFileSync(join(d, 'v.mjs'), readFileSync(join(d, 'viewer.js')));
  assert.equal(spawnSync(process.execPath, ['--check', join(d, 'v.mjs')]).status, 0);
  assert.match(readFileSync(join(d, 'index.html'), 'utf8'), /href="https:\/\/example\.test\/favicon\.ico"/);
  siteFiles(d);
  writeFileSync(join(d, 'w.mjs'), readFileSync(join(d, '_worker.js')));
  assert.equal(spawnSync(process.execPath, ['--check', join(d, 'w.mjs')]).status, 0);
  assert.match(robots(), /GPTBot/);
});
test('without a yes, nothing happens', (t) => {
  const d = dir(t); fakeGame(d);
  const r = spawnSync(process.execPath, [join(ROOT, 'atlas.mjs'), 'build', '--data', d], { encoding: 'utf8', input: '' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /STOPPED/);
});
