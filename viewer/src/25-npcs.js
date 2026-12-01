let npcPin = null; // [map, x, y, name]
// Circles around found NPCs: between the maps and the labels, turning on their own without redrawing the map.
const pinEls = [];
function drawNpcPin() {
  let n = 0;
  for (const o of new Set([npcPin, npcAt('a', routeFrom()), npcAt('b', routeTo())])) {
    if (!o || !shown(o.m) || cam.s < focusScale(o.m) * 0.995) continue;
    const r = Math.max(24, 66 * cam.s) + 4 * Math.max(0.7, Math.min(2.2, cam.s * 2.2)), [x, y0] = toScreen(o.m.x + o.x, o.m.y + o.y), y = y0 - 34 * cam.s;
    if (x < -r - 4 || y < -r - 4 || x > vw + r + 4 || y > vh + r + 4) continue;
    let el = pinEls[n];
    if (!el) {
      $('pins').insertAdjacentHTML('beforeend', '<svg><g><circle/><circle/></g></svg>');
      el = pinEls[n] = $('pins').lastElementChild;
    }
    n++;
    const d = 2 * r + 8;
    el.style.display = 'block'; el.style.width = el.style.height = d + 'px';
    el.style.transform = `translate(${x - d / 2}px, ${y - d / 2}px)`;
    for (const c of el.querySelectorAll('circle')) { c.setAttribute('cx', d / 2); c.setAttribute('cy', d / 2); c.setAttribute('r', r); c.setAttribute('pathLength', 2 * Math.max(10, Math.round(r * 0.4))); }
  }
  for (; n < pinEls.length; n++) pinEls[n].style.display = 'none';
}
let npcAll = null;
// One entry per NPC name, with every place it stands.
function npcGroups(t) {
  const g = new Map();
  for (const o of npcAll ?? []) if (shown(o.m) && (!t || o.n.toLowerCase().includes(t))) (g.get(o.n) ?? g.set(o.n, { n: o.n, at: [] }).get(o.n)).at.push(o);
  return [...g.values()];
}
function npcWhere(at) {
  const n = new Set(at.map((o) => o.m)).size;
  return n > 1 ? `${n} maps ›` : at.length > 1 ? `${at.length} places ›` : esc(at[0].m.name);
}
// Popout under a search box for choosing which of an NPC's places is meant.
const locPop = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'locpop', className: 'pop' }));
let locDone = null;
function closeSpots() { locPop.classList.remove('open'); locDone = null; }
function pickSpot(name, spots, box, done) {
  if (spots.length === 1) { closeSpots(); done(spots[0]); return; }
  const base = (o) => o.m.name, dup = (o) => spots.some((x) => x.m !== o.m && base(x) === base(o)), many = new Map();
  spots = [...spots].sort((x, y) => base(x).localeCompare(base(y)) || x.m.id.localeCompare(y.m.id) || x.x - y.x);
  const side = (o) => {
    const i = (many.get(o.m) ?? 0) + 1; many.set(o.m, i);
    return [dup(o) ? o.m.id : '', spots.filter((x) => x.m === o.m).length > 1 ? `place ${i}` : ''].filter(Boolean).join(' · ');
  };
  locPop.innerHTML = `<h4>Which ${esc(name)}?</h4>` + spots.map((o, i) => { const t = side(o); return `<div tabindex="-1" data-i="${i}">${esc(base(o))}${t ? `<span>${t}</span>` : ''}</div>`; }).join('');
  const r = box.getBoundingClientRect(), w = Math.min(320, innerWidth - 16);
  locPop.style.width = `${w}px`;
  locPop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left))}px`;
  locPop.style.top = `${r.bottom + 4}px`;
  locPop.style.maxHeight = `${Math.max(120, Math.min(480, innerHeight - r.bottom - 16))}px`;
  box.blur();
  locPop.classList.add('open');
  locPop.scrollTop = 0;
  locDone = (i) => { closeSpots(); done(spots[i]); };
  locPop.querySelector('[data-i]').focus({ preventScroll: true });
}
locPop.addEventListener('click', (e) => { const d = e.target.closest('[data-i]'); if (d) locDone?.(+d.dataset.i); });
locPop.addEventListener('keydown', (e) => {
  e.stopPropagation();
  const all = [...locPop.querySelectorAll('[data-i]')], i = all.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus(); }
  else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); locDone?.(i); }
  else if (e.key === 'Escape') closeSpots();
});
addEventListener('pointerdown', (e) => { if (!locPop.contains(e.target)) closeSpots(); }, true);
addEventListener('focusin', (e) => { if (!locPop.contains(e.target)) closeSpots(); });
addEventListener('resize', () => { if (!touchUI) closeSpots(); });
addEventListener('orientationchange', closeSpots);
async function loadNpcs() {
  if (npcAll) return;
  try {
    const d = await fetch(`${DATA}npcs.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    npcAll = d.map(([n, id, x, y]) => ({ n, m: byId.get(id), x, y })).filter((o) => o.m);
  } catch (e) { console.warn('NPC list not loaded:', e); npcFail = true; if (findOpen) renderResults(); return; }
  if (findOpen) renderResults();
}
function goNpc(o) {
  if (!o) return;
  npcPin = o; setMobMin(touchUI && opts.listMin);
  if (!opts.skeleton) setOpt('npcs', true);
  const s = Math.max(MIN_S(), Math.min(MAX_S, Math.max(0.45 / o.m.sc, focusScale(o.m))));
  focusMap = null;
  flyTo(o.m.x + o.x, o.m.y + o.y + (vh / 2 - midY()) / s, s);
}
function setHelp(on) { $('help').classList.toggle('open', on); $('bHelp').setAttribute('aria-expanded', on); }
$('bHelp').onclick = () => setHelp(!$('help').classList.contains('open'));
addEventListener('pointerdown', (e) => {
  if (!e.target.closest?.('#help, #bHelp')) setHelp(false);
  if (document.activeElement === q && !e.target.closest?.('.find')) q.blur();
}, true);
