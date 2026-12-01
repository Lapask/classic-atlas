const mobMaps = (n) => (mobIndex.get(n) ?? []).filter((m) => !m.hidden); // hidden maps are left out
const mobSel = new Set();
try { for (const n of JSON.parse(localStorage.getItem(MOBSEL_KEY) ?? '[]')) if (mobIndex.has(n)) mobSel.add(n); } catch { /* none saved */ }
let mobRank = new Map(); // map -> { rank, rate, exp, spawns }
const msChips = $('mschips'), msMaps = $('msmaps');

function rankMobMaps() {
  const rows = [];
  if (mobSel.size) for (const m of maps) {
    if (m.hidden) continue;
    let rate = 0, exp = 0, spawns = 0; const kinds = [];
    for (const [n, c, r = 0, e = 0] of m.mobKinds) if (mobSel.has(n)) { kinds.push([n, c]); rate += r; exp += e; spawns += c; }
    if (kinds.length) rows.push({ m, rate, exp, spawns, kinds: kinds.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) });
  }
  rows.sort((a, b) => b.rate - a.rate || b.spawns - a.spawns || a.m.name.localeCompare(b.m.name));
  mobRank = new Map(rows.map((r, i) => [r.m, { ...r, rank: i + 1 }]));
  return rows;
}
// Zooms so every numbered map, with its number, is in the space the panels leave free.
const msFit = $('msfit');
function fitRanks() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of mobRank.keys()) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  if (x1 < x0) return;
  const edge = (id, k, none) => { const r = $(id).getBoundingClientRect(); return r.width ? r[k] : none; };
  const l = 20, t = edge('bar', 'bottom', 0) + 40, r = (vw > 700 && !$('msres').classList.contains('moved') ? edge('msres', 'left', vw) : vw) - 20, b = vh - 40 - sheetH;
  const w = Math.max(160, r - l), h = Math.max(160, b - t);
  const s = Math.max(MIN_S(), Math.min(0.35, w / (x1 - x0), h / (y1 - y0)));
  focusMap = null;
  flyTo((x0 + x1) / 2 - (l + w / 2 - vw / 2) / s, (y0 + y1) / 2 - (t + h / 2 - vh / 2) / s, s);
}
msFit.onclick = fitRanks;
const markMobRows = () => { for (const tr of [...mobPanel.querySelectorAll('tr'), ...$('areasum').querySelectorAll('tr[data-n]')]) tr.classList.toggle('on', mobSel.has(tr.dataset.n)); };
// What was found, as chips: beside the search box, or in the bottom sheet on a phone.
let resMin = false;
function renderChips() {
  const phone = sheetUI(), home = phone ? $('msres') : $('bar');
  if (msChips.parentElement !== home) { if (phone) home.prepend(msChips); else home.querySelector('.find').after(msChips); }
  if (place && !shown(place)) place = null;
  const one = (k, n, label, cls) => `<span class="chip ${cls}"><button data-go="${k}" data-n="${esc(n)}"${k === 'mob' ? ' tabindex="-1"' : ` title="Go to ${esc(label)}"`}>${esc(label)}</button><button data-off="${k}" data-n="${esc(n)}" aria-label="Remove ${esc(label)}" title="Remove">×</button></span>`;
  msChips.innerHTML = (npcPin ? one('npc', '', npcPin.n, 'npc') : place && !phone ? one('map', '', place.name, 'map') : '')
    + [...mobSel].map((n) => one('mob', n, n, 'mob')).join('') + (mobSel.size > 1 ? '<button data-clear="1" class="clr">Clear mobs</button>' : '');
  $('msres').classList.toggle('open', mobSel.size > 0 || (phone && !!npcPin));
  msChips.classList.remove('over');
  msChips.classList.toggle('over', msChips.scrollWidth > msChips.clientWidth + 1);
}
function renderMobSearch() {
  for (const n of [...mobSel]) if (!mobMaps(n).length) mobSel.delete(n);
  renderChips();
  const rows = rankMobMaps();
  markMobRows();
  $('mshead').style.display = rows.length ? 'flex' : 'none';
  const picked = [...mobSel], one = picked.length === 1;
  $('mstitle').textContent = one ? `Where to find ${picked[0]}` : `Where to find ${picked.length} mobs`;
  $('mswhat').innerHTML = one ? '' : picked.map((n) => `<span class="ms">${esc(n)}<button data-n="${esc(n)}" aria-label="Remove ${esc(n)}" title="Remove">×</button></span>`).join('') + '<button data-clear="1">Clear all</button>';
  $('mscount').innerHTML = rows.length ? `<b>${rows.length} map${rows.length === 1 ? '' : 's'}</b> ${one ? (rows.length === 1 ? 'has it' : 'have it') : rows.length === 1 ? 'has at least one of these' : 'have at least one of these'}${rows.length > 1 ? ', best first by estimated kills per hour (rough, not very accurate)' : ''}` : '';
  $('msres').classList.toggle('folded', resMin);
  $('msmin').setAttribute('aria-expanded', !resMin);
  const spawnsOf = (r) => `${r.spawns} spawn${r.spawns === 1 ? '' : 's'}`;
  const kindsOf = (r) => (one ? spawnsOf(r) : r.kinds.map(([n, c]) => `${esc(n)} ×${c}`).join(' · '));
  msMaps.innerHTML = rows.length ? '<ol>' +
    rows.map((r, i) => `<li data-i="${r.m.i}" title="Go to ${esc(r.m.name)}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.m.name)}<small title="${one ? '' : `${spawnsOf(r)}: `}${kindsOf(r)}">${kindsOf(r)}</small></span></li>`).join('') + '</ol>' : '';
  msFit.style.display = msMaps.style.display = rows.length ? 'block' : 'none';
  if (findOpen) renderResults();
  try { localStorage.setItem(MOBSEL_KEY, JSON.stringify([...mobSel])); } catch { /* storage blocked */ }
  invalidate();
}
function toggleMob(n) { if (mobSel.has(n)) mobSel.delete(n); else { mobSel.add(n); if (mobSel.size === 1) resMin = false; } renderMobSearch(); }
$('mswhat').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.clear) mobSel.clear(); else mobSel.delete(b.dataset.n);
  renderMobSearch();
});
$('msmin').onclick = () => { resMin = !resMin; renderMobSearch(); };
msChips.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.clear) mobSel.clear();
  else if (b.dataset.off === 'npc') npcPin = null;
  else if (b.dataset.off === 'map') place = null;
  else if (b.dataset.off === 'mob') mobSel.delete(b.dataset.n);
  else { if (b.dataset.go === 'npc') goNpc(npcPin); else if (b.dataset.go === 'map') flyToMap(place); else fitRanks(); return; }
  renderMobSearch();
});
msChips.addEventListener('wheel', (e) => { if (!e.deltaX && msChips.scrollWidth > msChips.clientWidth) { msChips.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
addEventListener('resize', () => setTimeout(renderChips));
msMaps.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) flyToMap(maps[+li.dataset.i], 700); });
// Narrow windows: drop the column below the top bar instead of over its buttons.
function placeRightColumn() {
  const bar = $('bar').getBoundingClientRect(), col = $('rcol');
  col.style.top = bar.bottom + 8 + 'px';
}
addEventListener('resize', placeRightColumn);
placeRightColumn();
setTimeout(renderMobSearch); // after the rest of the file has run (esc is defined further down)
mobPanel.addEventListener('mouseover', (e) => { if (touchUI) return; const n = e.target.closest('tr')?.dataset.n ?? null; if (n !== mobHi) { mobHi = n; invalidate(); } });
mobPanel.addEventListener('click', (e) => { const n = e.target.closest('tr.go')?.dataset.n; if (n) toggleMob(n); });
mobPanel.addEventListener('mouseleave', () => { mobHi = null; invalidate(); });

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function click(sx, sy, shift) {
  if (!shift) {
    const ln = lineAt(sx, sy), was = linePin;
    if (ln) {
      linePin = ln === was ? null : ln; lineAt0 = performance.now(); invalidate();
      if (touchUI) { if (linePin) toast(lineName(ln)); } else updateHover(sx, sy);
      return;
    }
    if (was) { linePin = null; invalidate(); }
  }
  const h = hitTest(sx, sy);
  if (touchUI && h?.npc) { openHold(sx, sy, h); return; }
  if (shift && h) {
    if (!routeStart || route) { endNpc = {}; route = null; routeWant = null; routeStart = h.m; renderRoutePanel(); toast(`Route from ${h.m.name}: shift-click the destination`); }
    else if (h.m !== routeStart) { const a = routeStart; routeStart = null; routeWant = null; endNpc.b = null; setRoute(a, h.m); }
    return;
  }
  if (h?.portal && shown(byId.get(h.portal.to))) { flyToMap(byId.get(h.portal.to)); return; }
  if (h?.mob) { if (!h.m.hidden && mobMaps(h.mob.n).length) { toggleMob(h.mob.n); if (touchUI) toast(mobSel.has(h.mob.n) ? `Showing every map with ${h.mob.n}` : `No longer showing ${h.mob.n}`); else updateHover(sx, sy); } else toast(`${h.mob.n} isn't in the mob search`); return; }
  if (h) setMobMin(touchUI && opts.listMin);
  if (h && h.m.w * cam.s < vw * 0.5) flyToMap(h.m, 700);
}

const q = $('q'), results = $('results'), finds = $('finds'), KINDS = { map: 'Map', npc: 'NPC', mob: 'Mob' };
const RECENT_KEY = 'classic-atlas-recent', FEW = 8;
