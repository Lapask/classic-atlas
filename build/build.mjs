// Builds the page's data from the temporary copies. Output, all in work/site:
//   manifest.json            every map's place on the plane, name, portals, picture and zoom levels
//   atlas/sheet-N.webp       thumbnails of all maps in a few sheets (drawn when zoomed out)
//   packs/<picture>.bin      each picture as 512 px tiles at every zoom level, all in one file
//   mask/<id>.webp           where a map's platforms and objects are
//   ov/<id>.json             floor lines, shortcuts, mob and NPC spots, loaded only when zoomed in
//   life.webp, life.json     one picture of each mob and NPC, and where they stand
//   npcs.json, portal*.webp  the NPC list for searching, and the portal picture
// World units are game pixels: a picture is placed at its native size, so zoom 1 is full detail.
import { createHash } from 'node:crypto';
import { cpus } from 'node:os';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import sharp from 'sharp';
import { mobName, readMaps } from './maps.mjs';
import { lifeOf, mapData, missing } from './scene.mjs';
import { portalPictures } from './portals.mjs';
import { placeMaps, GAP } from './place.mjs';

const TILE = 512;        // tile size in pixels
const THUMB = 256;       // long side of a map's thumbnail
const SHEET = 2048;      // thumbnail sheet size
const CAT = Object.freeze({ '000': 'Maple Island', '010': 'Victoria Island', '080': 'Free Market & PQ', '088': 'Event', '089': 'Event', '090': 'Special', '099': 'Special', '900': 'Special' });
const levelsFor = (w, h) => Math.max(0, Math.ceil(Math.log2(Math.max(w, h) / TILE))); // zoom levels down to one tile

// Featured maps are drawn larger, with a clear circle round them; everything on them scales too.
function feature(maps, F) {
  const S = F.scale ?? 1, sc = (v) => +(v * S).toFixed(1);
  for (const id of F.ids ?? []) {
    const m = maps.find((x) => x.id === id);
    if (!m) continue;
    m.w = Math.round(m.w * S); m.h = Math.round(m.h * S); m.scale = S;
    for (const p of m.portals) { p.x = sc(p.x); p.y = sc(p.y); }
    for (const o of [...m.mobs, ...m.npcs]) { o.x = sc(o.x); o.y = sc(o.y); }
    m.floors = m.floors.map((pl) => pl.map(sc));
    m.warps = m.warps.map((w) => [...w.slice(0, 4).map(sc), ...w.slice(4)]);
    m.spawns = m.spawns.map((p) => p.map(sc));
    m.padR = Math.round(Math.hypot(m.w, m.h) / 2 + (F.padding ?? GAP * 2));
  }
}

async function drawPictures(maps, OUT, say, odd) {
  const sizesF = join(OUT, '..', 'state', 'sizes.json'); // tile sizes of pictures already cut
  const SIZES = existsSync(sizesF) ? JSON.parse(readFileSync(sizesF, 'utf8')) : {};
  let done = 0, made = 0;
  const queue = [...maps], workers = Math.max(1, Math.min(4, cpus().length - 2));
  await Promise.all(Array.from({ length: workers }, () => new Promise((ok, bad) => {
    const w = new Worker(new URL('./picture.mjs', import.meta.url), { workerData: { OUT, TILE, THUMB, FORCE: false, SIZES } });
    let m = null;
    const next = () => { m = queue.shift(); if (m) w.postMessage(m.id); else { w.terminate(); ok(); } };
    w.on('message', (r) => {
      for (const [p, why] of r.why) missing.set(p, why);
      m.img = r.img; m.thumbPng = Buffer.from(r.thumb); SIZES[r.img.key] = r.sizes; if (r.made) made++;
      done++;
      if (done % 50 === 0 || done === maps.length) say(`drawing maps: ${done} of ${maps.length}`);
      next();
    });
    w.on('error', (e) => bad(new Error(`map ${m?.id}: ${e.message}`)));
    next();
  })));
  const keep = new Set(maps.map((m) => m.img.key)), ids = new Set(maps.map((m) => m.id));
  for (const f of readdirSync(join(OUT, 'packs'))) if (!keep.has(f.replace('.bin', ''))) rmSync(join(OUT, 'packs', f), { recursive: true, force: true });
  for (const f of readdirSync(join(OUT, 'mask'))) if (!ids.has(f.replace('.webp', ''))) rmSync(join(OUT, 'mask', f));
  for (const k of Object.keys(SIZES)) if (!keep.has(k)) delete SIZES[k];
  writeFileSync(sizesF, JSON.stringify(SIZES));
  say(`pictures: ${made} new or changed`);
  for (const [p, why] of missing) odd.push(`not drawn: ${p} (${why})`);
  return SIZES;
}

async function drawThumbnails(maps, OUT, say) {
  const thumbs = [];
  for (const m of maps) {
    if (!m.img) continue;
    const s = THUMB / Math.max(m.img.w, m.img.h);
    thumbs.push({ m, w: Math.max(1, Math.round(m.img.w * s)), h: Math.max(1, Math.round(m.img.h * s)) });
  }
  thumbs.sort((a, b) => b.h - a.h);
  const sheets = [];
  {
    let sheet = null, x = 0, y = 0, rowH = 0;
    const P = 2; // padding so linear filtering never bleeds a neighbour in
    for (const t of thumbs) {
      if (!sheet || x + t.w + P > SHEET) { x = P; y += rowH + P; rowH = 0; }
      if (!sheet || y + t.h + P > SHEET) { sheet = { items: [] }; sheets.push(sheet); x = P; y = P; rowH = 0; }
      t.sheet = sheets.length - 1; t.x = x; t.y = y;
      sheet.items.push(t);
      x += t.w + P; rowH = Math.max(rowH, t.h);
    }
  }
  for (let i = 0; i < sheets.length; i++) {
    const comps = await Promise.all(sheets[i].items.map(async (t) => ({
      input: t.m.thumbPng,
      left: t.x, top: t.y,
    })));
    await sharp({ create: { width: SHEET, height: SHEET, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(comps).webp({ quality: 85 }).toFile(join(OUT, 'atlas', `sheet-${i}.webp`));
    // a quarter-size copy the viewer shows first, so the maps appear before the sharp sheet is in
    await sharp(join(OUT, 'atlas', `sheet-${i}.webp`)).resize(SHEET / 4, SHEET / 4).webp({ quality: 75, effort: 6 }).toFile(join(OUT, 'atlas', `small-${i}.webp`));
  }
  say(`atlas: ${thumbs.length} thumbnails in ${sheets.length} sheet(s)`);

  return { sheets, thumbs };
}

// life.json:
//   s: [x, y, w, h, feet x, feet y] in life.webp for each kind
//   n: each kind's mob name, empty for NPCs
//   m: map -> flat list of [kind, x, y, flags] in picture pixels; flags 1 = turned round, 2 = NPC, 4 = flies
async function drawLife(maps, OUT, say) {
  const kinds = new Map();
  for (const m of maps) for (const l of m.life ?? []) {
    if (kinds.has(l.key)) continue;
    const { s } = l; let x0 = s.w, y0 = s.h, x1 = -1, y1 = -1;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.px[(y * s.w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = y; }
    if (x1 < 0) continue;
    kinds.set(l.key, { l, w: x1 - x0 + 1, h: y1 - y0 + 1, x0, y0 });
  }
  const P = 8, LW = 2048, list = [...kinds.values()].sort((a, b) => b.h - a.h);
  let x = P, y = P, rowH = 0;
  for (const k of list) { if (x + k.w + P > LW) { x = P; y += rowH + P; rowH = 0; } k.x = x; k.y = y; x += k.w + P; rowH = Math.max(rowH, k.h); }
  const LH = y + rowH + P, comps = [];
  list.forEach((k, i) => {
    k.i = i; const { s } = k.l, px = Buffer.alloc(k.w * k.h * 4);
    for (let r = 0; r < k.h; r++) s.px.copy(px, r * k.w * 4, ((k.y0 + r) * s.w + k.x0) * 4, ((k.y0 + r) * s.w + k.x0 + k.w) * 4);
    comps.push({ input: px, raw: { width: k.w, height: k.h, channels: 4 }, left: k.x, top: k.y });
  });
  await sharp({ create: { width: LW, height: LH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comps).webp({ lossless: true, effort: 6 }).toFile(join(OUT, 'life.webp'));
  const out = {}; let n = 0;
  for (const m of maps) {
    const v = (m.life ?? []).filter((l) => kinds.has(l.key)).flatMap((l) => [kinds.get(l.key).i, Math.round(l.x), Math.round(l.y), l.f | ((l.kind & 1) << 1) | ((l.kind & 2) << 1)]);
    if (v.length) { out[m.id] = v; n += v.length / 4; }
  }
  writeFileSync(join(OUT, 'life.json'), JSON.stringify({ w: LW, h: LH, s: list.map((k) => [k.x, k.y, k.w, k.h, k.l.ax - k.x0, k.l.ay - k.y0]), n: list.map((k) => (k.l.kind & 1 ? '' : mobName(k.l.id))), m: out }));
  say(`mobs and NPCs: ${n} of ${list.length} kinds, ${LW}x${LH}`);
}

// Portals the game data doesn't have, NPCs that take you to another map, and lines edited by hand.
function handMade(maps, byId, D, say, odd) {
  const npcLinks = [];
  const lineEdits = []; // [map, map, x, y | null, x, y | null, hidden, guess | null, note]
  const S = (m) => m.scale ?? 1;
  const spawnOf = (m) => m.spawns[0] ?? [m.w / 2, m.h / 2];
  let np = 0;
  for (const P of D.links.portals ?? []) {
    const m = byId.get(P.map);
    if (!m || !byId.has(P.to)) { odd.push(`links.json portal: unknown map ${P.map} or ${P.to}`); continue; }
    m.portals.push({ to: P.to, label: P.note ?? '', x: +(P.at[0] * S(m)).toFixed(1), y: +(P.at[1] * S(m)).toFixed(1), guess: !!P.guess, extra: true });
    np++;
  }
  for (const L of D.links.npc ?? []) {
    const a = byId.get(L.from), b = byId.get(L.to);
    if (!a || !b) { odd.push(`links.json npc: unknown map ${L.from} or ${L.to}`); continue; }
    let from = L.at ? [L.at[0] * S(a), L.at[1] * S(a)] : null;
    if (!from) {
      const n = a.npcs.find((x) => x.n === L.npc);
      if (!n) { odd.push(`links.json npc: no NPC "${L.npc}" in ${a.name}`); continue; }
      from = [n.x, n.y];
    }
    const to = L.arrive ? [L.arrive[0] * S(b), L.arrive[1] * S(b)] : spawnOf(b);
    npcLinks.push([a.id, +from[0].toFixed(1), +from[1].toFixed(1), b.id, +to[0].toFixed(1), +to[1].toFixed(1), L.label ?? '', L.npc ?? '', L.guess ? 1 : 0, L.hidden ? 1 : 0, L.note ?? '', ...(L.curve ? [L.curve] : [])]);
  }
  // Brown portal lines edited by hand: an end moved off its portal, or the line hidden.
  for (const E of D.links.lines ?? []) {
    const a = byId.get(E.a), b = byId.get(E.b);
    if (!a || !b) { odd.push(`links.json line: unknown map ${E.a} or ${E.b}`); continue; }
    const sc = (m, v) => v && [+(v[0] * S(m)).toFixed(1), +(v[1] * S(m)).toFixed(1)];
    const ea = sc(a, E.aAt), eb = sc(b, E.bAt);
    lineEdits.push([a.id, b.id, ea?.[0] ?? null, ea?.[1] ?? null, eb?.[0] ?? null, eb?.[1] ?? null, E.hidden ? 1 : 0, E.guess == null ? null : E.guess ? 1 : 0, E.note ?? '']);
  }
  say(`links.json: ${np} extra portals, ${npcLinks.length} NPC teleports, ${lineEdits.length} edited portal lines`);
  return { npcLinks, lineEdits };
}

export async function build({ out: OUT, layout: D, defaults, before, say }) {
  const odd = [];
  const { maps, problems } = readMaps();
  odd.push(...problems.map((p) => `left out: ${p}`));
  if (!maps.length) throw new Error('No maps were found in the data.');
  const byId = new Map(maps.map((m) => [m.id, m]));
  say(`read ${maps.length} maps`);
  feature(maps, D.layout.featured);
  before?.((id) => { const m = byId.get(id); return m ? [m.w, m.h] : null; }); // your own edits
  const { fresh, hidden, block } = placeMaps(maps, D);
  for (const d of ['packs', 'ov', 'atlas', 'mask']) mkdirSync(join(OUT, d), { recursive: true });

  const SIZES = await drawPictures(maps, OUT, say, odd);
  for (const m of maps) m.life = lifeOf(mapData(m.id));
  const { sheets, thumbs } = await drawThumbnails(maps, OUT, say);
  await drawLife(maps, OUT, say);
  const portalPic = await portalPictures(OUT);
  if (!portalPic) odd.push('the portal picture was not found');

  for (const m of maps) writeFileSync(join(OUT, 'ov', `${m.id}.json`), JSON.stringify({ floors: m.floors, mobs: m.mobs, warps: m.warps, npcs: m.npcs }));
  for (const f of readdirSync(join(OUT, 'ov'))) if (!byId.has(f.slice(0, 9))) rmSync(join(OUT, 'ov', f));
  const npcs = maps.flatMap((m) => m.npcs.map((n) => [n.n, m.id, n.x, n.y])), low = (s) => s.toLowerCase();
  npcs.sort((a, b) => (low(a[0]) < low(b[0]) ? -1 : low(a[0]) > low(b[0]) ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  writeFileSync(join(OUT, 'npcs.json'), JSON.stringify(npcs));

  const thumbOf = new Map(thumbs.map((t) => [t.m, [t.sheet, t.x, t.y, t.w, t.h]]));
  let W = 0, H = 0;
  for (const m of maps) { W = Math.max(W, m.x + m.w); H = Math.max(H, m.y + m.h); }
  const { npcLinks, lineEdits } = handMade(maps, byId, D, say, odd);
  // portal flags: 1 = the spot is a guess, 2 = added in links.json, 4 = has a portal picture
  const flags = (m, p) => {
    const k = m.scale ?? 1;
    return (p.guess ? 1 : 0) | (p.extra ? 2 : 0) | (m.pics.some(([to, x, y]) => to === p.to && Math.abs(p.x / k - x) < 3 && Math.abs(p.y / k - y) < 3) ? 4 : 0);
  };
  const times = (m) => Object.fromEntries(Object.entries(m.times).map(([n, t]) => [n, [...t].sort((a, b) => a - b)]).filter(([, t]) => t.length > 1 || t[0] !== 0));
  const has = (id) => byId.has(id), L = D.layout;
  const manifest = {
    v: 1,
    builtAt: new Date().toISOString(),
    tile: TILE,
    sheet: SHEET,
    sheets: sheets.length,
    // changes with the thumbnails, so a browser never pairs an old cached sheet with a new manifest
    sheetsV: sheets.reduce((h, _, i) => h.update(readFileSync(join(OUT, 'atlas', `sheet-${i}.webp`))), createHash('sha1')).digest('hex').slice(0, 10),
    world: [0, 0, W, H],
    ring: L.ring.filter(has),
    spokes: L.spokes.map((s) => s.filter(has)),
    npcLinks, // [from map, x, y, to map, x, y, label, NPC, guess, hidden, note, curve (bend points: dx, dy from each end)]
    lineEdits,
    // changes whenever the layout does, so the page drops moves saved against an older one
    layoutVersion: createHash('sha1').update(JSON.stringify(maps.map((m) => [m.id, m.x, m.y]))).digest('hex').slice(0, 12),
    anchor: L.anchor,
    locked: L.locked.filter(has), // maps that can't be dragged
    towns: L.towns.filter(has),
    center: L.center,
    hiddenGrid: block.length ? { pad: L.hiddenPad, ids: block } : null,
    cats: CAT,
    maps: maps.map((m) => ({
      id: m.id,
      n: m.name,
      r: [m.x, m.y, m.w, m.h],
      img: m.img.key,
      iw: m.img.w, ih: m.img.h,
      z: levelsFor(m.img.w, m.img.h),
      pk: SIZES[m.img.key], // length in bytes of each tile in the picture's file
      ...(m.padR ? { f: m.padR } : {}),
      t: thumbOf.get(m) ?? null,
      p: m.portals.map((p) => { const f = flags(m, p); return f ? [p.x, p.y, p.to, f] : [p.x, p.y, p.to]; }),
      ...(hidden.has(m.id) ? { hid: 1 } : {}),
      ...(D.returnTowns[m.id] ? { rt: D.returnTowns[m.id] } : {}),
      rg: m.returns, // where a return scroll takes you
      ...(m.spawns.length ? { sp: m.spawns[0] } : {}),
      ...(m.mobKinds.length ? { mb: m.mobKinds } : {}), // [name, spawn points, estimated kills an hour]
      ...(m.scale && m.scale !== 1 ? { sc: m.scale } : {}),
      ...(m.mobKinds.length && m.rate != null ? { mr: Math.round(m.rate * 100) / 100 } : {}),
      ...(m.mobKinds.length && Object.keys(times(m)).length ? { mt: times(m) } : {}),
    })),
    portalPic,
    banners: D.banners,
    ...(defaults && Object.keys(defaults).length ? { defaults } : {}),
  };
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));
  return { manifest, odd, fresh };
}
