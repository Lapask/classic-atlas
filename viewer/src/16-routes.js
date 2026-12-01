// ------------------------------------------------------------------ routes

function shortestPath(a, b) {
  const prev = new Map([[a, null]]);
  const q = [a];
  for (let i = 0; i < q.length && !prev.has(b); i++) {
    for (const p of q[i].portals) {
      const t = byId.get(p.to);
      if (t && linkByKey.get(linkKey(q[i], t))?.off) continue;
      if (t && !prev.has(t) && (!t.hidden || t === b)) { prev.set(t, q[i]); q.push(t); }
    }
    for (const L of q[i].npcOut) if (!L.off && !prev.has(L.b) && (!L.b.hidden || L.b === b)) { prev.set(L.b, q[i]); q.push(L.b); }
  }
  if (!prev.has(b)) return null;
  const path = [];
  for (let n = b; n; n = prev.get(n)) path.unshift(n);
  return path;
}

// Return scrolls: a city's own works anywhere a return scroll does, the nearest city one goes to the map's return town.
const SCROLL_CITIES = new Set(['010000000', '010001000', '010002000', '010003000', '010004000', '010005000']);
const scrollsFrom = (m) => (townById.has(returnTown(m)) ? TOWNS.filter((t) => t.id !== m.id && (t.id === returnTown(m) || SCROLL_CITIES.has(t.id))) : []);
function bestPath(a, b) { // { path, scroll? }: on foot, or with one scroll where that visits fewer maps
  const walk = shortestPath(a, b);
  if (!opts.scrolls || a === b) return walk && { path: walk };
  const ends = new Map(TOWNS.map((t) => [t.id, shortestPath(byId.get(t.id), b)]));
  let best = null;
  const prev = new Map([[a, null]]), q = [a], depth = new Map([[a, 0]]);
  for (let i = 0; i < q.length; i++) { // scroll from the first map on the way where one works
    const o = q[i], d = depth.get(o);
    if (best && d >= best.len) break;
    for (const t of scrollsFrom(o)) {
      const end = ends.get(t.id);
      if (!end || end.includes(o)) continue;
      const len = d + end.length, near = t.id === returnTown(o), tie = (walk?.includes(o) ? 4 : 0) + (near ? 2 : 0) + (walk?.includes(byId.get(t.id)) ? 1 : 0);
      if (!best || len < best.len || (len === best.len && tie > best.tie)) best = { len, tie, o, t, near, end };
    }
    const next = (m) => { if (m && !prev.has(m) && !m.hidden) { prev.set(m, o); depth.set(m, d + 1); q.push(m); } };
    for (const p of o.portals) { const m = byId.get(p.to); if (m && !linkByKey.get(linkKey(o, m))?.off) next(m); }
    for (const L of o.npcOut) if (!L.off) next(L.b);
  }
  if (!best) return walk && { path: walk };
  const { o, t, near, end } = best, i = walk ? walk.indexOf(o) : -1, head = [];
  if (i >= 0) head.push(...walk.slice(0, i + 1)); else for (let n = o; n; n = prev.get(n)) head.unshift(n);
  const path = [...head, ...end], saved = walk ? walk.length - path.length : 0;
  if (walk && saved < 1) return { path: walk };
  const from = Math.max(0, i), back = walk ? walk.findIndex((m, k) => k > from && end.includes(m)) : -1;
  return { path, scroll: { at: head.length - 1, town: t, near, saved, skipped: walk ? walk.slice(from + 1, back) : [], open: false } };
}
const mapsN = (n) => `${n} map${n === 1 ? '' : 's'}`;
function scrollItem(c) {
  const icon = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h8v10H4z" fill="${c.town.color}"/><path d="M3 2h10v2.4H3zM3 11.6h10V14H3z" fill="${c.town.color}" stroke="#1a140e" stroke-width="1" stroke-linejoin="round"/></svg>`;
  const name = `<span class="sn">${c.near ? 'Nearest city scroll' : esc(c.town.name) + ' scroll'}<em>${c.saved ? 'Skips ' + mapsN(c.saved) : 'No way to walk'}</em></span>`;
  if (!c.skipped.length) return `<li class="tp"><div class="ts">${icon}${name}</div></li>`;
  const n = c.skipped.length;
  return `<li class="tp"><details${c.open ? ' open' : ''}><summary class="ts" title="Show the maps you would walk through instead">${icon}${name}<i></i></summary>` +
    (n === c.saved ? '' : `<p>Walking here takes ${mapsN(n)}</p>`) + `<ol>${c.skipped.map((m, k) => `<li data-skip="${k}">${esc(m.name)}</li>`).join('')}</ol></details></li>`;
}
function reroute() { // after scrolls are turned on or off
  const a = routeFrom(), b = routeTo();
  if (a && b) { const keep = endNpc; route = null; routeStart = a; routeWant = b; setRoute(a, b); endNpc = keep; if (route) routeStart = routeWant = null; }
  renderRoutePanel();
}
function drawScroll(s) {
  const c = route.scroll, a = route.maps[c.at], b = route.maps[c.at + 1], u = Math.max(0.6, Math.min(1, s * 8));
  const [x0, y0] = toScreen(a.x + a.w / 2, a.y + a.h / 2), [x1, y1] = toScreen(b.x + b.w / 2, b.y + b.h / 2);
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 8) return;
  const up = Math.min(len * 0.28, 160), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - up, d = Math.hypot(x1 - cx, y1 - cy), ux = (x1 - cx) / d, uy = (y1 - cy) / d, h = 15 * u;
  const p = new Path2D(); p.moveTo(x0, y0); p.quadraticCurveTo(cx, cy, x1 - ux * h * 0.8, y1 - uy * h * 0.8);
  strokeCased(p, 3 * u, c.town.color, 'rgba(12,8,4,0.8)', [7 * u, 7 * u]);
  const t = new Path2D(); t.moveTo(x1, y1); t.lineTo(x1 - ux * h - uy * h * 0.5, y1 - uy * h + ux * h * 0.5); t.lineTo(x1 - ux * h + uy * h * 0.5, y1 - uy * h - ux * h * 0.5); t.closePath();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(12,8,4,0.8)'; ctx.stroke(t); ctx.fillStyle = c.town.color; ctx.fill(t);
}

function setRoute(a, b) {
  const found = bestPath(a, b), path = found?.path, scroll = found?.scroll ?? null;
  if (!path) { toast(`No portal path from ${a.name} to ${b.name}`); return; }
  const legs = new Map(); // link key -> the map you leave from on that leg
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (scroll?.at === i - 1) continue;
    if (a.portals.some((p) => p.to === b.id)) legs.set(linkKey(a, b), a);
    else { const L = a.npcOut.find((n) => n.b === b && !n.off); if (L) legs.set(L.key, a); }
  }
  route = { maps: path, index: new Map(path.map((m, i) => [m, i])), legs, scroll };
  renderRoutePanel();
  for (const m of path) overlayFor(m); // mob centroids for the destination arrow
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of path) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  if (sheetUI()) { // below the route list
    const t = Math.min(routePanel.getBoundingClientRect().bottom, vh * 0.55) + 12, b = vh - 70 - sheetH, s = Math.min(MAX_S, Math.min(vw / (x1 - x0), Math.max(120, b - t) / (y1 - y0)) * 0.86);
    flyTo((x0 + x1) / 2, (y0 + y1) / 2 + (vh / 2 - (t + b) / 2) / s, s);
  } else flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.min(MAX_S, Math.min(vw / (x1 - x0), vh / (y1 - y0)) * 0.8));
}
function clearRoute() { endNpc = {}; route = null; routeStart = null; routeWant = null; routeOpen = false; renderRoutePanel(); invalidate(); }

function drawRouteLegs(s) {
  const u = Math.max(0.6, Math.min(1, s * 8));
  if (route.scroll) drawScroll(s);
  for (let i = 1; i < route.maps.length; i++) {
    if (route.scroll?.at === i - 1) continue;
    const a = route.maps[i - 1], b = route.maps[i], key = linkKey(a, b);
    if (route.legs.has(key)) {
      const L = linkByKey.get(key);
      if (!L) continue;
      const p = toScreen(L.ax, L.ay), q = toScreen(L.bx, L.by), [from, to] = L.a === a ? [p, q] : [q, p];
      arrow(...from, ...to, u, 'solid');
      continue;
    }
    const L = a.npcOut.find((n) => n.b === b && route.legs.has(n.key));
    if (!L) continue;
    const [x0, y0] = toScreen(L.ax, L.ay), [x1, y1] = toScreen(L.bx, L.by);
    if (!L.curve) { arrow(x0, y0, x1, y1, u, 'solid'); continue; }
    const c0 = toScreen(L.ax + L.curve[0], L.ay + L.curve[1]), c1 = toScreen(L.bx + L.curve[2], L.by + L.curve[3]);
    const d = Math.hypot(x1 - c1[0], y1 - c1[1]) || 1, ux = (x1 - c1[0]) / d, uy = (y1 - c1[1]) / d, tail = 20 * u;
    const path = new Path2D(); path.moveTo(x0, y0); path.bezierCurveTo(...c0, ...c1, x1 - ux * tail * 0.6, y1 - uy * tail * 0.6);
    strokeCased(path, 3 * u, PAL.red, PAL.redCase);
    arrow(x1 - ux * tail, y1 - uy * tail, x1, y1, u, 'solid');
  }
}
function drawRoute(s) {
  const at = (m, p) => toScreen(m.x + p.x, m.y + p.y);
  route.maps.forEach((m, i) => {
    const sw = m.w * s;
    const u = Math.max(0.55, Math.min(1, sw / 900));
    const prev = route.maps[i - 1], next = route.maps[i + 1];
    const viaNpc = (from, to) => from.npcOut.find((L) => L.b === to && !L.off);
    const byScroll = route.scroll?.at === i - 1, scrollOut = route.scroll?.at === i;
    const nIn = prev && !byScroll && !prev.portals.some((p) => p.to === m.id) && viaNpc(prev, m);
    const nOut = next && !scrollOut && !m.portals.some((p) => p.to === next.id) && viaNpc(m, next);
    const entry = prev && (byScroll ? m.spawn : nIn ? { x: nIn.tx, y: nIn.ty } : m.portals.find((p) => p.to === prev.id) ?? (prev.portals.some((p) => p.to === m.id) ? m.spawn : null));
    const exit = next && !scrollOut && (nOut ? { x: nOut.fx, y: nOut.fy } : m.portals.find((p) => p.to === next.id));
    const center = toScreen(m.x + m.w / 2, m.y + m.h / 2);
    let target = center;
    const spot = (o) => { const [x, y] = toScreen(m.x + o.x, m.y + o.y); return [x, y - 34 * s]; };
    const nFrom = !prev && npcAt('a', m), nTo = !next && npcAt('b', m);
    if (nTo) target = spot(nTo);
    else if (!next) {
      const ov = ovCache.get(m.id);
      if (ov && ov !== 'loading' && ov.mobs.length) {
        const cx = ov.mobs.reduce((a, b) => a + b.x, 0) / ov.mobs.length, cy = ov.mobs.reduce((a, b) => a + b.y, 0) / ov.mobs.length;
        target = toScreen(m.x + cx, m.y + cy);
      }
    }
    const ringR = sw < 60 ? 0 : 12 * u * Math.min(1, sw / DETAIL_MIN_PX);
    if (entry && exit) arrow(...at(m, entry), ...at(m, exit), u, 'solid', ringR, ringR); // walk through
    else if (nFrom && (exit || nTo)) arrow(...spot(nFrom), ...(exit ? at(m, exit) : target), u, 'solid', Math.max(14, 52 * s), exit ? ringR : Math.max(14, 52 * s));
    else if (entry && !next) arrow(...at(m, entry), ...target, u, 'solid', ringR, nTo ? Math.max(14, 52 * s) : 0);         // destination: to where the mobs are
    if (sw < DETAIL_MIN_PX && sw >= 60) { // too small for all portals: show the route's own
      if (entry) drawPortal(...at(m, entry), 'entry', u * 0.8, false);
      if (exit) drawPortal(...at(m, exit), 'exit', u * 0.8, false);
    }
  });
}

const routePanel = $('route');
let endNpc = {}; // a, b: the NPC a route end was picked by
const npcAt = (k, m) => (m && endNpc[k]?.m === m ? endNpc[k] : null);
let routeOpen = false, routeWant = null; // routeWant: destination picked before a start
routePanel.innerHTML = '<div class="dragbar" data-drag="route" title="Drag to move, double-click to put back"></div><div class="rh"><span></span><button data-x aria-label="Close and clear the route" title="Close and clear the route">×</button></div>' +
  [['a', 'From'], ['b', 'To']].map(([k, t]) => `<label>${t}<input data-end="${k}" type="search" placeholder="Find map or NPC" autocomplete="off" spellcheck="false"></label><div class="rl" data-list="${k}"></div>`).join('') + '<label class="rs" data-tip="scrolls"><input type="checkbox" data-scrolls><span>Scroll teleports<em>City and nearest city scrolls</em></span></label><div class="rhint"></div><ol class="steps"></ol>';
const rEnd = (k) => routePanel.querySelector(`[data-end="${k}"]`), rList = (k) => routePanel.querySelector(`[data-list="${k}"]`);
const routeFrom = () => route?.maps[0] ?? routeStart, routeTo = () => route?.maps.at(-1) ?? routeWant;
function renderRoutePanel() {
  const on = routeOpen || !!route || !!routeStart;
  routePanel.style.display = on ? 'block' : 'none';
  $('bRoute').setAttribute('aria-expanded', on);
  if (!on && !routePanel.classList.contains('peek')) { invalidate(); return; }
  const a = routeFrom(), b = routeTo();
  for (const [k, m] of [['a', a], ['b', b]]) { const el = rEnd(k); if (document.activeElement !== el) { const o = npcAt(k, m); el.value = o ? `${o.n} · ${m.name}` : m?.name ?? ''; } }
  routePanel.querySelector('[data-scrolls]').checked = opts.scrolls;
  routePanel.querySelector('.rh span').innerHTML = route ? `<b>${esc(npcAt('a', a)?.n ?? a.name)}</b> → <b>${esc(npcAt('b', b)?.n ?? b.name)}</b> · ${a === b ? 'same map' : ((n) => `${n || !route.scroll ? `${n} portal${n === 1 ? '' : 's'}` : ''}${route.scroll ? `${n ? ' + ' : ''}1 scroll` : ''}`)(route.maps.length - 1 - (route.scroll ? 1 : 0))}` : '<b>Route finder</b>';
  routePanel.querySelector('.rhint').textContent = route ? '' : a && b ? 'No path between these maps' : a ? touchUI ? 'Pick a destination here, or tap and hold it on the map' : 'Pick a destination here, or shift-click it on the map' : b ? 'Pick a start' : touchUI ? 'Pick two maps or NPCs here, or tap and hold on the map' : 'Pick two maps or NPCs here, or shift-click maps';
  routePanel.querySelector('ol').innerHTML = route ? route.maps.map((m, i) => `<li data-i="${i}"><span class="num">${i + 1}</span>${esc(m.name)}</li>${route.scroll?.at === i ? scrollItem(route.scroll) : ''}`).join('') : '';
  invalidate();
}
function pickEnd(k, m, npc = null, quiet = false) {
  rEnd(k).blur();
  const a = k === 'a' ? m : routeFrom(), b = k === 'b' ? m : routeTo();
  if (a && a === b && !npc && !npcAt(k === 'a' ? 'b' : 'a', a)) { toast('Pick two different maps'); return; }
  endNpc[k] = npc;
  routeOpen = true; route = null; routeStart = a; routeWant = b;
  rList(k).classList.remove('open');
  if (a && b) { setRoute(a, b); if (route) routeStart = routeWant = null; }
  renderRoutePanel();
  const other = rEnd(k === 'a' ? 'b' : 'a');
  if (!(a && b) && !quiet) other.focus();
}
for (const k of ['a', 'b']) {
  const el = rEnd(k), list = rList(k);
  let found = [], at = 0, was = '';
  const show = () => {
    const t = el.value.trim().toLowerCase();
    found = t ? [...maps.filter((m) => shown(m) && (m.name.toLowerCase().includes(t) || m.id.includes(t))), ...npcGroups(t)] : [];
    const label = (o) => (o.name ?? o.n).toLowerCase();
    found = found.sort((x, y) => label(y).startsWith(t) - label(x).startsWith(t)).slice(0, 60);
    at = Math.max(0, Math.min(found.length - 1, at));
    list.classList.toggle('open', !!t && document.activeElement === el);
    list.innerHTML = found.length ? found.map((m, i) => `<div data-f="${i}"${i === at ? ' class="sel"' : ''}>${esc(m.name ?? m.n)}${m.at ? `<span>NPC · ${npcWhere(m.at)}</span>` : ''}</div>`).join('') : '<em>No map or NPC by that name</em>';
  };
  const choose = (o) => {
    if (!o) return;
    if (!o.at) { pickEnd(k, o); return; }
    const spots = [...new Map(o.at.map((x) => [x.m, x])).values()]; // routes end at maps, so one choice per map
    pickSpot(o.n, spots, el, (x) => pickEnd(k, x.m, x));
  };
  el.addEventListener('input', () => { at = 0; show(); });
  el.addEventListener('focus', () => { el.select(); loadNpcs().then(() => { if (document.activeElement === el && el.value !== was) show(); }); was = el.value; });
  el.addEventListener('blur', () => { list.classList.remove('open'); renderRoutePanel(); });
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at += e.key === 'ArrowDown' ? 1 : -1; show(); list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
    else if (e.key === 'Enter') { if (list.classList.contains('open') && found[at]) { e.preventDefault(); choose(found[at]); } }
    else if (e.key === 'Escape') el.blur();
  });
  list.addEventListener('mousedown', (e) => { e.preventDefault(); const d = e.target.closest('[data-f]'); if (d) choose(found[+d.dataset.f]); });
}
$('bRoute').onclick = () => {
  if (routeOpen && !route && !routeStart && !routeWant) { clearRoute(); return; }
  routeOpen = true; renderRoutePanel();
  rEnd(routeFrom() && !routeTo() ? 'b' : 'a').focus();
};
routePanel.addEventListener('click', (e) => {
  if (e.target.closest('[data-x]')) { clearRoute(); return; }
  const sk = e.target.closest('li[data-skip]');
  if (sk && route?.scroll) { flyToMap(route.scroll.skipped[+sk.dataset.skip], 700); return; }
  const li = e.target.closest('li[data-i]');
  if (li && route) flyToMap(route.maps[+li.dataset.i], 700);
});
routePanel.addEventListener('change', (e) => { if (e.target.matches('[data-scrolls]')) setOpt('scrolls', e.target.checked); });
routePanel.addEventListener('toggle', (e) => { if (route?.scroll && e.target.matches('details')) route.scroll.open = e.target.open; }, true);
addEventListener('pointerdown', (e) => { if (routePanel.contains(document.activeElement) && e.target === glCanvas) document.activeElement.blur(); }, true);

let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = touchUI ? msg.replace(' (Ctrl+Z to undo)', '') : msg; t.style.display = 'block';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.style.display = 'none'), 2600);
}

// A scale bar in game pixels: every map is drawn at the same 1 world unit = 1 game pixel.
// Selected maps, reset buttons on moved maps, and the selection rectangle.
function drawEditing(visible) {
  resetButtons = [];
  for (const m of visible) {
    if (!m.onScreen) continue;
    const [sx, sy] = toScreen(m.x, m.y);
    const sw = m.w * cam.s, sh = m.h * cam.s;
    if (selection.has(m) || area.has(m)) {
      ctx.beginPath(); ctx.rect(sx - 2, sy - 2, sw + 4, sh + 4);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,20,30,0.7)'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#7cc4ff'; ctx.stroke();
    }
    if (opts.edit && isMoved(m) && sw >= RESET_MIN_PX && sh >= 20) {
      const r = Math.min(11, Math.max(7, sh / 4));
      const x = sx + sw - r - 3, y = sy + r + 3;
      const hot = hover?.m === m && resetAt(lastPointer.x, lastPointer.y) === m;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = hot ? '#f0c14a' : 'rgba(26,20,14,0.92)'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#f0c14a'; ctx.stroke();
      // a circular "back" arrow
      ctx.beginPath(); ctx.arc(x, y, r * 0.5, -Math.PI * 0.15, Math.PI * 1.35);
      ctx.lineWidth = Math.max(1.4, r * 0.17); ctx.strokeStyle = hot ? '#1a140e' : '#f0c14a'; ctx.stroke();
      const a = -Math.PI * 0.15, hx = x + Math.cos(a) * r * 0.5, hy = y + Math.sin(a) * r * 0.5;
      ctx.beginPath(); ctx.moveTo(hx + r * 0.32, hy - r * 0.05); ctx.lineTo(hx - r * 0.05, hy - r * 0.35); ctx.lineTo(hx - r * 0.12, hy + r * 0.12); ctx.closePath();
      ctx.fillStyle = hot ? '#1a140e' : '#f0c14a'; ctx.fill();
      resetButtons.push([m, x, y, r]);
    }
  }
  if (box) {
    const x = Math.min(box[0], box[2]), y = Math.min(box[1], box[3]), w = Math.abs(box[2] - box[0]), h = Math.abs(box[3] - box[1]);
    ctx.fillStyle = 'rgba(124,196,255,0.1)'; ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 1; ctx.strokeStyle = '#7cc4ff'; ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }
}
