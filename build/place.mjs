// Where each map goes. Known maps have a place in data/positions.json (the middle of the map, measured
// from the middle of the anchor town). A map without one is new: it is hidden and added to the block of
// unused maps in the bottom right, where Edit mode can show it and drag it into place.
export const GAP = 500; // world units between maps in the block, and half the margin round the world

export function placeMaps(maps, D) {
  const byId = new Map(maps.map((m) => [m.id, m])), A = byId.get(D.layout.anchor);
  if (!A) throw new Error(`The anchor town ${D.layout.anchor} is missing from the game data.`);
  const fresh = [];
  const hidden = new Set(D.hidden);
  for (const m of maps) {
    const p = D.positions[m.id];
    if (p) { m.cx = p[0]; m.cy = p[1]; } else { fresh.push(m); hidden.add(m.id); }
  }
  addToBlock(D.layout.unused.map((id) => byId.get(id)).filter((m) => m && D.positions[m.id]), fresh, maps.filter((m) => D.positions[m.id]));
  let x0 = Infinity, y0 = Infinity;
  for (const m of maps) { x0 = Math.min(x0, m.cx - m.w / 2); y0 = Math.min(y0, m.cy - m.h / 2); }
  for (const m of maps) { m.x = Math.round(m.cx - m.w / 2 - x0 + GAP * 2); m.y = Math.round(m.cy - m.h / 2 - y0 + GAP * 2); }
  return { fresh: fresh.map((m) => m.id), hidden, block: [...D.layout.unused.filter((id) => byId.has(id)), ...fresh.map((m) => m.id)] };
}

const box = (list) => list.reduce((b, m) => [Math.min(b[0], m.cx - m.w / 2), Math.min(b[1], m.cy - m.h / 2), Math.max(b[2], m.cx + m.w / 2), Math.max(b[3], m.cy + m.h / 2)], [Infinity, Infinity, -Infinity, -Infinity]);

// New maps go in rows under the block, as wide as it is, so it keeps its corner and grows away from the world.
function addToBlock(block, fresh, all) {
  if (!fresh.length) return;
  let [x0, , x1, y1] = box(block.length ? block : all);
  if (!block.length) { x0 = x1 + GAP * 8; x1 = x0; }
  const width = Math.max(x1 - x0, Math.sqrt(fresh.reduce((a, m) => a + (m.w + GAP) * (m.h + GAP), 0)));
  let x = x0, y = y1 + GAP, rowH = 0;
  for (const m of [...fresh].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (x > x0 && x + m.w > x0 + width) { x = x0; y += rowH + GAP; rowH = 0; }
    m.cx = x + m.w / 2; m.cy = y + m.h / 2;
    x += m.w + GAP; rowH = Math.max(rowH, m.h);
  }
}
