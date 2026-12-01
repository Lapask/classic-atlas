const ICON = (d) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const setTool = (id, on) => $(id)?.setAttribute('aria-pressed', on);
function setAreaMode(on) {
  areaMode = on; setTool('tArea', on);
  if (on) { if (moveMode) setMoveMode(false); toast(opts.edit ? 'Drag over maps to select them' : 'Drag over maps to list their mobs'); }
}
function setMoveMode(on) {
  moveMode = on; setTool('tMove', on);
  if (on && areaMode) setAreaMode(false);
}
const lastTap = { t: -1e9, any: -1e9, x: 0, y: 0 };
function doubleTap(x, y) {
  const now = performance.now(), twice = now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 36;
  Object.assign(lastTap, { t: twice ? -1e9 : now, any: now, x, y });
  if (!twice || !opts.dblTap) return false;
  const [wx, wy] = toWorld(x, y), s = Math.min(MAX_S, cam.s * 2.5);
  flyTo(wx - (x - vw / 2) / s, wy - (y - vh / 2) / s, s, 350);
  return true;
}
function holdAt(x, y) { // tap and hold: what hovering, shift-click and right-click do elsewhere
  if (!drag?.touch || drag.moved >= 5 || drag.mode === 'banner') return;
  const line = opts.edit && (handleAt(x, y)?.L ?? lineAt(x, y)), h = hitTest(x, y);
  if (!line && !h) return;
  for (const [m, x0, y0] of drag.group ?? []) moveMap(m, x0, y0);
  if (drag.mode === 'handle') setHandlePos(drag.h, drag.start, true);
  drag = { ...drag, mode: 'none' }; box = null;
  if (opts.buzz && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
  if (line) openMenu({ clientX: x, clientY: y }, line); else openHold(x, y, h);
}
function openHold(x, y, h) {
  const m = h.m, items = [], add = (label, run) => items.push([label, run]);
  const go = (t) => add(`Go to ${t.name}`, () => flyToMap(t));
  let head = `<b>${esc(m.name)}</b>${esc(M.cats?.[m.cat] ?? '')} · ${m.id}`;
  let npc = null;
  if (h.portal) {
    const t = byId.get(h.portal.to);
    head = `<b>Portal to ${esc(t?.name ?? h.portal.to)}</b>in ${esc(m.name)}`;
    if (t && shown(t)) go(t);
  } else if (h.mob) {
    head = `<b>${esc(h.mob.n)}</b>in ${esc(m.name)}`;
    if (!m.hidden && mobMaps(h.mob.n).length) add(mobSel.has(h.mob.n) ? 'Stop showing its maps' : 'Show every map with it', () => toggleMob(h.mob.n));
  } else if (h.npc) {
    npc = { n: h.npc.n, m, x: h.npc.x, y: h.npc.y };
    head = `<b>${esc(h.npc.n)}</b>in ${esc(m.name)}`;
    for (const L of m.npcOut) if (L.npc === h.npc.n && shown(L.b)) add(`Go to ${L.b.name}${L.label ? ` · ${L.label}` : ''}`, () => flyToMap(L.b));
  }
  if (opts.glow === 'town' && !h.portal && !h.mob && !npc) head += `<br>Return scroll: ${esc(townById.get(returnTown(m))?.name ?? 'none')}`;
  const who = npc ? npc.n : 'here';
  add(`Route from ${who}`, () => pickEnd('a', m, npc, true));
  add(`Route to ${who}`, () => pickEnd('b', m, npc, true));
  if (!h.portal && !h.mob && !npc) go(m);
  add('Copy position', () => {
    const [gx, gy] = gamePos(m, x, y), text = `${m.name} (${m.id}) @ ${gx}, ${gy}`;
    navigator.clipboard ? navigator.clipboard.writeText(text).then(() => toast(`Copied: ${text}`), () => toast(text)) : toast(text);
  });
  if (opts.edit) {
    if (!m.locked) add(selection.has(m) ? 'Unselect map' : 'Select map', () => { if (selection.has(m)) selection.delete(m); else selection.add(m); invalidate(); });
    add(m.hidden ? 'Show map' : 'Hide map', () => toggleHidden([m]));
    add('Return town…', () => openTownMenu({ clientX: x, clientY: y }, m));
    if (isMoved(m)) add('Reset position', () => resetMap(m));
  }
  ctxMenu.innerHTML = `<div class="ctx-title">${head}</div>${items.map(([t], i) => `<button data-h="${i}">${esc(t)}</button>`).join('')}`;
  ctxMenu.style.display = 'block';
  ctxMenu.style.left = Math.max(6, Math.min(vw - ctxMenu.offsetWidth - 6, x - ctxMenu.offsetWidth / 2)) + 'px';
  const below = y + 18, above = y - ctxMenu.offsetHeight - 18;
  ctxMenu.style.top = Math.max(60, below + ctxMenu.offsetHeight < vh - 6 ? below : above >= 60 ? above : vh - ctxMenu.offsetHeight - 6) + 'px';
  ctxMenu.onclick = (ev) => {
    const b = ev.target.closest('button[data-h]');
    if (!b) return;
    closeMenu(); items[+b.dataset.h][1]();
  };
}
if (touchUI) {
  const tools = [
    ['tMove', 'Move maps', '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>', () => { setMoveMode(!moveMode); toast(moveMode ? 'Drag maps and line ends' : 'Dragging pans again'); }, 1],
    ['tUndo', 'Undo', '<path d="M4 9h11a5 5 0 0 1 0 10h-5M4 9l4-4M4 9l4 4"/>', () => undo(), 1],
    ['tHide', 'Hide or show the selected maps', '<path d="M3 3l18 18M10 5.3A10 10 0 0 1 21 12a14 14 0 0 1-2.4 3.2M6.5 6.8A14 14 0 0 0 3 12s3.500 7 9 7a9 9 0 0 0 4.300-1.100M10 10a3 3 0 0 0 4 4"/>', () => { if (selection.size) toggleHidden([...selection]); else toast('Select maps first: tap and hold one, or use the dashed square'); }, 1],
    ['tArea', 'Select an area', '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="4 3"/>', () => setAreaMode(!areaMode)],
    ['tHome', 'Show the whole world', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>', () => dispatchEvent(new KeyboardEvent('keydown', { key: '0' }))],
  ];
  $('tools').innerHTML = tools.map(([id, t, d, , ed]) => `<button id="${id}" aria-label="${t}"${ed ? ' class="editonly"' : ''}${id === 'tArea' || id === 'tMove' ? ' aria-pressed="false"' : ''}>${ICON(d)}</button>`).join('');
  for (const [id, , , run] of tools) $(id).onclick = run;
  const measure = () => {
    const h = sheetUI() ? $('rcol').offsetHeight : 0;
    if (h === sheetH) return;
    sheetH = h; document.documentElement.style.setProperty('--sheet', h + 'px'); invalidate();
  };
  new ResizeObserver(measure).observe($('rcol'));
  addEventListener('resize', () => { placeRightColumn(); measure(); });
  const vv = window.visualViewport;
  const fit = () => document.documentElement.style.setProperty('--vvh', Math.round(vv?.height ?? innerHeight) + 'px');
  vv?.addEventListener('resize', fit); addEventListener('resize', fit); fit();
  addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input, textarea')) scrollTo(0, 0); }, 60));
  for (const el of document.querySelectorAll('input[type=search]')) { el.setAttribute('enterkeyhint', 'go'); el.setAttribute('autocapitalize', 'off'); el.setAttribute('autocorrect', 'off'); }
  // Phones drop the graphics context of pages left in the background; the view is kept in the address.
  let lost = false;
  const revive = () => {
    if (!lost || document.hidden) return;
    let last = 0; try { last = +sessionStorage.getItem('classic-atlas-revived') || 0; sessionStorage.setItem('classic-atlas-revived', Date.now()); } catch { return; }
    if (Date.now() - last > 15000) location.reload();
  };
  glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; revive(); });
  document.addEventListener('visibilitychange', revive);
}

const BLANK = 'Skeleton mode is on, so that stays as it is';
