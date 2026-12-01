// Turns the copied data into the list of maps the build works from.
import { readFileSync } from 'node:fs';
import { img } from './read.mjs';
import { mapIds, mapData, frame } from './scene.mjs';
const FIX = JSON.parse(readFileSync(new URL('../data/fixes.json', import.meta.url), 'utf8'));
const pad = (v) => String(v).padStart(9, '0');
const vals = (o) => Object.values(o ?? {}).filter((v) => v && typeof v === 'object');
const mobStr = img('String/Mob.img'), npcStr = img('String/Npc.img');
const nameOf = (t, id) => (t[String(+id)] ?? t[id])?.name?.trim() || `#${+id}`;
export const mobName = (id) => nameOf(mobStr, id);
const mapNames = {};
for (const g of vals(img('String/Map.img'))) for (const [k, v] of Object.entries(g)) if (v && typeof v === 'object') mapNames[pad(k)] = v.mapName?.trim();

// Kills per hour: an estimate. A map holds up to "cap" mobs at once (from its size and spawn rate);
// half are killed per 7.56 s wave, with 40% uptime, shared out by spawn points. Mobs on their own
// longer timer are counted by that timer instead.
const WAVE = 7.56, SHARE = 0.5, UPTIME = 0.4;
function killRates(g, F, mobs) {
  const regular = mobs.filter((m) => (m.t ?? 0) >= 0 && (m.t ?? 0) <= WAVE);
  const cap = Math.max(1, Math.min(40, regular.length, Math.floor((F.w + 60) * Math.max(600, F.h - 600) * (g.info.mobRate ?? 1) / 140000 + 1e-4)));
  const out = new Map();
  for (const m of mobs) {
    const e = out.get(m.n) ?? out.set(m.n, [0, 0]).get(m.n); e[0]++;
    const t = m.t ?? 0;
    if (t > WAVE) e[1] += (3600 / t) * SHARE * UPTIME;
    else if (t >= 0) e[1] += ((cap / regular.length) * SHARE * UPTIME * 3600) / WAVE;
  }
  return [...out].map(([n, [c, r]]) => [n, c, r < 10 ? +r.toFixed(1) : Math.round(r)]);
}

function floors(g, F) {
  const all = [];
  const walk = (o, key) => { for (const [k, v] of Object.entries(o ?? {})) if (v && typeof v === 'object') { if ('x1' in v) all.push({ ...v, id: +k }); else walk(v, k); } };
  walk(g.foothold);
  const byId = new Map(all.map((f) => [f.id, f])), done = new Set(), out = [];
  const starts = [...all.filter((f) => !byId.has(f.prev)), ...all];
  for (const s of starts) {
    if (done.has(s)) continue;
    const pl = [s.x1 + F.cx, s.y1 + F.cy];
    for (let f = s; f && !done.has(f); f = byId.get(f.next)) {
      const ex = pl[pl.length - 2], ey = pl[pl.length - 1];
      if (f.x1 + F.cx !== ex || f.y1 + F.cy !== ey) break;
      done.add(f); pl.push(f.x2 + F.cx, f.y2 + F.cy);
    }
    if (pl.length > 2) out.push(pl); else done.add(s);
  }
  for (const l of vals(g.ladderRope)) if (l.y1 != null) out.push([l.x + F.cx, l.y1 + F.cy, l.x + F.cx, l.y2 + F.cy]); // ropes and ladders
  return out;
}

export function readMaps() {
  const skip = new Set(FIX.skip), maps = [], problems = [];
  const ids = mapIds().filter((id) => !skip.has(id));
  const known = new Set(ids);
  for (const id of ids) {
    try {
      const g = mapData(id), F = frame(g);
      if (!F) { problems.push(`${id}: no size`); continue; }
      const at = (o) => ({ x: o.x + F.cx, y: o.y + F.cy });
      const ports = vals(g.portal), portals = [], raw = [];
      for (const p of ports) {
        if (p.tm == null || p.tm === 999999999) continue;
        const to = pad(p.tm);
        if (to !== id) { portals.push({ to, label: '', ...at(p) }); continue; }
        const t = p.tn && ports.find((q) => q.pn === p.tn);
        if (t && t !== p) raw.push([p, t]);
      }
      const warps = [], seen = new Set();
      for (const [a, b] of raw) {
        const k = [a.x, a.y, b.x, b.y].join(), r = [b.x, b.y, a.x, a.y].join();
        if (seen.has(k) || seen.has(r)) continue;
        seen.add(k);
        const two = raw.some(([c, d]) => c.x === b.x && c.y === b.y && d.x === a.x && d.y === a.y);
        const kind = FIX.warpKinds.find((w) => w[0] === id && w[1] === a.pn)?.[2] ?? 0;
        const A = at(a), B = at(b);
        warps.push([A.x, A.y, B.x, B.y, kind, two ? 1 : 0]);
      }
      const life = vals(g.life).filter((l) => l.id);
      const pos = (l) => ({ x: l.x + F.cx, y: (l.cy ?? l.y) + F.cy });
      const mobs = life.filter((l) => l.type === 'm').map((l) => ({ n: nameOf(mobStr, l.id), ...pos(l), t: l.mobTime ?? 0 }));
      const npcs = life.filter((l) => l.type === 'n').map((l) => ({ n: nameOf(npcStr, l.id), ...pos(l) }));
      const mobKinds = killRates(g, F, mobs);
      const lim = g.info.fieldLimit ?? 0, rm = pad(g.info.returnMap ?? 999999999);
      const pics = ports.filter((p) => p.pt === 2 && p.tm !== 999999999 && !(p.image && p.image !== 'default')).map((p) => [pad(p.tm), p.x + F.cx, p.y + F.cy]);
      const times = {}; // mob -> its respawn times
      for (const l of vals(g.life)) if (l.type === 'm' && l.id) (times[nameOf(mobStr, l.id)] ??= new Set()).add(l.mobTime ?? 0);
      maps.push({
        id, name: FIX.names[id] ?? mapNames[id] ?? id, view: 'Scene', w: F.w, h: F.h, img: null, portals,
        mobs: mobs.map(({ n, x, y }) => ({ n, x, y })), mobKinds, pics, times, rate: g.info.mobRate, floors: floors(g, F), warps, npcs,
        spawns: ports.filter((p) => p.pn === 'sp').map((p) => { const a = at(p); return [a.x, a.y]; }),
        returns: lim & 0x20 ? 'none' : FIX.townOf[rm] ?? rm,
      });
    } catch (e) { problems.push(`${id}: ${e.message}`); }
  }
  for (const m of maps) m.portals = m.portals.filter((p) => known.has(p.to));
  return { maps, problems };
}
