// ------------------------------------------------------------------ spatial index

const grid = new Map();
const cellsOf = (m, fn) => {
  for (let gx = Math.floor(m.x / GRID); gx <= Math.floor((m.x + m.w) / GRID); gx++)
    for (let gy = Math.floor(m.y / GRID); gy <= Math.floor((m.y + m.h) / GRID); gy++) fn(gx * 65536 + gy);
};
const gridAdd = (m) => cellsOf(m, (k) => (grid.get(k) ?? grid.set(k, []).get(k)).push(m));
const gridRemove = (m) => cellsOf(m, (k) => { const c = grid.get(k); const i = c ? c.indexOf(m) : -1; if (i >= 0) c.splice(i, 1); });
// Everything the maps cover, kept current as maps are dragged (queries are clamped to it).
const bounds = { x0: 0, y0: 0, x1: WORLD_W, y1: WORLD_H };
const growBounds = (m) => { bounds.x0 = Math.min(bounds.x0, m.x); bounds.y0 = Math.min(bounds.y0, m.y); bounds.x1 = Math.max(bounds.x1, m.x + m.w); bounds.y1 = Math.max(bounds.y1, m.y + m.h); };
for (const m of maps) { m.ox = m.x; m.oy = m.y; gridAdd(m); } // ox, oy: where the build put each map, for Reset
let queryStamp = 0;
const stamp = new Int32Array(maps.length);
function query(x0, y0, x1, y1) {
  const out = [];
  // Clamp to the world so a degenerate camera (e.g. a 0-height pane) can never loop forever.
  x0 = Math.max(x0, bounds.x0 - GRID); y0 = Math.max(y0, bounds.y0 - GRID); x1 = Math.min(x1, bounds.x1 + GRID); y1 = Math.min(y1, bounds.y1 + GRID);
  if (!(x1 >= x0 && y1 >= y0)) return out;
  queryStamp++;
  for (let gx = Math.floor(x0 / GRID); gx <= Math.floor(x1 / GRID); gx++)
    for (let gy = Math.floor(y0 / GRID); gy <= Math.floor(y1 / GRID); gy++) {
      const cell = grid.get(gx * 65536 + gy);
      if (!cell) continue;
      for (const m of cell) {
        if (stamp[m.i] === queryStamp) continue;
        stamp[m.i] = queryStamp;
        if (m.hidden && !opts.hiddenMaps) continue;
        if (m.x < x1 && m.x + m.w > x0 && m.y < y1 && m.y + m.h > y0) out.push(m);
      }
    }
  return out;
}
