// Layout data, and laying an "Export edits" file from the page over it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CUSTOM, DATA } from './paths.mjs';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const FILES = { positions: 'positions.json', hidden: 'hidden.json', returnTowns: 'return-towns.json', banners: 'banners.json', links: 'links.json', layout: 'layout.json' };

export function loadLayout(dir = DATA) { return Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, read(join(dir, f))])); }

export function readEdits(file) {
  let e; try { e = read(file); } catch (x) { throw new Error(`${file} can't be read: ${x.message}`); }
  if (!Array.isArray(e?.moves) || !e.anchor?.id) throw new Error(`${file} isn't an edits file. In the page, turn on Edit mode and use "Export edits".`);
  return e;
}
export function readSettings(file) {
  let s; try { s = read(file); } catch (x) { throw new Error(`${file} can't be read: ${x.message}`); }
  if (s?.type !== 'Classic Atlas settings' || !s.options || typeof s.options !== 'object') throw new Error(`${file} isn't a settings file. In the page, open Options and use "Export".`);
  const { edit, hud, ...o } = s.options; // these two never start switched on
  return Object.fromEntries(Object.entries(o).filter(([, v]) => ['boolean', 'number', 'string'].includes(typeof v)));
}
export const customFile = (name) => { const f = join(CUSTOM, name); return existsSync(f) ? f : null; };

// D: layout data, changed in place. sizeOf(id) -> [w, h] in world units, or null for an unknown map.
// Returns the things that could not be applied.
export function applyEdits(D, E, sizeOf) {
  const odd = [], done = { maps: 0, npc: 0, portals: 0, lines: 0, banners: 0, towns: 0 };
  if (E.anchor.id !== D.layout.anchor) throw new Error(`These edits were made around map ${E.anchor.id}, but this layout is built around ${D.layout.anchor}.`);
  const ax = E.anchor.x + E.anchor.w / 2, ay = E.anchor.y + E.anchor.h / 2;
  const place = (id, x, y) => {
    const s = sizeOf(id);
    if (!s) { odd.push(`map ${id} isn't in this build`); return; }
    if (D.layout.locked.includes(id)) return;
    D.positions[id] = [x + s[0] / 2 - ax, y + s[1] / 2 - ay]; done.maps++;
  };
  const hidden = new Set(E.hidden ?? D.hidden);
  for (const s of E.shown ?? []) { place(s.id, s.x, s.y); hidden.delete(s.id); } // maps the build had hidden, shown again
  for (const m of E.moves) place(m.id, m.x, m.y);
  D.hidden = [...hidden].sort();
  for (const r of E.returnTown ?? []) { if (r.town) D.returnTowns[r.id] = r.town; else delete D.returnTowns[r.id]; done.towns++; }
  for (const b of E.banners ?? []) { if (Number.isFinite(b.dx) && Number.isFinite(b.dy)) { D.banners[b.on] = [b.dx, b.dy]; done.banners++; } }

  const L = D.links; L.portals ??= []; L.npc ??= []; L.lines ??= [];
  for (const e of E.npcLinks ?? []) {
    const t = L.npc.find((x) => x.from === e.from && x.to === e.to && (x.npc ?? '') === (e.npc ?? ''));
    if (!t) { odd.push(`no NPC teleport ${e.from} ${e.npc} to ${e.to}`); continue; }
    if (e.at) t.at = e.at;
    if (e.arrive) t.arrive = e.arrive;
    if (e.at || e.arrive) delete t.guess;
    if (e.hidden === true) t.hidden = true; else if (e.hidden === false) delete t.hidden;
    if (e.guess === true) t.guess = true; else if (e.guess === false) delete t.guess;
    if (e.note) t.note = e.note; else if (e.note === '') delete t.note;
    done.npc++;
  }
  for (const e of E.portals ?? []) {
    const c = L.portals.filter((x) => x.map === e.map && x.to === e.to), t = c.find((x) => x.at[0] === e.was?.[0] && x.at[1] === e.was?.[1]) ?? c[0];
    if (!t) { odd.push(`no added portal ${e.map} to ${e.to}`); continue; }
    t.at = e.at; delete t.guess; done.portals++;
  }
  for (const e of E.lines ?? []) {
    const i = L.lines.findIndex((x) => (x.a === e.a && x.b === e.b) || (x.a === e.b && x.b === e.a));
    // a line marked sure again also clears "guess" on the added portals it ends on
    if (e.guess === false) for (const x of L.portals) if ((x.map === e.a && x.to === e.b) || (x.map === e.b && x.to === e.a)) delete x.guess;
    const entry = { a: e.a, b: e.b, ...(e.aAt ? { aAt: e.aAt } : {}), ...(e.bAt ? { bAt: e.bAt } : {}), ...(e.hidden ? { hidden: true } : {}), ...(e.guess != null ? { guess: !!e.guess } : {}), ...(e.note ? { note: e.note } : {}) };
    const empty = !e.aAt && !e.bAt && !e.hidden && !e.note && e.guess !== true; // back to the default
    if (i >= 0) { if (empty) L.lines.splice(i, 1); else L.lines[i] = entry; } else if (!empty) L.lines.push(entry);
    done.lines++;
  }
  return { odd, done };
}

const rows = (o) => (Array.isArray(o) ? (o.length ? `[\n${o.map((x) => ' ' + JSON.stringify(x)).join(',\n')}\n]\n` : '[]\n') : `{\n${Object.entries(o).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
export function saveLayout(D, dir = DATA) {
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(join(dir, FILES.positions), rows(sorted(D.positions)));
  writeFileSync(join(dir, FILES.hidden), rows(D.hidden));
  writeFileSync(join(dir, FILES.returnTowns), rows(sorted(D.returnTowns)));
  writeFileSync(join(dir, FILES.banners), rows(D.banners));
  writeFileSync(join(dir, FILES.links), `{\n${['portals', 'npc', 'lines'].map((k) => ` "${k}": [\n${D.links[k].map((x) => '  ' + JSON.stringify(x)).join(',\n')}\n ]`).join(',\n')}\n}\n`);
}
