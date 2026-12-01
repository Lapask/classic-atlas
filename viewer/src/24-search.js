let hits = [], sel = 0, kind = 'all', more = false, findOpen = false, npcFail = false, recent = [];
try { recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]').filter((r) => Array.isArray(r) && Object.hasOwn(KINDS, r[0]) && typeof r[1] === 'string').slice(0, 24); } catch { /* none saved */ }
const mapTwice = new Set(), mapOnce = new Set();
for (const m of maps) (mapOnce.has(m.name) ? mapTwice : mapOnce).add(m.name);
const mapHit = (m) => ({ t: 'map', key: m.id, n: m.name, m });
const npcHit = (g) => ({ t: 'npc', key: g.n, n: g.n, at: g.at });
const mobHit = (n) => ({ t: 'mob', key: n, n });
function everyHit(k) {
  const a = [];
  if (k !== 'npc' && k !== 'mob') for (const m of maps) if (shown(m)) a.push(mapHit(m));
  if (k !== 'map' && k !== 'mob') for (const g of npcGroups('')) a.push(npcHit(g));
  if (k !== 'map' && k !== 'npc') for (const n of mobNames) if (mobMaps(n).length) a.push(mobHit(n));
  return a;
}
const hitOrder = (a, b) => a.n.localeCompare(b.n, undefined, { numeric: true }) || a.t.localeCompare(b.t) || a.key.localeCompare(b.key);
// Best match first: the whole name, its beginning, the beginning of a word, anywhere in it, then a map's number.
function matchRank(h, s) {
  const n = h.n.toLowerCase();
  if (n === s) return 0;
  const i = n.indexOf(s);
  if (i === 0) return 1;
  if (i > 0) return n.includes(' ' + s) ? 2 : 3;
  return h.t === 'map' && h.m.id.includes(s) ? 4 : -1;
}
function hitNote(h) {
  if (h.t === 'mob') { const n = mobMaps(h.n).length; return `${n} map${n === 1 ? '' : 's'}`; }
  if (h.t === 'npc') return npcWhere(h.at);
  return [esc(M.cats?.[h.m.cat] ?? ''), mapTwice.has(h.n) || /^\d{3,}/.test(q.value.trim()) ? h.m.id : ''].filter(Boolean).join(' · ');
}
function findHits() {
  const s = q.value.trim().toLowerCase();
  if (s) return everyHit(kind).map((h) => [matchRank(h, s), h]).filter(([r]) => r >= 0).sort((a, b) => a[0] - b[0] || hitOrder(a[1], b[1])).map(([, h]) => h);
  if (more && kind !== 'all') return everyHit(kind).sort(hitOrder);
  const all = new Map(everyHit(kind).map((h) => [h.t + h.key, h]));
  return recent.map(([t, k]) => all.get(t + k)).filter(Boolean).slice(0, 5);
}
function renderResults() {
  results.classList.toggle('open', findOpen);
  q.setAttribute('aria-expanded', findOpen);
  if (!findOpen) { q.removeAttribute('aria-activedescendant'); return; }
  const s = q.value.trim();
  hits = findHits();
  sel = Math.max(0, Math.min(hits.length - 1, sel));
  const list = more ? hits : hits.slice(0, FEW);
  const rows = list.map((h, i) => `<div role="option" id="find${i}" data-i="${i}" class="${i === sel ? 'sel' : ''}" aria-selected="${i === sel}">${kind === 'all' ? `<i class="${h.t}">${KINDS[h.t]}</i>` : ''}<b>${esc(h.n)}</b><span>${hitNote(h)}</span>${h.t === 'mob' ? `<button class="add${mobSel.has(h.n) ? ' on' : ''}" data-add tabindex="-1" aria-label="${mobSel.has(h.n) ? 'Remove' : 'Add'} ${esc(h.n)} and keep searching" title="${mobSel.has(h.n) ? 'Remove' : 'Add and keep searching'}">${mobSel.has(h.n) ? '✓' : '+'}</button>` : ''}</div>`).join('');
  const what = { all: 'maps, NPCs or mobs', map: 'maps', npc: 'NPCs', mob: 'mobs' }[kind];
  let note = '';
  if (kind !== 'map' && kind !== 'mob' && !npcAll) note = npcFail ? 'The NPC list could not be loaded' : 'Loading NPCs…';
  else if (s && !hits.length) note = `No ${what} match “${esc(s)}”`;
  else if (!s && !hits.length) note = 'Type part of a name';
  const left = hits.length - list.length, total = !s && !more && kind !== 'all' ? everyHit(kind).length : 0;
  const btn = left ? `Show ${left} more` : total ? `Browse all ${total} ${what}` : '';
  finds.innerHTML = (!s && !more && hits.length ? '<em class="rh">Recent</em>' : '') + rows + (note ? `<em>${note}</em>` : '') + (btn ? `<button class="more" data-more tabindex="-1">${btn}</button>` : '');
  for (const b of $('findtabs').children) b.setAttribute('aria-pressed', b.dataset.k === kind);
  if (hits.length) q.setAttribute('aria-activedescendant', 'find' + sel); else q.removeAttribute('aria-activedescendant');
}
function moveSel(to) {
  if (!hits.length) return;
  if (to >= FEW && !more && hits.length > FEW) { more = true; sel = to; renderResults(); } else {
    sel = Math.max(0, Math.min((more ? hits.length : Math.min(FEW, hits.length)) - 1, to));
    for (const d of finds.querySelectorAll('[data-i]')) { const on = +d.dataset.i === sel; d.classList.toggle('sel', on); d.setAttribute('aria-selected', on); }
    q.setAttribute('aria-activedescendant', 'find' + sel);
  }
}
function setFind(on) { findOpen = on; if (on) renderResults(); else { results.classList.remove('open'); q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); } }
function remember(h) {
  recent = [[h.t, h.key], ...recent.filter(([t, k]) => t !== h.t || k !== h.key)].slice(0, 24);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch { /* storage blocked */ }
}
function doneFind(h) { remember(h); q.value = ''; sel = 0; more = false; setFind(false); q.blur(); }
let place = null; // the map last found, or null while npcPin holds the NPC last found
function choose(h, keep) {
  if (!h) return;
  if (h.t === 'mob') {
    if (!mobSel.has(h.n)) remember(h);
    toggleMob(h.n);
    if (keep) renderResults(); else doneFind(h);
  } else if (h.t === 'map') { doneFind(h); npcPin = null; place = h.m; flyToMap(h.m); renderMobSearch(); }
  else pickSpot(h.n, h.at, q, (o) => { doneFind(h); place = null; goNpc(o); renderMobSearch(); });
}
q.addEventListener('input', () => { sel = 0; more = false; finds.scrollTop = 0; setFind(true); });
q.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!findOpen) { setFind(true); return; }
    moveSel(sel + (e.key === 'ArrowDown' ? 1 : -1));
    finds.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const h = findOpen ? hits[sel] : null;
    if (!h) {
      const was = q.value;
      if (!was.trim()) return;
      setFind(true);
      if (!npcAll) loadNpcs().then(() => { if (npcAll && q.value === was && document.activeElement === q) { renderResults(); choose(hits[0]); } }); // pressed before the NPCs arrived
      return;
    }
    if (e.shiftKey && h.t === 'map') {
      if (!routeStart || route) { endNpc = {}; route = null; routeWant = null; routeStart = h.m; renderRoutePanel(); }
      else { const a = routeStart; routeStart = null; endNpc.b = null; setRoute(a, h.m); }
      doneFind(h);
    } else choose(h, e.ctrlKey || e.metaKey);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    if (findOpen && q.value) setFind(false);
    else { q.value = ''; setFind(false); q.blur(); }
  }
});
results.addEventListener('mousedown', (e) => e.preventDefault()); // the box keeps the keyboard
results.addEventListener('click', (e) => {
  const k = e.target.closest('[data-k]')?.dataset.k, d = e.target.closest('[data-i]');
  if (k) { kind = k; sel = 0; more = false; renderResults(); finds.scrollTop = 0; }
  else if (e.target.closest('[data-more]')) { more = true; renderResults(); }
  else if (d) { const add = !!e.target.closest('[data-add]'); sel = +d.dataset.i; choose(hits[sel], add || e.ctrlKey || e.metaKey); }
});
finds.addEventListener('mousemove', (e) => { const d = e.target.closest('[data-i]'); if (d && +d.dataset.i !== sel) moveSel(+d.dataset.i); });
q.addEventListener('focus', () => { sel = 0; more = false; if (!q.value) kind = 'all'; setFind(true); loadNpcs(); });
q.addEventListener('click', () => { if (!findOpen) setFind(true); });
q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== q) setFind(false); }, 120));
if (innerWidth <= 700) q.placeholder = 'Search';
