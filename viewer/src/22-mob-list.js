// Mob summary: once a clicked map fills most of the view and Mobs is on, a panel lists how many
// spawns of each mob it has. Hover a row to pick those mobs out on the map.
const mobPanel = $('mobsum');
const DRAGBAR = (id) => `<div class="dragbar" data-drag="${id}" title="Drag to move, double-click to put back"></div>`;
let mobHi = null, mobKey = '';
const span = (t) => (t < 0 ? 'Never' : !t ? '~7.6 s' : t < 60 ? t + ' s' : t < 3600 ? t / 60 + ' min' : t / 3600 + ' h');
const respawn = (ms, n) => [...new Set(ms.flatMap((m) => (m.mobKinds.some((k) => k[0] === n) ? m.mobTimes[n] ?? [0] : [])))].sort((a, b) => a - b).map((t) => (t ? `<i>${span(t)}</i>` : span(t))).join(', ');
const minBtn = () => `<button class="min" data-min aria-label="Hide or show the mob list" title="Hide or show the mob list" aria-expanded="${!document.body.classList.contains('mobmin')}"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l4-4 4 4"/></svg></button>`;
function setMobMin(on) { // shared by the single-map and highlighted-maps panels
  if (document.body.classList.contains('mobmin') === on) return;
  document.body.classList.toggle('mobmin', on);
  for (const b of document.querySelectorAll('[data-min]')) b.setAttribute('aria-expanded', !on);
  if (on && mobHi) { mobHi = null; invalidate(); }
}
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-min]')) setMobMin(!document.body.classList.contains('mobmin')); });
function mobTable(m, rows, total, btn = '') {
  return `<div class="mh">${btn}${esc(m.name)}</div>` + (rows.length
    ? overview(total, rows.length, [m]) + `<table><tr><th>Mob</th><th>Respawn</th><th>Spawns</th></tr>${rows.map(([n, c]) => `<tr data-n="${esc(n)}"${!m.hidden && mobMaps(n).length ? ' class="go" title="Show or hide the maps with this mob"' : ''}><td>${esc(n)}</td><td class="rs">${respawn([m], n)}</td><td>${c}</td></tr>`).join('')}</table>`
    : '<div class="mt">No mob spawns</div>');
}
function areaCards(ms) {
  const L = ms.map((m) => [m, m.mobKinds.map((k) => [k[0], k[1]]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), m.mobKinds.reduce((a, k) => a + k[1], 0)]);
  L.sort((a, b) => b[2] - a[2] || a[0].name.localeCompare(b[0].name));
  const grip = '<span class="grip" title="Drag onto another map to compare">⠿</span>';
  const out = [], done = new Set();
  for (const [m, rows, total] of L) {
    if (done.has(m)) continue;
    const g = groupOf(m)?.filter((x) => ms.includes(x));
    if (g?.length > 1) { for (const x of g) done.add(x); out.push(`<div class="card" data-m="${m.i}">${versus(g, grip)}</div>`); }
    else out.push(`<div class="card" data-m="${m.i}">${grip}${mobTable(m, rows, total)}</div>`);
  }
  return `<div class="hint">${touchUI ? 'Drag a map by its ⠿ onto another to compare them' : 'Drag a map onto another to compare them'}</div><div class="cards">${out.join('')}</div>`;
}
const groupOf = (m) => areaGroups.find((g) => g.includes(m));
const MAX_COMPARE = 4;
function compareCards(a, b) {
  const ga = groupOf(a) ?? [a], gb = groupOf(b) ?? [b];
  if (ga === gb) return;
  if (ga.length + gb.length > MAX_COMPARE) { toast(`Compare up to ${MAX_COMPARE} maps at a time`); return; }
  areaGroups = [...areaGroups.filter((g) => g !== ga && g !== gb), [...gb, ...ga]];
  keepScroll();
}
function keepScroll() { const el = $('areasum'), y = el.scrollTop; renderArea(); el.scrollTop = y; }
function versus(g, grip) {
  const of = g.map((m) => new Map(m.mobKinds.map((k) => [k[0], k[1]]))), sum = of.map((o) => [...o.values()].reduce((a, c) => a + c, 0));
  const all = new Map(); for (const o of of) for (const [n, c] of o) all.set(n, Math.max(all.get(n) ?? 0, c));
  const flags = (v, low) => { // arrow: highest or lowest of the row; color: good or bad
    const have = v.filter((x) => x != null), top = Math.max(...have), bot = Math.min(...have);
    return v.map((x) => {
      if (x == null || top === bot || (x !== top && x !== bot)) return '<i class="fl"></i>';
      const up = x === top, good = up !== !!low;
      return `<i class="fl ${good ? 'good' : 'bad'}" role="img" aria-label="${up ? 'highest' : 'lowest'}, ${good ? 'better' : 'worse'}">${up ? '▲' : '▼'}</i>`;
    });
  };
  const sums = [['spawns', sum, flags(sum)], ['kinds', of.map((o) => o.size), null, true], ['mob rate', g.map((m, i) => (sum[i] ? m.mobRate : null))]].map(([w, v, f, low]) => [w, v, f ?? flags(v, low)]);
  const strip = (i) => `<div class="s2">${sums.map(([w, v, f]) => `<span><b>${v[i] == null ? '-' : w === 'mob rate' ? v[i] + 'x' : v[i].toLocaleString()}</b>${f[i]}<small>${w}</small></span>`).join('')}</div>`;
  const wait = (m, n) => { const t = m.mobTimes[n] ?? [0]; return t.length > 1 ? null : t[0] < 0 ? Infinity : t[0] || 7.56; };
  const rows = [...all].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => {
    const v = of.map((o) => o.get(n) ?? null), f = flags(v), t = flags(g.map((m, i) => (v[i] == null ? null : wait(m, n))), true);
    return `<tr data-n="${esc(n)}"${mobMaps(n).length ? ' class="go" title="Show or hide the maps with this mob"' : ''}><td>${esc(n)}</td>${v.map((x, i) => `<td class="rs2">${x == null ? '' : respawn([g[i]], n) + t[i]}</td><td class="n">${x ?? '-'}${f[i]}</td>`).join('')}</tr>`;
  }).join('');
  const cols = `<colgroup><col>${'<col>'.repeat(g.length * 2)}</colgroup>`;
  return `<table class="vs" style="--c:${g.length}">${cols}<thead><tr class="nm"><th>${grip}</th>${g.map((m) => `<th colspan="2">${esc(m.name)}<button data-out="${m.i}" aria-label="Stop comparing ${esc(m.name)}" title="Stop comparing this map">×</button></th>`).join('')}</tr></thead></table><div class="vsb" style="--c:${g.length}">${g.map((_, i) => `<i style="--i:${i}"></i>`).join('')}<table class="vs" style="--c:${g.length}">${cols}<tbody>` +
`<tr><td></td>${g.map((_, i) => `<td colspan="2">${strip(i)}</td>`).join('')}</tr>` + '</tbody></table>' + (rows ? `<table class="vs" style="--c:${g.length}">${cols}<thead><tr class="hd"><th>Mob</th>${'<th>Respawn</th><th>Spawns</th>'.repeat(g.length)}</tr></thead><tbody>${rows}</tbody></table>` : '<div class="mt">No mob spawns</div>') + '</div>';
}
{
  let d = null;
  const el = $('areasum');
  const cardAt = (x, y) => document.elementFromPoint(x, y)?.closest('#areasum .card');
  const end = () => { if (!d) return; d.ghost?.remove(); clearInterval(d.timer); el.querySelectorAll('.from, .over').forEach((c) => c.classList.remove('from', 'over')); d = null; };
  const mark = () => { const c = cardAt(d.x, d.y); if (d.over !== c) { d.over?.classList.remove('over'); d.over = c && c !== d.card ? c : null; d.over?.classList.add('over'); } };
  el.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.card');
    if (!card || e.button || e.target.closest('button') || (e.pointerType === 'touch' && !e.target.closest('.grip'))) return;
    end();
    d = { id: e.pointerId, card, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.ghost) {
      if (Math.hypot(d.x - d.x0, d.y - d.y0) < 6) return;
      if (!d.card.isConnected) { end(); return; }
      d.ghost = document.createElement('div'); d.ghost.id = 'ghost';
      const m = maps[+d.card.dataset.m]; d.ghost.textContent = (groupOf(m) ?? [m]).map((x) => x.name).join(' + ');
      document.body.append(d.ghost); d.card.classList.add('from');
      d.timer = setInterval(() => { // scroll when held near the top or bottom
        const r = el.getBoundingClientRect(), up = r.top + 70 - d.y, down = d.y - (r.bottom - 50);
        if (up > 0 || down > 0) { el.scrollTop += up > 0 ? -Math.min(16, up / 3) : Math.min(16, down / 3); mark(); }
      }, 16);
    }
    d.ghost.style.left = d.x + 'px'; d.ghost.style.top = d.y + 'px';
    mark(); e.preventDefault();
  });
  addEventListener('pointerup', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const { ghost, card, over } = d;
    end();
    if (!ghost) return;
    const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, true), 0);
    if (over?.isConnected && card.isConnected) compareCards(maps[+card.dataset.m], maps[+over.dataset.m]);
  });
  addEventListener('pointercancel', end); addEventListener('blur', end);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && d?.ghost) { e.stopImmediatePropagation(); end(); } }, true);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-out]'); if (!b) return;
    const m = maps[+b.dataset.out];
    areaGroups = areaGroups.map((g) => g.filter((x) => x !== m)).filter((g) => g.length > 1);
    keepScroll();
  });
}
function overview(spawns, kinds, ms) {
  const r = ms.map((m) => m.mobRate).filter((x) => x != null), a = Math.min(...r), b = Math.max(...r);
  const part = (n, w) => `<span><b>${n}</b> ${w}</span>`;
  return `<div class="sum">${part(spawns.toLocaleString(), spawns === 1 ? 'spawn' : 'spawns')}${part(kinds, kinds === 1 ? 'kind' : 'kinds')}${r.length ? part(a === b ? a + 'x' : `${a}x-${b}x`, 'mob rate') : ''}</div>`;
}
function updateMobSummary() {
  let m = focusMap, html = '';
  if (m) {
    const [x0, y0] = toScreen(m.x, m.y), w = m.w * cam.s, h = m.h * cam.s;
    const inView = x0 < vw && y0 < vh && x0 + w > 0 && y0 + h > 0;
    const mid = x0 <= vw / 2 && x0 + w >= vw / 2 && y0 <= midY() && y0 + h >= midY();
    if (!inView || (w < vw * 0.3 && h < vh * 0.3) || (!mid && !flight)) { if (!flight) focusMap = null; m = null; }
  }
  if (!m && !flight) { // zoomed in by hand: the map in the middle of the view
    const cy = cam.y + (midY() - vh / 2) / cam.s, c = query(cam.x, cy, cam.x + 1e-3, cy + 1e-3).filter(shown)[0];
    if (c && (c.w * cam.s >= vw * 0.5 || c.h * cam.s >= vh * 0.5)) m = focusMap = c;
  }
  const ov = m && opts.mobs && $('areasum').style.display !== 'block' ? overlayFor(m) : null; // one mob panel at a time
  const key = ov ? m.id : '';
  if (key === mobKey) return;
  mobKey = key;
  if (!ov) { mobPanel.style.display = 'none'; if (mobHi) { mobHi = null; } return; }
  const counts = new Map();
  for (const mob of ov.mobs) counts.set(mob.n, (counts.get(mob.n) || 0) + 1);
  const rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  html = DRAGBAR('mobsum') + mobTable(m, rows, ov.mobs.length, minBtn());
  mobPanel.innerHTML = html;
  markMobRows();
  mobPanel.style.display = 'block';
}

const MOBSEL_KEY = 'classic-atlas-mob-search';
const mobIndex = new Map(); // name -> maps that have it
for (const m of maps) for (const k of m.mobKinds) (mobIndex.get(k[0]) ?? mobIndex.set(k[0], []).get(k[0])).push(m);
const mobNames = [...mobIndex.keys()].sort((a, b) => a.localeCompare(b));
