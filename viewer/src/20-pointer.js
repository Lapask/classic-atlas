let drag = null; // { mode: 'pan' | 'move' | 'box', x, y, x0, y0, moved, ... }
let box = null;  // selection rectangle in screen px while shift-dragging
glCanvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.button !== 1) return;
  try { glCanvas.setPointerCapture(e.pointerId); } catch { /* synthetic events have no live pointer */ }
  flight = null; inertiaActive = false;
  const base = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: 0, samples: [] };
  if (e.pointerType === 'touch') {
    Object.assign(base, { touch: true, hold: setTimeout(holdAt, 480, e.clientX, e.clientY) });
    if (areaMode) { drag = { ...base, mode: 'box' }; return; }
    if (!opts.edit || !moveMode) { drag = { ...base, mode: 'pan', locked: null }; return; }
  }
  if (e.button === 0 && e.altKey) {
    const h = hitTest(e.clientX, e.clientY);
    drag = { ...base, mode: 'none' };
    if (h) {
      const [gx, gy] = gamePos(h.m, e.clientX, e.clientY);
      const text = `${h.m.name} (${h.m.id}) @ ${gx}, ${gy}`;
      navigator.clipboard?.writeText(text).then(() => toast(`Copied: ${text}`), () => toast(text));
    }
    return;
  }
  const hd = e.button === 0 && !e.shiftKey && handleAt(e.clientX, e.clientY);
  if (hd) { drag = { ...base, mode: 'handle', h: hd, start: handlePos(hd) }; return; }
  const bn = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && bannerAt(e.clientX, e.clientY);
  if (bn) { drag = { ...base, mode: 'banner', key: bn.key, start: bn.off, was: bannerOff.get(bn.key) ?? null }; hideTip(); return; }
  const r = e.button === 0 && resetAt(e.clientX, e.clientY);
  if (r) { drag = { ...base, mode: 'none' }; resetMap(r); return; }
  if (e.button === 0 && e.shiftKey) { drag = { ...base, mode: 'box' }; return; }
  const h = e.button === 0 ? hitTest(e.clientX, e.clientY) : null;
  const multi = opts.edit && e.button === 0 && (e.ctrlKey || e.metaKey);
  if (multi && h && !h.portal && !h.m.locked && grabbable(h.m)) {
    // Ctrl/Cmd-click adds or removes a map from the selection; Ctrl/Cmd-drag moves the selection plus it.
    const group = [...new Set([...selection, h.m])];
    drag = { ...base, mode: 'move', toggle: h.m, group: group.map((m) => [m, m.x, m.y]) };
    return;
  }
  if (multi && h?.m.locked) { toast(`${h.m.name} is fixed in place, so it can't be selected`); drag = { ...base, mode: 'none' }; return; }
  if (h && !h.portal && !h.m.locked && grabbable(h.m)) {
    if (!selection.has(h.m)) { selection.clear(); invalidate(); }
    const group = selection.has(h.m) ? [...selection] : [h.m];
    drag = { ...base, mode: 'move', group: group.map((m) => [m, m.x, m.y]) };
    return;
  }
  drag = { ...base, mode: 'pan', locked: opts.edit && h?.m.locked && !h.portal ? h.m : null };
  glCanvas.classList.add('dragging');
});
glCanvas.addEventListener('pointermove', (e) => {
  if (!drag) { altHeld = e.altKey; lastPointer.shift = e.shiftKey; updateHover(e.clientX, e.clientY); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
  if (drag.touch) drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) / 2); // fingers wobble more than mice
  else drag.moved += Math.abs(dx) + Math.abs(dy);
  drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
  if (drag.moved < 5) return;
  clearTimeout(drag.hold);
  hideTip();
  if (drag.mode === 'move') {
    glCanvas.classList.add('dragging');
    const wx = (e.clientX - drag.x0) / cam.s, wy = (e.clientY - drag.y0) / cam.s;
    for (const [m, x, y] of drag.group) moveMap(m, Math.round(x + wx), Math.round(y + wy));
  } else if (drag.mode === 'banner') {
    glCanvas.classList.add('dragging');
    setBanner(drag.key, [Math.round(drag.start[0] + (e.clientX - drag.x0) / cam.s), Math.round(drag.start[1] + (e.clientY - drag.y0) / cam.s)]);
  } else if (drag.mode === 'handle') {
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    setHandlePos(drag.h, [wx - drag.h.m.x, wy - drag.h.m.y]);
  } else if (drag.mode === 'box') {
    box = [drag.x0, drag.y0, e.clientX, e.clientY];
  } else if (drag.mode === 'pan') {
    if (drag.locked && !drag.warned) { drag.warned = true; toast(`${drag.locked.name} is fixed in place: dragging pans instead`); }
    cam.x -= dx / cam.s; cam.y -= dy / cam.s;
    drag.samples.push({ dx, dy, t: now });
    while (drag.samples.length && now - drag.samples[0].t > 80) drag.samples.shift();
  }
  invalidate();
});
const endDrag = (e) => {
  if (!drag) return;
  glCanvas.classList.remove('dragging');
  const d = drag; drag = null;
  clearTimeout(d.hold);
  const isClick = d.moved < 5 && e.type === 'pointerup';
  if (d.mode === 'none') return;
  if (d.mode === 'banner') {
    const to = bannerOff.get(d.key) ?? null;
    if (d.moved < 5) setBanner(d.key, d.was); else moveBanner(d.key, d.was, to);
    return;
  }
  if (d.mode === 'handle') {
    if (isClick) { setHandlePos(d.h, d.start, true); click(e.clientX, e.clientY, e.shiftKey); return; }
    const h = d.h, from = d.start, to = handlePos(h);
    if (from[0] === to[0] && from[1] === to[1]) return;
    pushUndo(`moving the ${handleName(h)}`, () => setHandlePos(h, from, true));
    return;
  }
  if (d.mode === 'move') {
    if (isClick && d.toggle) {
      if (selection.has(d.toggle)) selection.delete(d.toggle); else selection.add(d.toggle);
      toast(selection.size ? `${selection.size} map${selection.size === 1 ? '' : 's'} selected` : 'Selection cleared');
      invalidate(); return;
    }
    if (isClick) { for (const [m, x, y] of d.group) moveMap(m, x, y); click(e.clientX, e.clientY, e.shiftKey); return; }
    if (d.toggle) { selection.add(d.toggle); invalidate(); }
    commitMoves(d.group.map(([m, x, y]) => [m, x, y, m.x, m.y]));
    return;
  }
  if (d.mode === 'box') {
    const b = box; box = null;
    if (isClick || !b) { invalidate(); if (isClick) click(e.clientX, e.clientY, !d.touch); return; }
    const [ax, ay] = toWorld(Math.min(b[0], b[2]), Math.min(b[1], b[3]));
    const [bx, by] = toWorld(Math.max(b[0], b[2]), Math.max(b[1], b[3]));
    setArea(query(ax, ay, bx, by).filter(shown));
    if (d.touch) { setAreaMode(false); if (opts.edit) setMoveMode(true); }
    if (!opts.edit) { invalidate(); return; }
    selection.clear();
    for (const m of query(ax, ay, bx, by)) if (!m.locked) selection.add(m);
    const skipped = query(ax, ay, bx, by).filter((m) => m.locked).length;
    toast(selection.size ? `${selection.size} map${selection.size === 1 ? '' : 's'} selected: drag one to move them all${skipped ? ' (towns stay put)' : ''}` : 'No movable maps in that box');
    invalidate();
    return;
  }
  const now = performance.now();
  const recent = d.samples.filter((s) => now - s.t < 80);
  if (recent.length > 1 && now - d.t < 40) {
    const span = Math.max(16, now - recent[0].t);
    velocity.x = recent.reduce((a, s) => a + s.dx, 0) / span;
    velocity.y = recent.reduce((a, s) => a + s.dy, 0) / span;
    inertiaActive = true; lastInertia = now; invalidate();
  }
  if (isClick) {
    if (d.touch && doubleTap(e.clientX, e.clientY)) return;
    if ((selection.size || area.size) && !hitTest(e.clientX, e.clientY) && !lineAt(e.clientX, e.clientY)) { selection.clear(); clearArea(); }
    click(e.clientX, e.clientY, e.shiftKey);
  }
};
glCanvas.addEventListener('pointerup', endDrag);
// Right-click a green line's end square for a small menu (hide or show that line). Elsewhere the
// browser menu stays off, since on macOS Ctrl-click (selecting) arrives as a right-click.
const ctxMenu = $('ctx');
function closeMenu() { ctxMenu.style.display = 'none'; ctxMenu.innerHTML = ''; }
function setLineHidden(L, off) {
  if (L.off === off) return;
  const was = L.off; L.off = off;
  const name = lineName(L);
  pushUndo(`${off ? 'hiding' : 'showing'} the line ${name}`, () => { L.off = was; });
  toast(`${off ? 'Hidden' : 'Shown'}: line ${name} (Ctrl+Z to undo)`);
}
// Mark a line unsure (?) or sure again, with a note that travels with the exported edits.
function setGuess(L, guess, note) {
  const was = [L.guess, L.note, L.pa?.guess, L.pb?.guess];
  L.guess = guess; L.note = note;
  if (!guess && L.pa) { if (L.pa.extra) L.pa.guess = false; if (L.pb.extra) L.pb.guess = false; } // brown line: its added portals too
  pushUndo(`${guess ? 'marking' : 'unmarking'} ${lineName(L)}`, () => {
    [L.guess, L.note] = was;
    if (L.pa) { L.pa.guess = was[2]; L.pb.guess = was[3]; }
  });
  toast(guess ? `Marked ? ${lineName(L)}${note ? ': ' + note : ''}` : `Removed ? from ${lineName(L)}`);
}
function openMenu(e, L) {
  const items = [`<button data-act="hide">${L.off ? 'Show line' : 'Hide line'}</button>`];
  if (L.guess) items.push('<button data-act="note">Edit note…</button>', '<button data-act="unguess">Remove ?</button>');
  else items.push('<button data-act="guess">Add ? with a note…</button>');
  if (L.note) items.push('<button data-act="nonote">Remove note</button>');
  ctxMenu.innerHTML = `<div class="ctx-title">${esc(lineName(L))}${L.note ? `<br><i>${esc(L.note)}</i>` : ''}</div>${items.join('')}`;
  ctxMenu.style.display = 'block';
  const place = () => {
    ctxMenu.style.left = Math.max(6, Math.min(vw - ctxMenu.offsetWidth - 6, e.clientX + 4)) + 'px';
    ctxMenu.style.top = Math.max(6, Math.min(vh - ctxMenu.offsetHeight - 6, e.clientY + 4)) + 'px';
  };
  place();
  const editNote = (guessAfter) => {
    ctxMenu.innerHTML = `<div class="ctx-title">${esc(lineName(L))}</div><textarea rows="3" placeholder="Note (optional): what's unsure, what to check…">${esc(L.note)}</textarea><div class="ctx-row"><button data-act="cancel">Cancel</button><button data-act="save" class="primary">${L.guess ? 'Save note' : 'Add ?'}</button></div>`;
    place();
    const ta = ctxMenu.querySelector('textarea');
    ta.focus(); ta.select();
    const save = () => { setGuess(L, guessAfter, ta.value.trim()); closeMenu(); };
    ctxMenu.querySelector('[data-act=save]').onclick = save;
    ctxMenu.querySelector('[data-act=cancel]').onclick = closeMenu;
    ta.onkeydown = (k) => { if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); save(); } };
  };
  ctxMenu.onclick = (ev) => {
    const act = ev.target.closest('button')?.dataset.act;
    if (act === 'hide') { setLineHidden(L, !L.off); closeMenu(); }
    else if (act === 'guess' || act === 'note') editNote(true);
    else if (act === 'nonote') { const was = L.note; L.note = ''; pushUndo(`removing the note on ${lineName(L)}`, () => { L.note = was; }); toast(`Removed the note from ${lineName(L)} (Ctrl+Z to undo)`); closeMenu(); }
    else if (act === 'unguess') { setGuess(L, false, L.note); closeMenu(); }
  };
}
// Right-click a map: where its return scroll goes.
function setReturnTown(m, v) {
  if (m.ret === v) return;
  const was = m.ret; m.ret = v;
  pushUndo(`return town of ${m.name}`, () => { m.ret = was; });
  const t = townById.get(returnTown(m));
  toast(`${m.name}: return scroll ${t ? '→ ' + t.name : 'doesn\'t work'}${v == null ? ' (from the game)' : ''}`);
  if (!opts.skeleton) setOpt('glow', 'town');
}
function openTownMenu(e, m) {
  const cur = returnTown(m), est = townById.get(m.retEst);
  const opt = (v, label, color) => `<button data-v="${v}"><span class="sw"${color ? ` style="background:${color}"` : ''}></span>${label}</button>`;
  ctxMenu.innerHTML = `<div class="ctx-title">${esc(m.name)}<br><i>Return scroll goes to…</i></div>` +
    TOWNS.map((t) => opt(t.id, esc(t.name) + (cur === t.id ? ' ✓' : ''), t.color)).join('') +
    opt('none', 'No return scroll' + (cur === 'none' ? ' ✓' : '')) +
    `<button data-v="">Use the game's (${est ? esc(est.name) : 'none'})${m.ret == null ? ' ✓' : ''}</button>`;
  ctxMenu.style.display = 'block';
  ctxMenu.style.left = Math.max(6, Math.min(vw - ctxMenu.offsetWidth - 6, e.clientX + 4)) + 'px';
  ctxMenu.style.top = Math.max(6, Math.min(vh - ctxMenu.offsetHeight - 6, e.clientY + 4)) + 'px';
  ctxMenu.onclick = (ev) => {
    const b = ev.target.closest('button[data-v]');
    if (!b) return;
    setReturnTown(m, b.dataset.v || null); closeMenu();
  };
}
glCanvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!opts.edit || touchUI) return; // touch has its own tap and hold
  const bn = bannerAt(e.clientX, e.clientY);
  if (bn) {
    closeMenu(); hideTip();
    if (bannerMoved(bn.key)) { moveBanner(bn.key, bannerOff.get(bn.key) ?? null, bannerOff0.get(bn.key) ?? null); toast(`Put ${bannerName(bn.key)} back (Ctrl+Z to undo)`); }
    return;
  }
  if (e.ctrlKey && !e.button) return; // macOS Ctrl-click: that's a selection click
  const h = handleAt(e.clientX, e.clientY);
  const ln = h?.L ?? lineAt(e.clientX, e.clientY);
  if (ln) { hideTip(); openMenu(e, ln); return; }
  const hm = hitTest(e.clientX, e.clientY);
  if (hm) openTownMenu(e, hm.m); else closeMenu();
});
addEventListener('pointerdown', (e) => { if (!ctxMenu.contains(e.target)) closeMenu(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); }, true);
glCanvas.addEventListener('pointercancel', endDrag);
glCanvas.addEventListener('pointerleave', () => { if (!drag) { hover = null; hoverLine = null; hideTip(); invalidate(); } });

const fingers = new Map();
let pinch = null, pinched = false; // pinched: ignore what is left of the gesture until every finger is up
const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || e.target !== glCanvas) return;
  if (e.isPrimary) { fingers.clear(); pinch = null; pinched = false; }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size < 2) return;
  e.stopPropagation();
  try { glCanvas.setPointerCapture(e.pointerId); } catch { /* synthetic events have no live pointer */ }
  clearTimeout(drag?.hold);
  if (drag?.mode === 'banner') setBanner(drag.key, drag.was);
  drag = null; box = null; flight = null; inertiaActive = false; pinched = true;
  glCanvas.classList.remove('dragging'); hideTip();
  pinch = fingers.size === 2 ? spread() : null;
}, true);
addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinched) return;
  e.stopPropagation();
  if (!pinch) return;
  const now = spread();
  cam.x -= (now.x - pinch.x) / cam.s; cam.y -= (now.y - pinch.y) / cam.s;
  zoomAt(now.x, now.y, now.d / pinch.d);
  pinch = now;
}, true);
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => {
  if (!fingers.delete(e.pointerId) || !pinched) return;
  e.stopPropagation();
  pinch = fingers.size === 2 ? spread() : null;
  if (!fingers.size) { pinched = false; hover = null; hideTip(); invalidate(); }
}, true);
glCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  flight = null;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1;
  const dy = e.deltaY * unit;
  // Pinch on a trackpad arrives as ctrl+wheel with small deltas: zoom harder per unit.
  zoomAt(e.clientX, e.clientY, Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0022)));
}, { passive: false });
glCanvas.addEventListener('dblclick', (e) => {
  if (performance.now() - lastTap.any < 1000) return; // a double-tap, handled already
  // Zoom in (shift: out), keeping the clicked point under the cursor.
  const [wx, wy] = toWorld(e.clientX, e.clientY);
  const s = Math.min(MAX_S, Math.max(MIN_S(), cam.s * (e.shiftKey ? 0.4 : 2.5)));
  flyTo(wx - (e.clientX - vw / 2) / s, wy - (e.clientY - vh / 2) / s, s, 450);
});
