function hitTest(sx, sy) {
  const [wx, wy] = toWorld(sx, sy);
  const m = query(wx, wy, wx + 1e-3, wy + 1e-3)[0];
  if (!m) return null;
  const sw = m.w * cam.s;
  if (sw >= DETAIL_MIN_PX) {
    const [mx, my] = toScreen(m.x, m.y);
    const r = 11 * Math.max(0.55, Math.min(1, sw / 900)) + (touchUI ? 10 : 3);
    const z = picScale(m);
    for (const p of m.portals) {
      if (!opts.dots && !picOn(p)) continue;
      const dx = sx - mx - p.x * cam.s, dy = sy - my - p.y * cam.s;
      if (picOn(p) ? Math.abs(dx) <= Math.max(r, 34 * z) && dy <= 8 * z + 4 && dy >= -110 * z - 4 : Math.hypot(dx, dy) <= r) return { m, portal: p };
    }
    const mob0 = mobAt(m, sx, sy); if (mob0) return { m, mob: mob0 };
    const ov = opts.mobs && ovCache.get(m.id);
    if (ov && ov !== 'loading') {
      const rr = 4 * Math.max(0.55, Math.min(1, sw / 900)) + (touchUI ? 10 : 4);
      for (const mob of ov.mobs) if (!drawn(mob.n) && Math.hypot(mx + mob.x * cam.s - sx, my + mob.y * cam.s - sy) <= rr) return { m, mob };
    }
    const on = opts.npcs && ovCache.get(m.id);
    if (on && on !== 'loading') {
      for (const n of on.npcs ?? []) {
        n.box ??= life && (life.npcs.get(m.id)?.find((b) => Math.abs(b.fx * m.sc - n.x) < 3 && Math.abs(b.fy * m.sc - n.y) < 80 * m.sc) ?? null);
        const b = n.box, q = cam.s * m.sc, dx = sx - mx - n.x * cam.s, dy = sy - my - n.y * cam.s;
        if (b ? dx >= b.l * q && dx <= (b.l + b.w) * q && sy - my >= b.y0 * q && sy - my <= (b.y0 + b.h) * q : Math.abs(dx) <= 25 * q + 3 && dy <= 4 && dy >= -70 * q - 4) return { m, npc: n };
      }
    }
  }
  return { m };
}

const tip = $('tip');
function hideTip() { tip.style.display = 'none'; }
const lastPointer = { x: -1, y: -1 };
let altHeld = false;
// A point on a map in game px at native size (what links.json uses).
const gamePos = (m, sx, sy) => { const [wx, wy] = toWorld(sx, sy); return [Math.round((wx - m.x) / m.sc), Math.round((wy - m.y) / m.sc)]; };
addEventListener('keydown', (e) => { if (e.key === 'Alt' && !altHeld) { altHeld = true; if (lastPointer.x >= 0) updateHover(lastPointer.x, lastPointer.y); } });
addEventListener('keyup', (e) => { if (e.key === 'Alt') { altHeld = false; if (lastPointer.x >= 0) updateHover(lastPointer.x, lastPointer.y); } });
addEventListener('blur', () => { altHeld = false; lastPointer.shift = false; });
for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => { if (e.key === 'Shift' && !e.repeat) { lastPointer.shift = type === 'keydown'; if (lastPointer.x >= 0 && !drag && glCanvas.matches(':hover')) updateHover(lastPointer.x, lastPointer.y); } });
function updateHover(sx, sy) {
  lastPointer.x = sx; lastPointer.y = sy;
  const bn = bannerAt(sx, sy), ln = bn || lastPointer.shift || touchUI ? null : lineAt(sx, sy), h = ln || bn ? null : hitTest(sx, sy);
  if (bn?.key !== lastPointer.banner) { lastPointer.banner = bn?.key; invalidate(); }
  if (ln !== hoverLine) { hoverLine = ln; lineAt0 = performance.now(); invalidate(); }
  const changed = h?.m !== hover?.m || h?.portal !== hover?.portal || h?.mob !== hover?.mob || h?.npc !== hover?.npc;
  hover = h;
  const onHandle = !drag && handleAt(sx, sy);
  if (!!onHandle !== !!lastPointer.onHandle || onHandle !== lastPointer.onHandle) { lastPointer.onHandle = onHandle; invalidate(); }
  const onReset = !!resetAt(sx, sy);
  if (onReset !== lastPointer.onReset) { lastPointer.onReset = onReset; invalidate(); }
  glCanvas.classList.toggle('pointer', onReset || !!(h?.portal && shown(byId.get(h.portal.to))) || !!(h?.mob && !h.m.hidden && mobMaps(h.mob.n).length));
  glCanvas.classList.toggle('movable', !!onHandle || !!bn || (!onReset && !!h && !h.portal && !h.m.locked && grabbable(h.m)));
  if (ln) {
    glCanvas.classList.add('pointer'); glCanvas.classList.remove('movable');
    const note = opts.edit && (ln.guess || ln.note) ? `<em>${ln.guess ? '? unsure' : 'Note'}${ln.note ? ': ' + esc(ln.note) : ''}</em>` : '';
    tip.innerHTML = `<b>${esc(ln.a.name)} ${ln.npc === undefined ? '↔' : '→'} ${esc(ln.b.name)}</b>${ln.npc ? `<span class="region">${esc(ln.npc)}</span>` : ''}<em>${ln === linePin ? 'Click to stop highlighting' : 'Click to highlight'}${opts.edit ? ' · right-click for options' : ''}</em>${note}`;
    tip.style.display = 'block';
    tip.style.left = Math.min(vw - tip.offsetWidth - 8, sx + 14) + 'px';
    tip.style.top = Math.min(vh - tip.offsetHeight - 8, sy + 16) + 'px';
    if (changed) invalidate();
    return;
  }
  if (!h) { hideTip(); if (changed) invalidate(); return; }
  let html = `<b>${esc(h.m.name)}</b><span class="region">${esc(M.cats?.[h.m.cat] ?? '')} · ${h.m.id}</span><em>${opts.edit && h.m.locked ? 'Fixed in place · ' : grabbable(h.m) ? 'Drag to move · ' : ''}Shift-click to plan a route</em>`;
  if (onReset) html = `<b>Reset ${esc(h.m.name)}</b><span class="region">Put it back where the build placed it</span>`;
  const noteHtml = (L) => (L.guess ? `<em>? unsure${L.note ? ': ' + esc(L.note) : ''}</em>` : L.note ? `<em>Note: ${esc(L.note)}</em>` : '');
  if (onHandle) html = onHandle.L?.off
    ? `<b>Hidden line</b><span class="region">${esc(handleName(onHandle))}</span><em>Right-click to show it again</em>`
    : `<b>Drag to adjust</b><span class="region">${esc(handleName(onHandle))}</span><em>Right-click for options</em>`;
  if (onHandle) html += noteHtml(onHandle.L);
  if (h.m.hidden) html += opts.edit ? '<em>Hidden · X to show it again</em>' : '<em>Hidden map</em>';
  if (opts.glow === 'town' && !h.portal && !h.npc && !h.mob && !onHandle) {
    const t = townById.get(returnTown(h.m));
    html += `<em>Return scroll: ${t ? esc(t.name) : 'none'}${h.m.ret == null ? '' : ' (set by hand)'}${opts.edit ? ' · right-click to change' : ''}</em>`;
  }
  if (h.portal) {
    const t = byId.get(h.portal.to);
    html = t ? `<b>${esc(t.name)}</b><span class="region">${esc(M.cats?.[t.cat] ?? '')}${region(t.id) !== region(h.m.id) ? ' · another region' : ''}</span><em>Click to go there</em>`
             : `<b>${h.portal.to}</b><span class="region">Map not saved</span>`;
  } else if (h.mob) html = `<b>${esc(h.mob.n)}</b>` + (!h.m.hidden && mobMaps(h.mob.n).length ? `<em>Click to ${mobSel.has(h.mob.n) ? 'stop showing' : 'show'} its maps</em>` : '');
  else if (h.npc) {
    const out = h.m.npcOut.filter((L) => L.npc === h.npc.n);
    if (!out.length && !altHeld) { hideTip(); if (changed) invalidate(); return; }
    html = out.map((L) => `<em>→ ${esc(L.b.name)}${L.label ? ` · ${esc(L.label)}` : ''}${opts.edit && L.guess ? ' (?)' : ''}${opts.edit && L.note ? ` · ${esc(L.note)}` : ''}</em>`).join('');
  }
  if (opts.edit && h.portal?.guess) html += '<em>Position is a guess (links.json)</em>';
  if (altHeld) {
    const [gx, gy] = gamePos(h.m, sx, sy);
    html += `<em>${h.m.id} @ ${gx}, ${gy} · Alt-click copies</em>`;
  }
  tip.innerHTML = html;
  tip.style.display = 'block';
  tip.style.left = Math.min(vw - tip.offsetWidth - 8, sx + 14) + 'px';
  tip.style.top = Math.min(vh - tip.offsetHeight - 8, sy + 16) + 'px';
  if (changed) invalidate();
}
