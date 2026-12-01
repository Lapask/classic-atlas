// What changed since the last build, and whether the hand-made layout still fits.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
export function snapshot(M, out) {
  const life = read(join(out, 'life.json')), npcs = read(join(out, 'npcs.json'));
  return {
    maps: Object.fromEntries(M.maps.map((m) => [m.id, { n: m.n, size: m.r.slice(2).join('x'), picture: m.img, mobs: JSON.stringify(m.mb ?? []), portals: JSON.stringify(m.p), returns: m.rg }])),
    mobs: [...new Set([...life.n.filter(Boolean), ...M.maps.flatMap((m) => (m.mb ?? []).map((x) => x[0]))])].sort(),
    npcs: [...new Set(npcs.map((n) => n[0]))].sort(),
  };
}
export function compare(was, now) {
  const add = [], gone = [], changed = [];
  for (const [id, m] of Object.entries(now.maps)) {
    const o = was.maps[id];
    if (!o) { add.push(`${m.n} (${id})`); continue; }
    const d = ['n', 'size', 'picture', 'mobs', 'portals', 'returns'].filter((k) => o[k] !== m[k]).map((k) => (k === 'n' ? 'name' : k));
    if (d.length) changed.push(`${m.n} (${id}): ${d.join(', ')}`);
  }
  for (const [id, m] of Object.entries(was.maps)) if (!now.maps[id]) gone.push(`${m.n} (${id})`);
  const diff = (a, b) => a.filter((x) => !b.includes(x));
  return { maps: { add, gone, changed }, mobs: { add: diff(now.mobs, was.mobs), gone: diff(was.mobs, now.mobs) }, npcs: { add: diff(now.npcs, was.npcs), gone: diff(was.npcs, now.npcs) } };
}

// { check: worth a look, stop: the build should not be used }
export function verify(M, D, out, was) {
  const check = [], stop = [], ids = new Set(M.maps.map((m) => m.id)), size = Object.fromEntries(M.maps.map((m) => [m.id, [m.iw, m.ih]]));
  const gone = Object.keys(D.positions).filter((id) => !ids.has(id));
  if (gone.length) check.push(`${gone.length} map(s) in data/positions.json are not in the game files: ${gone.slice(0, 8).join(', ')}${gone.length > 8 ? '...' : ''}`);
  for (const id of D.layout.locked) if (!ids.has(id)) stop.push(`a fixed town is missing: ${id}`);
  const inside = (id, p, what) => { if (p && size[id] && (p[0] < 0 || p[1] < 0 || p[0] > size[id][0] || p[1] > size[id][1])) check.push(`${what} is now outside its map (${id})`); };
  for (const p of D.links.portals) inside(p.map, p.at, `an added portal to ${p.to}`);
  for (const n of D.links.npc) { inside(n.from, n.at, `${n.npc}'s spot`); inside(n.to, n.arrive, `${n.npc}'s arrival spot`); }
  for (const e of D.links.lines) { inside(e.a, e.aAt, 'a line end'); inside(e.b, e.bAt, 'a line end'); }
  for (const m of M.maps) { const f = join(out, 'packs', `${m.img}.bin`); if (!existsSync(f) || statSync(f).size !== m.pk.reduce((a, b) => a + b, 0)) stop.push(`no picture for ${m.n}`); }
  if (was && M.maps.length < Object.keys(was.maps).length * 0.9) stop.push(`only ${M.maps.length} maps, there were ${Object.keys(was.maps).length}: is the game fully installed?`);
  return { check, stop };
}
export const loadSnapshot = (f) => (existsSync(f) ? read(f) : null);
export const saveSnapshot = (f, s) => writeFileSync(f, JSON.stringify(s));
