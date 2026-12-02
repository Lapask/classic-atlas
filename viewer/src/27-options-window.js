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

// What each setting does, shown when it is pointed at: [heading, text]. A line break starts a new paragraph.
const TIPS = {
  mobs: ['Mobs', 'Draws each mob at its spawn points once you zoom in, and lists a map\'s mobs in a window when it fills the view.\nClick a mob to find every map that has it.'],
  edges: ['Mob outlines', 'Draws an outline around each mob so it stands out from the scenery. Mobs you point at or search for stay marked either way.'],
  npcs: ['NPCs', 'Draws NPCs where they stand once you zoom in. Their names show up closer, or when you point at one.'],
  npcEdge: ['NPC outlines', 'Draws an outline around each NPC, so they are easy to tell from mobs and scenery.'],
  grow: ['Grow when hovered', 'Makes the NPC under your pointer a little larger, so you can see which one you are about to pick.'],
  floors: ['Floor / collision boundaries', 'Draws lines along what you can stand on, plus ropes and ladders, from the game\'s own collision data.'],
  floorW: ['Boundary thickness', 'How thick the boundary lines are. 1× is normal.'],
  crop: ['Crop to the map', 'Cuts off boundaries that run past the edge of the map\'s picture. Turn it off to see everything in the data, including parts out of view in the game.'],
  glow: ['Map glow', '<b>Return town</b> colors each map by the town its return scroll goes to. Pointing at a map names that town.\n<b>Natural</b> is the same warm light on every map.\n<b>Off</b> removes the glow.'],
  legend: ['Return town colors', 'The glow color of each town. A map without a colored glow has no return scroll town.'],
  links: ['Lines between maps', 'Joins maps that lead to each other, by portal or by an NPC who takes you there. Point at a line to see where it goes, or click it to keep it lit.\nShortcuts within one map have their own switch.'],
  lineW: ['Line thickness and color', 'How thick the lines between maps are, and their color. The color is for portal lines.'],
  outW: ['Line outline', 'The dark edge that keeps lines readable over the maps: how wide it is, and its color. 0 px removes it.'],
  dots: ['Portal and line dots', 'Draws a dot where each line starts and ends, and a diamond at portals with no portal picture. Pointing at a portal\'s diamond or picture shows where it goes.'],
  warps: ['Shortcuts', 'Dashed arrows for teleports that stay within one map. Red ones are traps and green ones are the safe way, where that is known.'],
  portals: ['Portals', '<b>In-game</b> draws the portal picture wherever the game shows one, and a dot for hidden or unusual portals.\n<b>Blue dots</b> marks every portal with a dot.'],
  blue: ['Blue tint', 'Tints the portal picture a stronger blue so it stands out. Turn it off for the game\'s own colors.'],
  bg: ['Background', '<b>Sky</b> shows the night sky and the islands behind the maps.\n<b>Solid</b> is one plain color you can pick, which is easier on the eyes and on slower computers.'],
  bgBlur: ['Blur the sky up close', 'Softens the sky and islands as you zoom in, so they don\'t compete with the maps.'],
  blurBg: ['Blur map scenery up close', 'Softens the scenery inside each map but keeps platforms and objects sharp, so mobs, NPCs and portals stand out. Can be slower on some computers.'],
  banners: ['City and island banners', 'The scroll banners that name cities and islands while you are zoomed out. A banner goes away once the map\'s own name fits.'],
  names: ['Map names', 'Shows a map\'s name in its corner once the map is large enough on screen to fit it.'],
  scale: ['Pixel distance scale', 'A ruler along the bottom showing distance in game pixels, with the zoom level. At 100%, one pixel on screen is one pixel in the game.'],
  scrolls: ['Scroll teleports', 'Lets a route use one return scroll, to a certain city or to the nearest one, when that means passing through fewer maps.\nYou still need to own the scroll.'],
  hud: ['Performance stats', 'A small window with the frame rate, how much is being drawn and loaded, and memory used. Handy if the map feels slow.'],
  skeleton: ['Skeleton mode', 'Hides pictures, mobs, NPCs and backgrounds, and shows floor and collision boundaries, teleports and map names. The fastest way to view the world.\nYour other options come back when you turn it off.'],
  hiddenMaps: ['Show unused game file maps', 'Shows maps that are in the game files but not used in the game, as far as we know: tests, events and leftovers. They are faded, in a block at the bottom right.'],
  edit: ['Edit mode (local)', 'Lets you drag maps, line ends and banners, hide maps and change return towns. Ctrl+Z (Cmd+Z on a Mac) undoes.\nChanges are saved in this browser only, so nobody else sees them. Export them to keep or share them.'],
  hide: ['Hide or show selected maps', 'Hides the maps you selected with Ctrl+click, or shows them again. X does the same, for the map under your pointer if none are selected.'],
  export: ['Export edits', 'Saves every change you made as classic-atlas-edits.json, to keep, share, or build into your own copy.'],
  lefty: ['Buttons on the left', 'Moves the round buttons to the left side, for using the atlas with your left hand.'],
  dblTap: ['Double-tap to zoom', 'Zooms in where you tap twice.'],
  listMin: ['Start mob lists closed', 'Shows only the title of a mob list until you open it, leaving more room for the map.'],
  buzz: ['Vibrate on tap and hold', 'A short buzz when a tap and hold is noticed.'],
  reset: ['Reset all options', 'Puts every option here back to its default, after asking. Map edits are kept.'],
  save: ['Export settings', 'Saves all your options as classic-atlas-settings.json, to use in another browser or share. Map edits are not included.'],
  load: ['Import settings', 'Loads options from an exported settings file. This replaces all your current options.'],
};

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
    ['sw', 'crop', 'Crop to the map', { need: () => opts.floors, sub: 1 }],
    ['seg', 'glow', 'Map glow', { of: [['town', 'Return town'], ['night', 'Natural'], ['none', 'Off']], key: 'T' }],
    ['legend'],
  ]],
  ['Lines, arrows and teleports', 'b', [
    ['sw', 'links', 'Lines between maps', { key: 'L' }],
    ['line', 'lineW', 'Line', { col: 'lineCol', need: () => opts.links, sub: 1 }],
    ['line', 'outW', 'Outline', { col: 'outCol', need: () => opts.links, sub: 1 }],
    ['sw', 'dots', 'Portal and line dots'],
    ['sw', 'warps', 'Shortcuts', { key: 'W' }],
    ['seg', 'portals', 'Portals', { of: [['sprite', 'In-game'], ['dots', 'Blue dots']] }],
    ['sw', 'blue', 'Blue tint', { need: () => opts.portals === 'sprite', sub: 1 }],
  ]],
  ['Display', 'c', [
    ['seg', 'bg', 'Background', { of: [['sky', 'Sky'], ['solid', 'Solid']], col: 'bgCol' }],
    ['sw', 'bgBlur', 'Blur the sky up close', { need: () => opts.bg === 'sky', sub: 1 }],
    ['sw', 'blurBg', 'Blur map scenery up close'],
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
    ['sw', 'skeleton', 'Skeleton mode'],
    ['sw', 'hiddenMaps', 'Show unused game file maps'],
    ['sw', 'edit', 'Edit mode (local)'],
    ['edits'],
  ]],
];
const UNDO = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5v5h5M4.600 10a8 8 0 1 1-.6 5"/></svg>';
function buildOpts() {
  const row = ([kind, k, label, x = {}]) => {
    const cls = `or${x.sub ? ' sub' : ''}${x.cls ? ' ' + x.cls : ''}`, tip = TIPS[k] ? ` data-tip="${k}"` : '', key = x.key ? `<kbd>${x.key}</kbd>` : '';
    const color = (c) => `<input type="color" data-c="${c}" aria-label="${label} color">`, undo = (...ks) => `<button class="undo" data-undo="${ks}" title="Back to the default" aria-label="${label}: back to the default">${UNDO}</button>`;
    if (kind === 'sw') return `<div class="${cls}" data-row="${k}"${tip}><button class="sw" role="switch" data-sw="${k}">${label}${key}</button></div>`;
    if (kind === 'seg') return `<div class="${cls} seg" data-row="${k}"${tip}><span>${label}${key}</span><div role="group" aria-label="${label}">${x.of.map(([v, t]) => `<button data-seg="${k}" data-v="${v}">${t}</button>`).join('')}</div>${x.col ? color(x.col) + undo(x.col) : ''}</div>`;
    if (kind === 'line') return `<div class="${cls} ln" data-row="${k}"${tip}><span>${label}</span><input type="range" data-r="${k}" min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${RANGES[k][2]}" aria-label="${k === 'floorW' ? 'Boundary' : label} thickness"><output></output>${x.col ? color(x.col) : ''}${undo(k, ...(x.col ? [x.col] : []))}</div>`;
    if (kind === 'legend') return `<div class="leg" data-tip="legend">${TOWNS.map((t) => `<span><i style="background:${t.color}"></i>${esc(t.name)}</span>`).join('')}</div>`;
    return `<div id="edits"><button class="act" id="bHide" data-tip="hide">Hide or show selected maps</button><button class="act" id="bExport" data-tip="export">Export edits</button></div>`;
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
