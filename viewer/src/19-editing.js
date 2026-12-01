// ------------------------------------------------------------------ input

const velocity = { x: 0, y: 0 };
let inertiaActive = false, lastInertia = 0;
function stepInertia(now) {
  if (!inertiaActive) return;
  const dt = Math.min(50, now - lastInertia);
  lastInertia = now;
  cam.x -= (velocity.x * dt) / cam.s; cam.y -= (velocity.y * dt) / cam.s;
  const decay = Math.pow(0.992, dt);
  velocity.x *= decay; velocity.y *= decay;
  if (Math.hypot(velocity.x, velocity.y) < 0.02) inertiaActive = false;
}

const MOVES_KEY = 'classic-atlas-moves';
const selection = new Set();
const area = new Set(); // maps highlighted with shift-drag, for the mob summary
let areaBy = false; // each map on its own
let areaGroups = []; // map cards dropped together, to compare
function setArea(ms) { areaBy = false; areaGroups = []; setMobMin(touchUI && opts.listMin); area.clear(); for (const m of ms) area.add(m); renderArea(); if (!area.size) toast('No maps in that area'); }
function clearArea() { area.clear(); renderArea(); invalidate(); }
function renderArea() {
  const el = $('areasum'), ms = [...area].filter(shown);
  el.style.display = ms.length ? 'block' : 'none';
  if (ms.length < 2) areaBy = false;
  el.classList.toggle('wide', areaBy);
  const cmp = areaBy ? Math.max(0, ...areaGroups.map((g) => g.filter((m) => ms.includes(m)).length)) : 0;
  el.classList.toggle('cmp', cmp > 1); el.style.setProperty('--cmp', cmp);
  if (!ms.length) { el.innerHTML = ''; mobHi = null; return; }
  const sum = new Map(); let total = 0;
  for (const m of ms) for (const [n, c] of m.mobKinds) { const r = sum.get(n) ?? sum.set(n, [0, 0]).get(n); r[0]++; r[1] += c; total += c; }
  const rows = [...sum].sort((a, b) => b[1][1] - a[1][1] || a[0].localeCompare(b[0]));
  const s = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
  el.innerHTML = `${DRAGBAR('areasum')}<div class="ah"><span>${ms.length === 1 ? esc(ms[0].name) : `Mobs in ${s(ms.length, 'map')}`}</span>${ms.length > 1 ? `<button class="by" data-by>${areaBy ? 'Combined' : 'By map'}</button>` : ''}${minBtn()}<button data-x aria-label="Clear highlight" title="Clear highlight">×</button></div>` + (areaBy ? areaCards(ms) : rows.length
    ? overview(total, rows.length, ms) + `<table><tr><th>Mob</th><th>Respawn</th>${ms.length > 1 ? '<th>Maps</th>' : ''}<th>Spawns</th></tr>${rows.map(([n, r]) => `<tr data-n="${esc(n)}"${mobMaps(n).length ? ' class="go" title="Show or hide every map with this mob"' : ''}><td>${esc(n)}</td><td class="rs">${respawn(ms, n)}</td>${ms.length > 1 ? `<td>${r[0]}</td>` : ''}<td>${r[1]}</td></tr>`).join('')}</table>`
    : '<div class="mt">No mob spawns</div>');
  el.scrollTop = 0;
  markMobRows();
}
$('areasum').addEventListener('click', (e) => { if (e.target.closest('[data-by]')) { areaBy = !areaBy; renderArea(); return; } if (e.target.closest('[data-x]')) { clearArea(); return; } const n = e.target.closest('tr.go')?.dataset.n; if (n) toggleMob(n); });
$('areasum').addEventListener('mouseover', (e) => { if (touchUI) return; const n = e.target.closest('tr')?.dataset.n ?? null; if (n !== mobHi) { mobHi = n; invalidate(); } });
$('areasum').addEventListener('mouseleave', () => { mobHi = null; invalidate(); });
// Undo: each entry is { label, undo() }.
const undoStack = [];
function pushUndo(label, undoFn) {
  undoStack.push({ label, undo: undoFn });
  if (undoStack.length > 300) undoStack.shift();
  saveEdits(); invalidate();
}
function undo() {
  const u = undoStack.pop();
  if (!u) { toast('Nothing to undo'); return; }
  u.undo(); saveEdits(); invalidate();
  toast(`Undid ${u.label}`);
}

const isMoved = (m) => m.x !== m.ox || m.y !== m.oy;
function moveMap(m, x, y) {
  if (m.x === x && m.y === y) return;
  gridRemove(m); m.x = x; m.y = y; gridAdd(m); growBounds(m);
}
// steps: [map, fromX, fromY, toX, toY]
function commitMoves(steps) {
  steps = steps.filter(([, fx, fy, tx, ty]) => fx !== tx || fy !== ty);
  if (!steps.length) return;
  for (const [m, , , tx, ty] of steps) moveMap(m, tx, ty);
  pushUndo(steps.length === 1 ? `moving ${steps[0][0].name}` : `moving ${steps.length} maps`, () => { for (const [m, fx, fy] of steps) moveMap(m, fx, fy); });
}
function resetMap(m) {
  commitMoves([[m, m.x, m.y, m.ox, m.oy]]);
  toast(`${m.name} is back where it started (Ctrl+Z to undo)`);
}

// Hide maps you don't want in the way (duplicates, unused maps): drawn faded, no lines, not routed through.
function toggleHidden(ms) {
  ms = ms.filter(Boolean);
  if (!ms.length) { toast('Select maps or hover one, then press X'); return; }
  const to = !ms.every((m) => m.hidden);
  const before = ms.map((m) => [m, m.hidden]);
  for (const m of ms) m.hidden = to;
  if (to && !opts.hiddenMaps) { for (const m of ms) selection.delete(m); hover = null; hideTip(); }
  pushUndo(`${to ? 'hiding' : 'showing'} ${ms.length === 1 ? ms[0].name : ms.length + ' maps'}`, () => { for (const [m, h] of before) m.hidden = h; });
  toast(`${to ? 'Hidden' : 'Shown'}: ${ms.length === 1 ? ms[0].name : ms.length + ' maps'} (Ctrl+Z to undo)`);
  renderMobSearch();
}

// Ends of the green NPC lines, and portals added in links.json, can be dragged to the right spot.
const linkEdited = (L) => L.off !== L.off0 || L.guess !== L.guess0 || L.note !== L.note0 || L.fx !== L.f0[0] || L.fy !== L.f0[1] || L.tx !== L.t0[0] || L.ty !== L.t0[1];
const extraPortals = maps.flatMap((m) => m.portals.filter((p) => p.extra).map((p, i) => ({ m, p, key: `${m.id}>${p.to}#${i}` })));
const portalEdited = ({ p }) => p.x !== p.x0 || p.y !== p.y0;
const same = (u, v) => (u == null && v == null) || (u && v && u[0] === v[0] && u[1] === v[1]);
const retEdited = (m) => (m.ret ?? null) !== (m.ret0 ?? null);
const lineEdited = (L) => L.off !== L.off0 || L.guess !== L.guess0 || L.note !== L.note0 || !same(L.oa, L.oa0) || !same(L.ob, L.ob0);

function editCount() {
  return maps.filter(isMoved).length + maps.filter((m) => m.hidden !== m.hid0).length + npcLinks.filter(linkEdited).length + extraPortals.filter(portalEdited).length + links.filter(lineEdited).length + maps.filter(retEdited).length + [...bannerOff.keys()].filter(bannerMoved).length;
}
function saveEdits() {
  const moves = {}, hidden = {}, ends = {}, ports = {}, lines = {}, towns = {}, banners = {};
  for (const [k, o] of bannerOff) if (bannerMoved(k)) banners[k] = o;
  for (const m of maps) if (retEdited(m)) towns[m.id] = m.ret;
  for (const L of links) if (lineEdited(L)) lines[L.key] = [L.oa, L.ob, L.off ? 1 : 0, L.guess ? 1 : 0, L.note];
  for (const m of maps) {
    if (isMoved(m)) moves[m.id] = [Math.round(m.x - m.ox), Math.round(m.y - m.oy)];
    if (m.hidden !== m.hid0) hidden[m.id] = m.hidden;
  }
  for (const L of npcLinks) if (linkEdited(L)) ends[L.key] = [L.fx, L.fy, L.tx, L.ty, L.off ? 1 : 0, L.guess ? 1 : 0, L.note];
  for (const e of extraPortals) if (portalEdited(e)) ports[e.key] = [e.p.x, e.p.y];
  try { localStorage.setItem(MOVES_KEY, JSON.stringify({ base: M.layoutVersion, moves, hidden, ends, ports, lines, towns, banners })); } catch { /* storage full or blocked: edits last until reload */ }
  updateMovedCount();
}
function exportMoves() {
  const n = editCount();
  if (!n) { toast('Nothing has been changed yet'); return; }
  const nat = (m, v) => Math.round(v / m.sc); // links.json uses game px at native size
  const data = {
    about: 'Edits made in the Classic Atlas viewer. moves: x, y = new top-left corner in world units, dx, dy = offset from the build. hidden: every hidden map. npcLinks / portals: new positions in game px inside the map (native size).',
    builtAt: M.builtAt, exportedAt: new Date().toISOString(),
    anchor: (() => { const a = byId.get(M.anchor); return a && { id: a.id, x: a.x, y: a.y, w: a.w, h: a.h }; })(),
    moves: maps.filter(isMoved).map((m) => ({ id: m.id, name: m.name, x: Math.round(m.x), y: Math.round(m.y), dx: Math.round(m.x - m.ox), dy: Math.round(m.y - m.oy) })),
    hidden: maps.filter((m) => m.hidden).map((m) => m.id),
    shown: maps.filter((m) => m.hid0 && !m.hidden).map((m) => ({ id: m.id, name: m.name, x: Math.round(m.x), y: Math.round(m.y) })), // hidden in the build, now shown
    // Return-scroll town set by hand: town map id, "none" (scrolls don't work), or null (back to the game's).
    returnTown: maps.filter(retEdited).map((m) => ({ id: m.id, name: m.name, town: m.ret, townName: townById.get(m.ret)?.name ?? m.ret })),
    npcLinks: npcLinks.filter(linkEdited).map((L) => ({
      from: L.a.id, npc: L.npc, to: L.b.id, label: L.label,
      ...(L.fx !== L.f0[0] || L.fy !== L.f0[1] ? { at: [nat(L.a, L.fx), nat(L.a, L.fy)] } : {}),
      ...(L.tx !== L.t0[0] || L.ty !== L.t0[1] ? { arrive: [nat(L.b, L.tx), nat(L.b, L.ty)] } : {}),
      ...(L.off !== L.off0 ? { hidden: L.off } : {}),
      ...(L.guess !== L.guess0 ? { guess: L.guess } : {}),
      ...(L.note ? { note: L.note } : L.note0 ? { note: '' } : {}),
    })),
    // Brown lines: a moved end (game px in that map) or null for "at the portal"; hidden: not drawn.
    lines: links.filter(lineEdited).map((L) => ({
      a: L.a.id, b: L.b.id, names: `${L.a.name} ↔ ${L.b.name}`,
      aAt: L.oa && [nat(L.a, L.oa[0]), nat(L.a, L.oa[1])], bAt: L.ob && [nat(L.b, L.ob[0]), nat(L.b, L.ob[1])], hidden: L.off,
      guess: L.guess, ...(L.note ? { note: L.note } : {}),
    })),
    banners: [...bannerOff].filter(([k]) => bannerMoved(k)).map(([k, o]) => ({ on: k, name: bannerName(k), dx: o[0], dy: o[1] })),
    portals: extraPortals.filter(portalEdited).map(({ m, p }) => ({ map: m.id, to: p.to, was: [nat(m, p.x0), nat(m, p.y0)], at: [nat(m, p.x), nat(m, p.y)] })),
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
  a.download = 'classic-atlas-edits.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`Exported ${n} change${n === 1 ? '' : 's'} to classic-atlas-edits.json`);
}
function updateMovedCount() {
  const n = editCount();
  const b = $('bExport');
  b.textContent = n ? `Export edits (${n})` : 'Export edits';
  b.disabled = !n;
}
try {
  const raw = JSON.parse(localStorage.getItem(MOVES_KEY) ?? '{}');
  if (raw.base !== M.layoutVersion) {
    if (Object.keys(raw).length) {
      localStorage.removeItem(MOVES_KEY);
      setTimeout(() => toast('The default layout was rebuilt, so edits saved in this browser were cleared'), 500);
    }
  } else {
    for (const [id, [dx, dy]] of Object.entries(raw.moves ?? {})) {
      const m = byId.get(id);
      if (m && !m.locked && Number.isFinite(dx) && Number.isFinite(dy)) moveMap(m, m.ox + dx, m.oy + dy);
    }
    for (const [id, h] of Object.entries(raw.hidden ?? {})) { const m = byId.get(id); if (m) m.hidden = !!h; }
    for (const L of npcLinks) { const v = raw.ends?.[L.key]; if (v) { [L.fx, L.fy, L.tx, L.ty] = v; if (v.length > 4) L.off = !!v[4]; if (v.length > 5) { L.guess = !!v[5]; L.note = v[6] ?? ''; } } }
    for (const e of extraPortals) { const v = raw.ports?.[e.key]; if (v) [e.p.x, e.p.y] = v; }
    for (const [k, o] of Object.entries(raw.banners ?? {})) if (Array.isArray(o) && o.length === 2 && o.every(Number.isFinite)) bannerOff.set(k, o);
    for (const [id, v] of Object.entries(raw.towns ?? {})) { const m = byId.get(id); if (m) m.ret = v; }
    for (const L of links) { const v = raw.lines?.[L.key]; if (v) { [L.oa, L.ob] = v; L.off = !!v[2]; if (v.length > 3) { L.guess = !!v[3]; L.note = v[4] ?? ''; } } }
  }
} catch { /* ignore a bad saved value */ }

// Drag handles for line ends and hand-added portals, gathered each frame: { x, y, kind, ... }.
let handles = [];
const HANDLE_MIN_PX = 150; // the map must be at least this wide on screen to show its handles
const handleAt = (sx, sy) => {
  let best = null, bd = touchUI ? 24 : 9;
  for (const h of handles) { const d = Math.hypot(sx - h.x, sy - h.y); if (d < bd) { bd = d; best = h; } }
  return best;
};
function gatherHandles() {
  handles = [];
  if (!opts.links || !opts.edit) return;
  const big = (m) => {
    if (m.hidden || m.w * cam.s < HANDLE_MIN_PX) return false;
    const [sx, sy] = toScreen(m.x, m.y);
    return sx < vw && sy < vh && sx + m.w * cam.s > 0 && sy + m.h * cam.s > 0; // on screen right now
  };
  for (const L of links) {
    if (L.a.hidden || L.b.hidden) continue;
    if (big(L.a)) { const [x, y] = toScreen(L.ax, L.ay); handles.push({ x, y, kind: 'la', L, m: L.a }); }
    if (big(L.b)) { const [x, y] = toScreen(L.bx, L.by); handles.push({ x, y, kind: 'lb', L, m: L.b }); }
  }
  for (const L of npcLinks) {
    if (L.a.hidden || L.b.hidden) continue;
    if (big(L.a)) { const [x, y] = toScreen(L.ax, L.ay); handles.push({ x, y, kind: 'from', L, m: L.a, npc: true }); }
    if (big(L.b)) { const [x, y] = toScreen(L.bx, L.by); handles.push({ x, y, kind: 'to', L, m: L.b, npc: true }); }
  }
}
// Brown line ends are white squares; NPC line ends are green dots. Ends of hidden lines are faint.
function drawHandles() {
  const hot = drag?.mode === 'handle' ? drag.h : handleAt(lastPointer.x, lastPointer.y);
  for (const h of handles) {
    const r = h === hot ? 5.5 : 3.5;
    ctx.globalAlpha = h.L.off && h !== hot ? 0.45 : 1;
    // arrow tip where you land
    ctx.beginPath();
    if (h.npc) ctx.arc(h.x, h.y, r + 0.5, 0, Math.PI * 2); else ctx.rect(h.x - r, h.y - r, r * 2, r * 2);
    ctx.fillStyle = h.npc ? (h === hot ? '#a6f5c8' : '#5fd49a') : h === hot ? '#ffffff' : 'rgba(255,255,255,0.85)';
    ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = h.npc ? '#0b3a22' : '#3a2410'; ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// A brown line's end on a portal added in links.json moves that portal; any other end is moved on
// its own (the portal ring stays where the saved page put it).
function handlePos(h) {
  const L = h.L;
  if (h.kind === 'from') return [L.fx, L.fy];
  if (h.kind === 'to') return [L.tx, L.ty];
  const [o, pt] = h.kind === 'la' ? [L.oa, L.pa] : [L.ob, L.pb];
  return o ? [...o] : [pt.x, pt.y];
}
function setHandlePos(h, [x, y], exact = false) {
  if (!exact) { x = Math.round(Math.max(0, Math.min(h.m.w, x))); y = Math.round(Math.max(0, Math.min(h.m.h, y))); }
  const L = h.L;
  if (h.kind === 'from') { L.fx = x; L.fy = y; return; }
  if (h.kind === 'to') { L.tx = x; L.ty = y; return; }
  const pt = h.kind === 'la' ? L.pa : L.pb;
  if (pt.extra) { pt.x = x; pt.y = y; return; }
  const v = pt.x === x && pt.y === y ? null : [x, y];
  if (h.kind === 'la') L.oa = v; else L.ob = v;
}
const lineName = (L) => (L.npc !== undefined ? `${L.npc || 'NPC'} → ${L.b.name}` : `${L.a.name} ↔ ${L.b.name}`);
const handleName = (h) => `${h.kind === 'from' || h.kind === 'la' ? 'start' : 'end'} of ${lineName(h.L)}${h.L.off ? ' (hidden)' : ''}`;

// The reset buttons drawn this frame, for hit testing: [map, x, y, r].
let resetButtons = [];
const RESET_MIN_PX = 40;
const resetAt = (sx, sy) => resetButtons.find(([, x, y, r]) => Math.hypot(sx - x, sy - y) <= r + 2)?.[0];
const grabbable = (m) => opts.edit && m.w * cam.s < vw * 0.7 && m.h * cam.s < vh * 0.7;
