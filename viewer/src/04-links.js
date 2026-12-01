// Portal links between maps (each connected pair once), from a portal to the portal that leads back.
const links = [];
{
  const seen = new Set();
  for (const a of maps) for (const p of a.portals) {
    const b = byId.get(p.to);
    if (!b || b === a) continue;
    const key = a.id < b.id ? a.id + b.id : b.id + a.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const q = b.portals.find((r) => r.to === a.id) ?? b.spawn; // no portal back: you arrive at the spawn point
    // Ends are read live, so a link follows its maps when they're dragged. oa / ob: an end moved by
    // hand (links.json "lines"), else the portal. off: the line is hidden.
    links.push({ key, a, b, pa: p, pb: q, oa: null, ob: null, oa0: null, ob0: null, off: false, off0: false,
      get ax() { return a.x + (this.oa ? this.oa[0] : p.x); }, get ay() { return a.y + (this.oa ? this.oa[1] : p.y); },
      get bx() { return b.x + (this.ob ? this.ob[0] : q.x); }, get by() { return b.y + (this.ob ? this.ob[1] : q.y); } });
  }
}
const linkByKey = new Map(links.map((L) => [L.key, L]));
// Hand edits to brown lines from the build: [map id, map id, x, y | null, x, y | null, hidden].
// A brown line is "unsure" (?) when a portal it ends on was added in links.json as a guess.
for (const L of links) { L.guess = L.guess0 = !!((L.pa.extra && L.pa.guess) || (L.pb.extra && L.pb.guess)); L.note = L.note0 = ''; }
for (const [ia, ib, ax, ay, bx, by, off, guess, note] of M.lineEdits ?? []) {
  const L = linkByKey.get(ia < ib ? ia + ib : ib + ia);
  if (!L) continue;
  const ea = ax == null ? null : [ax, ay], eb = bx == null ? null : [bx, by];
  [L.oa, L.ob] = L.a.id === ia ? [ea, eb] : [eb, ea];
  L.oa0 = L.oa; L.ob0 = L.ob; L.off = L.off0 = !!off;
  if (guess != null) L.guess = L.guess0 = !!guess;
  L.note = L.note0 = note ?? '';
}

// NPC teleports (from links.json): one-way, from the NPC to where you land in the other map.
const npcLinks = [];
for (const [fa, fx, fy, tb, tx, ty, label, npc, guess, off, note, curve] of M.npcLinks ?? []) {
  const a = byId.get(fa), b = byId.get(tb);
  if (!a || !b) continue;
  const L = { key: 'n' + a.id + b.id + npc, a, b, fx, fy, tx, ty, f0: [fx, fy], t0: [tx, ty], curve, label, npc, guess: !!guess,
    off: !!off, off0: !!off, // a hidden line isn't drawn or routed through; its end squares stay, faint
    guess0: !!guess, note: note ?? '', note0: note ?? '', // "?" = unsure, with an optional note for whoever checks it
    get ax() { return a.x + fx; }, get ay() { return a.y + fy; }, get bx() { return b.x + tx; }, get by() { return b.y + ty; } };
  npcLinks.push(L); a.npcOut.push(L);
}

// Where a "Return to Nearest Town" scroll sends you, from each map's own data. moves.json "returnTown"
// overrides it per map ("none" = scrolls don't work there); right-click a map in the viewer to set it.
const TOWNS = [
  { id: '010001000', name: 'Henesys', color: '#ff9a3c' },
  { id: '010002000', name: 'Ellinia', color: '#9be37a' },
  { id: '010004000', name: 'Perion', color: '#d2b48c' },
  { id: '010003000', name: 'Kerning City', color: '#d5d8dc' },
  { id: '010005000', name: 'Sleepywood', color: '#8a5a32' },
  { id: '010000000', name: 'Lith Harbor', color: '#8ecbff' },
  { id: '010006000', name: 'Forgotten Hollow', color: '#b07cff' },
].filter((t) => byId.has(t.id));
const townById = new Map(TOWNS.map((t) => [t.id, t]));
{
  for (const m of maps) {
    m.retEst = townById.has(m.rg) ? m.rg : 'none'; // where the game sends you
    m.ret0 = M.maps[m.i].rt ?? null; // set by hand in moves.json
    m.ret = m.ret0;
  }
}
const returnTown = (m) => (m.ret ?? m.retEst); // town id or 'none'

// The loop from layout.json (if any), drawn as a closed path through its maps' centres.
const ring = (M.ring ?? []).map((id) => byId.get(id)).filter(Boolean);
const ringCenter = byId.get(M.center);
for (const m of ring) m.onRing = true;
// The four towns on the loop stay put; every other map can be dragged.
for (const id of M.locked ?? []) { const m = byId.get(id); if (m) m.locked = true; }
if (ringCenter) ringCenter.onRing = true;
