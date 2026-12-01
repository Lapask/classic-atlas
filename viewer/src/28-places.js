if (PP) $('goPic').src = `${DATA}portal-plain.webp`; // the picture on the places button
// Places of interest: each frames every map of its region.
const PLACES = [['010001000', 'Henesys'], ['010002000', 'Ellinia'], ['010004000', 'Perion'], ['010003000', 'Kerning City'], ['010005000', 'Sleepywood'], ['010006000', 'Forgotten Hollow'], ['010000000', 'Lith Harbor'], ['000', 'Maple Island'], ['010007', 'Florina Beach']];
const onIsland = (m) => (m.id.startsWith('000') ? '000' : m.id.startsWith('010007') ? '010007' : null);
function placeMaps(key) {
  const all = maps.filter((m) => !m.hidden);
  if (key.length < 9) return all.filter((m) => onIsland(m) === key);
  const of = (m) => (townById.has(returnTown(m)) && !onIsland(m) ? returnTown(m) : null), towns = all.filter(of);
  const near = (m) => { // no return town of its own: it belongs with the town maps right beside it
    if (onIsland(m) || /^08000[02]/.test(m.id)) return null; // party quest and Free Market maps stand apart
    let best = null, d = 4500;
    for (const o of towns) { const e = Math.hypot(Math.max(o.x - m.x - m.w, 0, m.x - o.x - o.w), Math.max(o.y - m.y - m.h, 0, m.y - o.y - o.h)); if (e < d) { d = e; best = o; } }
    return best && of(best);
  };
  return all.filter((m) => (of(m) ?? near(m)) === key);
}
function goPlace(key) {
  const ms = placeMaps(key);
  if (!ms.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of ms) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  focusMap = null;
  const pad = sheetUI() ? 16 : 28, res = $('msres').getBoundingClientRect();
  const l = pad, t = $('bar').getBoundingClientRect().bottom + pad, r = (!sheetUI() && res.width && !$('msres').classList.contains('moved') ? res.left : vw) - pad, b = vh - (sheetUI() ? sheetH + 62 : 0) - pad;
  const w = Math.max(80, r - l), h = Math.max(80, b - t), s = Math.max(MIN_S(), Math.min(MAX_S, w / (x1 - x0), h / (y1 - y0)));
  flyTo((x0 + x1) / 2 - (l + w / 2 - vw / 2) / s, (y0 + y1) / 2 - (t + h / 2 - vh / 2) / s, s, 800);
}
{
  const box = $('go'), btn = $('bGo'), menu = $('gomenu');
  menu.innerHTML = '<div><h4>Go to</h4>' + PLACES.filter(([k]) => placeMaps(k).length).map(([k, n]) => `<button data-place="${k}"><i style="background:${townById.get(k)?.color ?? PLACE_COLORS[k]}"></i>${n}</button>`).join('') + '</div>';
  let timer = 0;
  const set = (on) => { clearTimeout(timer); box.classList.toggle('open', on); btn.setAttribute('aria-expanded', on); };
  const isOpen = () => box.classList.contains('open');
  if (!touchUI) {
    box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !e.buttons) { hover = null; hideTip(); set(true); } });
    box.addEventListener('pointerleave', () => { clearTimeout(timer); timer = setTimeout(() => set(false), 220); });
  }
  btn.addEventListener('click', (e) => set(touchUI || e.detail === 0 ? !isOpen() : true)); // a mouse has already opened it by hovering
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-place]'); if (!b) return;
    goPlace(b.dataset.place);
    if (touchUI) set(false);
  });
  addEventListener('pointerdown', (e) => { if (!box.contains(e.target)) set(false); }, true);
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) set(false); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); if (menu.contains(document.activeElement)) btn.focus(); set(false); } });
}

let hashTimer = 0;
function saveHashSoon() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => history.replaceState(null, '', atHome() ? location.pathname + location.search : `#${cam.x.toFixed(0)},${cam.y.toFixed(0)},${cam.s.toFixed(5)}`), 300);
}

addEventListener('resize', resize);
resize();
{
  const h = location.hash.slice(1).split(',').map(Number);
  if (h.length === 3 && h.every(Number.isFinite) && h[2] > 0) { cam.x = h[0]; cam.y = h[1]; cam.s = h[2]; }
  else Object.assign(cam, home = homeView());
}
loadLife().catch((e) => console.warn('mobs and NPCs not loaded:', e)).finally(() => { boot.life = true; });
invalidate();

{
  const el = $('load'), bar = el?.querySelector('i'), t0 = performance.now();
  clearTimeout(window.loadGuard);
  let settledAt = -1, shownFor = 0, tick = t0;
  const timer = setInterval(() => {
    const need = new Set(boot.seen.filter((m) => m.thumb).map((m) => m.thumb[0]));
    let sheetsLeft = 0, sheetsAll = 0;
    for (const i of need) { sheetsAll += 2; sheetsLeft += sharpSheet[i] ? 0 : sheets[i] ? 1 : 2; }
    const ovLeft = boot.seen.filter((m) => ovCache.get(m.id) === 'loading').length;
    const lifeLeft = cam.s > LIFE_FADE[0] && !boot.life ? 1 : 0;
    boot.most = Math.max(boot.most, boot.missing);
    const left = sheetsLeft + (glow.ready ? 0 : 1) + (3 - boot.bg) + boot.missing + ovLeft + lifeLeft + uploads.length;
    const all = sheetsAll + 4 + boot.most + ovLeft + lifeLeft;
    if (bar && boot.frames) bar.style.transform = `scaleX(${Math.max(0.04, 1 - Math.min(1, left / all))})`;
    const t = performance.now(); if (!document.hidden) shownFor += Math.min(250, t - tick); tick = t;
    const late = shownFor > 15000;
    if (!boot.frames && !late) { invalidate(); return; }
    if (left || boot.animating) settledAt = -1;
    else if (settledAt < 0) { settledAt = boot.frames; invalidate(); }
    else if (boot.frames < settledAt + 3) invalidate();
    if (!late && (settledAt < 0 || boot.frames < settledAt + 3)) return;
    clearInterval(timer);
    boot.done = true; boot.ms = Math.round(performance.now() - t0); boot.late = late;
    document.body.classList.add('reveal'); el?.classList.add('out');
    setTimeout(() => { el?.remove(); document.body.classList.remove('reveal'); }, 1200);
  }, 60);
}
window.__world = { lineAt, get linePin() { return linePin; }, get hoverLine() { return hoverLine; }, boot, setGuess, openMenu, links, setLineHidden, toggleHidden, extraPortals, get handles() { return handles; }, npcLinks, shortestPath, hitTest, grabbable, selection, undo, resetMap, exportMoves, commitMoves, moveMap, get undoDepth() { return undoStack.length; }, frame, setRoute, clearRoute, get route() { return route; }, cam, stats, cache, inflight, maps, flyTo, flyToMap, byId, zoomAt, get cacheBytes() { return cacheBytes; } };
