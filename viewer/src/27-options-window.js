const OPTS_KEY = 'classic-atlas-toggles', SHARE = 'Classic Atlas settings';
const CHOICES = { glow: ['town', 'night', 'none'], portals: ['sprite', 'dots'], bg: ['sky', 'solid'] };
const RANGES = { floorW: [0.5, 4, 0.25], lineW: [0.5, 4, 0.25], outW: [0, 4, 0.5] };
function cleanOpts(o) { // keeps what can be used from a saved or imported set
  const out = {};
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const v = o?.[k];
    if (typeof v !== typeof d) continue;
    if (CHOICES[k] ? CHOICES[k].includes(v) : RANGES[k] ? v >= RANGES[k][0] && v <= RANGES[k][1] : typeof d === 'string' ? /^#[0-9a-f]{6}$/i.test(v) : true) out[k] = v;
  }
  return out;
}
const changedOpts = () => Object.fromEntries(Object.entries(chosen).filter(([k, v]) => v !== DEFAULTS[k]));
function saveOpts() { try { localStorage.setItem(OPTS_KEY, JSON.stringify({ v: 3, ...changedOpts() })); } catch { /* storage blocked */ } }
function setOpt(k, v) { if (chosen[k] === v) return; chosen[k] = v; saveOpts(); applyOpts(); }
function flip(k) {
  if (chosen.skeleton && k in SKELETON) { toast(BLANK); return; }
  setOpt(k, CHOICES[k] ? CHOICES[k][(CHOICES[k].indexOf(chosen[k]) + 1) % CHOICES[k].length] : !chosen[k]);
}
function applyOpts() {
  const was = { ...opts };
  Object.assign(opts, chosen, chosen.skeleton ? SKELETON : null);
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  PAL.link = `rgba(${rgb(opts.lineCol)}, 0.92)`; PAL.linkCase = `rgba(${rgb(opts.outCol)}, 0.6)`;
  bgFill = rgb(opts.bgCol).map((x) => x / 255);
  const root = document.documentElement;
  root.classList.toggle('lefty', touchUI && opts.lefty);
  if (was.scrolls !== opts.scrolls) reroute();
  if (was.glow !== opts.glow) glow.key = NaN;
  if (was.hiddenMaps !== opts.hiddenMaps) {
    if (!opts.hiddenMaps) { for (const m of [...selection]) if (m.hidden) selection.delete(m); if (hover?.m.hidden) { hover = null; hideTip(); } }
    renderArea();
  }
  if (was.edit !== opts.edit) { root.classList.toggle('editing-t', opts.edit); setMoveMode(false); setAreaMode(false); document.body.classList.toggle('editing', opts.edit); selection.clear(); drag = null; box = null; hover = null; hideTip(); closeMenu(); }
  if ((was.mobs && !opts.mobs && hover?.mob) || (was.npcs && !opts.npcs && hover?.npc)) { hover = null; hideTip(); }
  if (!opts.blue) loadPlainPortal();
  mobKey = ''; // re-place the mob panel
  syncOpts();
  invalidate();
}

// The options window. Each row: kind, option, label, extras. `need` greys a row out until it applies.
const OPT_ROWS = [
  ['Maps and mobs', 'a', [
    ['sw', 'mobs', 'Mobs', { key: 'M' }],
    ['sw', 'edges', 'Mob outlines', { need: () => opts.mobs, sub: 1 }],
    ['sw', 'npcs', 'NPCs', { key: 'N' }],
    ['sw', 'npcEdge', 'NPC outlines', { need: () => opts.npcs, sub: 1 }],
    ['sw', 'grow', 'Grow when hovered', { need: () => opts.npcs, sub: 1, cls: 'mouse' }],
    ['sw', 'floors', 'Floor / Collision Boundaries', { key: 'F' }],
    ['line', 'floorW', 'Line', { need: () => opts.floors, sub: 1 }],
    ['sw', 'crop', 'Crop to the map', { need: () => opts.floors, sub: 1, title: 'Hides boundaries that run past the edge of the map.' }],
    ['seg', 'glow', 'Map glow', { of: [['town', 'Return town'], ['night', 'Natural'], ['none', 'Off']], key: 'T', title: 'Return town colors each map by the town its return scroll goes to.' }],
    ['legend'],
  ]],
  ['Lines, arrows and teleports', 'b', [
    ['sw', 'links', 'Lines between maps', { key: 'L', title: 'Portals and NPC teleports. Shortcuts inside a map have their own switch.' }],
    ['line', 'lineW', 'Line', { col: 'lineCol', need: () => opts.links, sub: 1 }],
    ['line', 'outW', 'Outline', { col: 'outCol', need: () => opts.links, sub: 1 }],
    ['sw', 'dots', 'Portal and line dots'],
    ['sw', 'warps', 'Shortcuts', { key: 'W', title: 'Teleports that stay within one map.' }],
    ['seg', 'portals', 'Portals', { of: [['sprite', 'In-game'], ['dots', 'Blue dots']], title: 'In-game uses the portal picture wherever the game shows one.' }],
    ['sw', 'blue', 'Blue tint', { need: () => opts.portals === 'sprite', sub: 1, title: 'Tints the portal picture so it stands out.' }],
  ]],
  ['Display', 'c', [
    ['seg', 'bg', 'Background', { of: [['sky', 'Sky'], ['solid', 'Solid']], col: 'bgCol' }],
    ['sw', 'bgBlur', 'Blur the sky up close', { need: () => opts.bg === 'sky', sub: 1 }],
    ['sw', 'blurBg', 'Blur map scenery up close', { title: 'Softens the scenery behind platforms, so mobs and portals stand out.' }],
    ['sw', 'banners', 'City and island banners'],
    ['sw', 'names', 'Map names'],
    ['sw', 'scale', 'Pixel distance scale'],
  ]],
  ['Touch', 'd', [
    ['sw', 'lefty', 'Buttons on the left'],
    ['sw', 'dblTap', 'Double-tap to zoom'],
    ['sw', 'listMin', 'Start mob lists closed'],
    ...(navigator.vibrate ? [['sw', 'buzz', 'Vibrate on tap and hold']] : []),
  ]],
  ['Advanced and experimental', 'e', [
    ['sw', 'hud', 'Performance stats', { key: 'H' }],
    ['sw', 'skeleton', 'Skeleton mode', { title: 'Hides pictures, mobs, NPCs and backgrounds, and shows floor and collision boundaries, teleports and map names. Your other options come back when you turn it off.' }],
    ['sw', 'hiddenMaps', 'Show unused game file maps'],
    ['sw', 'edit', 'Edit mode (local)', { title: 'Move maps, adjust lines and change return towns. Changes are saved in this browser.' }],
    ['edits'],
  ]],
];
const UNDO = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5v5h5M4.600 10a8 8 0 1 1-.6 5"/></svg>';
function buildOpts() {
  const row = ([kind, k, label, x = {}]) => {
    const cls = `or${x.sub ? ' sub' : ''}${x.cls ? ' ' + x.cls : ''}`, tip = x.title ? ` title="${x.title}"` : '', key = x.key ? `<kbd>${x.key}</kbd>` : '';
    const color = (c) => `<input type="color" data-c="${c}" aria-label="${label} color">`, undo = (...ks) => `<button class="undo" data-undo="${ks}" title="Back to the default" aria-label="${label}: back to the default">${UNDO}</button>`;
    if (kind === 'sw') return `<div class="${cls}" data-row="${k}"${tip}><button class="sw" role="switch" data-sw="${k}">${label}${key}</button></div>`;
    if (kind === 'seg') return `<div class="${cls} seg" data-row="${k}"${tip}><span>${label}${key}</span><div role="group" aria-label="${label}">${x.of.map(([v, t]) => `<button data-seg="${k}" data-v="${v}">${t}</button>`).join('')}</div>${x.col ? color(x.col) + undo(x.col) : ''}</div>`;
    if (kind === 'line') return `<div class="${cls} ln" data-row="${k}"><span>${label}</span><input type="range" data-r="${k}" min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${RANGES[k][2]}" aria-label="${k === 'floorW' ? 'Boundary' : label} thickness"><output></output>${x.col ? color(x.col) : ''}${undo(k, ...(x.col ? [x.col] : []))}</div>`;
    if (kind === 'legend') return `<div class="leg">${TOWNS.map((t) => `<span><i style="background:${t.color}"></i>${esc(t.name)}</span>`).join('')}</div>`;
    return `<div id="edits"><button class="act" id="bHide" title="Hide or show the selected maps (X)">Hide or show selected maps</button><button class="act" id="bExport" title="Save every change to classic-atlas-edits.json">Export edits</button></div>`;
  };
  $('optgrid').innerHTML = OPT_ROWS.filter(([, id]) => id !== 'd' || touchUI).map(([t, id, rows]) => `<section class="s-${id}"><h3>${t}</h3><div class="rows">${rows.map(row).join('')}</div></section>`).join('');
}
function syncOpts() {
  const grid = $('optgrid');
  for (const [, , rows] of OPT_ROWS) for (const [kind, k, , x = {}] of rows) {
    const el = k && grid.querySelector(`[data-row="${k}"]`); if (!el) continue;
    const held = chosen.skeleton && k in SKELETON, off = held || !!(x.need && !x.need());
    el.classList.toggle('off', off);
    for (const b of el.querySelectorAll('button, input')) b.disabled = off;
    for (const b of el.querySelectorAll('[data-sw]')) b.setAttribute('aria-checked', opts[k] === true);
    for (const b of el.querySelectorAll('[data-seg]')) b.setAttribute('aria-pressed', opts[k] === b.dataset.v);
    for (const r of el.querySelectorAll('[data-r]')) { r.value = chosen[k]; r.nextElementSibling.value = k !== 'outW' ? `${chosen[k]}×` : `${chosen[k]} px`; }
    for (const c of el.querySelectorAll('[data-c]')) { c.value = chosen[c.dataset.c]; if (k === 'bg') c.disabled = opts.bg !== 'solid'; }
    for (const u of el.querySelectorAll('[data-undo]')) { u.style.visibility = u.dataset.undo.split(',').some((q) => chosen[q] !== DEFAULTS[q]) ? '' : 'hidden'; u.disabled = k === 'bg' ? false : off; }
  }
  grid.querySelector('.leg').classList.toggle('off', opts.glow !== 'town');
  $('optnote').textContent = chosen.skeleton ? 'Skeleton mode decides the greyed-out options.' : '';
  $('oReset').disabled = !Object.keys(changedOpts()).length;
}
function askReset(on) { $('optfoot').classList.toggle('ask', on); if (on) $('oKeep').focus({ preventScroll: true }); else if ($('optfoot').contains(document.activeElement)) $('oReset').focus({ preventScroll: true }); }
const viewOpen = () => $('opt').classList.contains('open');
function setView(on) {
  if (on === viewOpen()) return;
  $('opt').classList.toggle('open', on); $('bView').setAttribute('aria-expanded', on);
  askReset(false); hideTip(); endPeek();
  if (on) { setHelp(false); $('optx').focus({ preventScroll: true }); } else $('bView').focus({ preventScroll: true });
}
function exportOpts() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ type: SHARE, version: 3, options: chosen }, null, 2)], { type: 'application/json' }));
  a.download = 'classic-atlas-settings.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importOpts(file) {
  let o = null;
  try { const d = JSON.parse(await file.text()); if (d?.type === SHARE) o = cleanOpts(d.options); } catch { /* not JSON */ }
  if (!o) { toast("That isn't an exported settings file"); return; }
  Object.assign(chosen, DEFAULTS, o); saveOpts(); applyOpts(); toast('Settings imported');
}
buildOpts();
$('optgrid').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sw) setOpt(b.dataset.sw, !chosen[b.dataset.sw]);
  else if (b.dataset.seg) setOpt(b.dataset.seg, b.dataset.v);
  else if (b.dataset.undo) { for (const k of b.dataset.undo.split(',')) chosen[k] = DEFAULTS[k]; saveOpts(); applyOpts(); }
});
$('optgrid').addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d.r) setOpt(d.r, +e.target.value); else if (d.c) setOpt(d.c, e.target.value);
});
$('oSave').onclick = exportOpts;
$('oLoad').onclick = () => $('oFile').click();
$('oFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importOpts(f); };
$('oReset').onclick = () => askReset(true);
$('oKeep').onclick = () => askReset(false);
$('oYes').onclick = () => { Object.assign(chosen, DEFAULTS); saveOpts(); applyOpts(); askReset(false); toast('Every option is back to its default'); };
$('bView').onclick = () => setView(!viewOpen());
$('optx').onclick = () => setView(false);
$('opt').addEventListener('click', (e) => { if (e.target === $('opt')) setView(false); });
$('opt').addEventListener('keydown', (e) => { // keep Tab inside the window
  if (e.key !== 'Tab') return;
  const f = [...$('optbox').querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent && x.style.visibility !== 'hidden'), at = f.indexOf(document.activeElement);
  if (e.shiftKey ? at <= 0 : at === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); }
});
// Pointing at a button shows its window see-through; clicking opens it properly.
let peeked = null, peekTimer = 0, peekOff = null; // peekOff: the button just used, until the pointer moves off it
addEventListener('pointermove', (e) => { if (!peekOff) return; const r = peekOff.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) peekOff = null; }, true);
function endPeek() { clearTimeout(peekTimer); if (peeked) { peeked.classList.remove('peek'); peeked.inert = false; peeked = null; } }
for (const [id, el] of [['bRoute', routePanel], ['bView', $('opt')], ['bHelp', $('help')]]) {
  const b = $(id);
  b.addEventListener('pointerenter', (e) => {
    endPeek();
    if (e.pointerType !== 'mouse' || e.buttons || peekOff === b || b.getAttribute('aria-expanded') === 'true') return;
    peekTimer = setTimeout(() => { peeked = el; el.inert = true; el.classList.add('peek'); if (id === 'bRoute') renderRoutePanel(); }, 80);
  });
  b.addEventListener('pointerleave', endPeek);
  b.addEventListener('click', () => { endPeek(); peekOff = b; }, true); // a click that closes a window leaves it closed
}
addEventListener('blur', endPeek);
$('bExport').onclick = exportMoves;
$('bHide').onclick = () => toggleHidden(selection.size ? [...selection] : []);
try {
  const saved = JSON.parse(localStorage.getItem(OPTS_KEY) ?? '{}');
  if (saved.v !== 3) { delete saved.floors; delete saved.towns; if (saved.v !== 2) delete saved.mobs; } // saved before these meant what they do now
  Object.assign(chosen, cleanOpts(saved));
} catch { /* nothing saved */ }
applyOpts();
updateMovedCount();
addEventListener('keydown', (e) => {
  if (e.target === q || e.target.closest?.('#ctx')) return;
  if (e.key === 'Escape' && $('optfoot').classList.contains('ask')) { askReset(false); return; }
  if (e.key === 'Escape' && ($('help').classList.contains('open') || viewOpen())) { setHelp(false); setView(false); return; }
  if (viewOpen() && e.target.matches?.('#opt input')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); if (opts.edit) undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === '/') { q.focus(); e.preventDefault(); }
  else if (k === 'x' && opts.edit) toggleHidden(selection.size ? [...selection] : [hover?.m]);
  else if (k === 'escape') { if (linePin) { linePin = null; invalidate(); } else if (selection.size || area.size) { selection.clear(); clearArea(); } else clearRoute(); }
  else if (k === 'f') flip('floors');
  else if (k === 'm') flip('mobs');
  else if (k === 'l') flip('links');
  else if (k === 'w') flip('warps');
  else if (k === 'n') flip('npcs');
  else if (k === 't') flip('glow');
  else if (k === 'h') flip('hud');
  else if (k === '?') setHelp(!$('help').classList.contains('open'));
  else if (k === '0') { home = homeView(); flyTo(home.x, home.y, home.s); }
  else if (k === '=' || k === '+') zoomAt(vw / 2, vh / 2, 1.5);
  else if (k === '-') zoomAt(vw / 2, vh / 2, 1 / 1.5);
});
