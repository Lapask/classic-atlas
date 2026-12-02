// ------------------------------------------------------------------ 2D overlay (styled after the quest plan boards)
//
// Links:    portal-to-portal lines, a dark casing under a warm line, with a dot where each one lands
// Portals:  the game's portal picture, or a glowing diamond where there is none. Blue = normal, gold = leads to another region, grey = map not saved.
//           On a route (or while hovering), green = where you arrive, red = where you leave.
// Warps:    in-map shortcuts as dashed gold lines with chevrons (red = trap, green = safe path).
// Route:    shift-click two maps. Red arrows run from the entry portal to the exit portal in each map,
//           with numbered steps; the destination gets a gold glow.
// Mobs:     glowing amber dots.

const PAL = {
  linkCase: 'rgba(20,12,5,0.6)', link: 'rgba(176,122,69,0.92)', linkDot: '#4aa3ff', linkDotEdge: '#06182e',
  gold: '#f0c14a', goldDeep: '#5c4310', route: '#ffe066', routeCase: 'rgba(26,20,5,0.8)',
  red: '#ff2d2d', redCase: '#140404', frame: '#4a4034', frameRing: '#8a7350',
  mob: '#ffb020', mobEdge: '#1a0e00', ink: '#f4ecdf', muted: '#b5a690', panel: 'rgba(26,20,14,0.88)',
};
const PORTAL = {
  normal: ['#1e6feb', '#7cc4ff', 'rgba(88,166,255,0.28)'],
  entry: ['#1f9d55', '#8dface', 'rgba(61,220,132,0.3)'],
  exit: ['#ff2d2d', '#ffb1a8', 'rgba(255,45,45,0.32)'],
  both: ['#f0c14a', '#ffe29a', 'rgba(240,193,74,0.32)'],
  missing: ['#5a5148', '#a89c8c', 'rgba(0,0,0,0)'],
};
const region = (id) => id.slice(0, 6);
const featured = maps.filter((m) => m.padR > 0);
const towns = new Set((M.towns ?? []).map((id) => byId.get(id)).filter(Boolean));
const SERIF = 'Palatino, "Iowan Old Style", "Palatino Linotype", Georgia, serif';

let hover = null; // { m, portal?, mob? }
let route = null; // { maps: [...], index: Map(map -> i), legs: Set(linkKey) }
let routeStart = null;

const linkKey = (a, b) => (a.id < b.id ? a.id + b.id : b.id + a.id);
const partnerOf = (m, p) => { const t = byId.get(p.to); return t ? t.portals.find((q) => q.to === m.id) ?? null : null; };

function portalKind(m, p) {
  if (!byId.has(p.to)) return 'missing';
  if (route?.index.has(m)) {
    const i = route.index.get(m);
    if (route.maps[i + 1]?.id === p.to) return 'exit';
    if (route.maps[i - 1]?.id === p.to) return 'entry';
  }
  if (hover?.portal) {
    if (hover.portal === p) return 'exit';
    if (hover.m.id === p.to && byId.get(hover.portal.to) === m && partnerOf(hover.m, hover.portal) === p) return 'entry';
  }
  return 'normal';
}

const portalPic = new Image(), PP = M.portalPic;
portalPic.onload = () => invalidate();
if (PP) portalPic.src = `${DATA}portal.webp`;
let plainPic = null;
function loadPlainPortal() { if (plainPic || !PP) return; plainPic = new Image(); plainPic.onload = () => invalidate(); plainPic.src = `${DATA}portal-plain.webp`; }
const picScale = (m) => Math.max(0.14, cam.s * m.sc);
function drawPortalPic(m, x, y, kind, hot) {
  const z = picScale(m) * (hot ? 1.1 : 1);
  if (kind === 'entry' || kind === 'exit') {
    ctx.beginPath(); ctx.ellipse(x, y - 2 * z, 46 * z, 13 * z, 0, 0, Math.PI * 2);
    ctx.fillStyle = PORTAL[kind][2]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = PORTAL[kind][0]; ctx.stroke();
  }
  ctx.drawImage(!opts.blue && plainPic?.naturalWidth ? plainPic : portalPic, x - PP.ox * z, y - PP.oy * z, PP.w * z, PP.h * z);
}
// A portal with no picture of its own: a small glowing diamond in the colour of its kind.
function drawPortal(x, y, kind, u, hot) {
  const [inner, outer, glow] = PORTAL[kind];
  const k = u * (hot ? 1.25 : 1);
  const gem = (r, c) => { ctx.beginPath(); ctx.moveTo(x, y - r * k); ctx.lineTo(x + r * k * 0.8, y); ctx.lineTo(x, y + r * k); ctx.lineTo(x - r * k * 0.8, y); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); };
  gem(16, glow);
  gem(11.5, 'rgba(0,0,0,0.8)');
  gem(10, inner);
  gem(5.5, outer);
  ctx.beginPath(); ctx.moveTo(x - 2.5 * k, y - 3.5 * k); ctx.lineTo(x, y - 7 * k); ctx.lineTo(x + 1.2 * k, y - 5.3 * k); ctx.closePath(); // a glint on the upper face
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
}

function strokeCased(path, w, color, casing, dash, out = 1) {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.setLineDash(dash ?? []);
  if (out > 0) { ctx.lineWidth = w + 2 * out; ctx.strokeStyle = casing; ctx.stroke(path); }
  ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke(path);
  ctx.setLineDash([]);
}

function arrow(x0, y0, x1, y1, u, style, trim0 = 0, trim1 = 0) {
  let len = Math.hypot(x1 - x0, y1 - y0);
  if (len < trim0 + trim1 + 8) trim0 = trim1 = 0; // too short to leave room at the ends
  if (len < 1) return;
  const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  // Stop short of the portal rings so the arrowhead stays visible, like the quest plan's arrows.
  x0 += ux * trim0; y0 += uy * trim0; x1 -= ux * trim1; y1 -= uy * trim1;
  len -= trim0 + trim1;
  const head = Math.min(16 * u, len * 0.5);
  const p = new Path2D();
  p.moveTo(x0, y0); p.lineTo(x1 - ux * head * 0.8, y1 - uy * head * 0.8);
  if (style === 'dashed') {
    strokeCased(p, 2.5 * u, PAL.route, PAL.routeCase, [4 * u, 4 * u]);
    const c = new Path2D();
    c.moveTo(x1 - ux * head * 0.6 - uy * head * 0.35, y1 - uy * head * 0.6 + ux * head * 0.35);
    c.lineTo(x1, y1);
    c.lineTo(x1 - ux * head * 0.6 + uy * head * 0.35, y1 - uy * head * 0.6 - ux * head * 0.35);
    strokeCased(c, 1.8 * u, PAL.route, PAL.routeCase);
    return;
  }
  strokeCased(p, 3 * u, PAL.red, PAL.redCase);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
  ctx.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
  ctx.closePath();
  ctx.fillStyle = PAL.red; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = PAL.redCase; ctx.stroke();
}

function pill(text, cx, cy, { fg = PAL.gold, bg = 'rgba(42,34,20,0.92)', border = PAL.gold, size = 11, serif = false, align = 'center' } = {}) {
  ctx.font = `${serif ? 600 : 500} ${size}px ${serif ? SERIF : 'ui-sans-serif, system-ui, sans-serif'}`;
  const w = ctx.measureText(text).width + size * 1.4, h = size + 7;
  const x = align === 'center' ? cx - w / 2 : cx, y = cy - h / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = border; ctx.stroke();
  ctx.fillStyle = fg; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + size * 0.7, cy + 0.5);
  ctx.textBaseline = 'alphabetic';
  return w;
}

const BANNER_FONT = '600 12px "Avenir Next", Avenir, Futura, "Century Gothic", "Trebuchet MS", sans-serif';
const banners = new Map();
const PLACE_COLORS = { '000': '#7fcf8f', '010007': '#ffe08a' }; // the islands have no return scroll
const trims = new Map();
function trimOf(color) { // [ribbon, its shine, its edge]
  if (!trims.has(color)) {
    const c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), mix = (to, t) => '#' + c.map((x) => Math.round(x + (to - x) * t).toString(16).padStart(2, '0')).join('');
    trims.set(color, [mix(0, 0.06), mix(255, 0.5), mix(0, 0.72)]);
  }
  return trims.get(color);
}
function bannerFor(text, [trim, shine, dark], k) {
  const key = text + trim + k;
  if (banners.has(key)) return banners.get(key);
  ctx.font = BANNER_FONT;
  const W = Math.round(ctx.measureText(text).width) + 36, H = 37, pad = 5;
  const cv = document.createElement('canvas'); cv.width = (W + pad * 2) * k; cv.height = (H + pad * 2) * k;
  const g = cv.getContext('2d'); g.scale(k, k); g.translate(pad, pad); g.lineJoin = g.lineCap = 'round';
  const R = W - 2, ink = '#2b1c10';
  const top = (p) => { p.bezierCurveTo(W * 0.3, 8.5, W * 0.5, 2.5, W * 0.76, 4); p.bezierCurveTo(W * 0.76 + (R - W * 0.76) * 0.6, 4.7, R, 7.5, R, 12.5); };
  const bottom = (p) => { p.bezierCurveTo(W * 0.3, 28.5, W * 0.5, 23, W * 0.76, 24.4); p.bezierCurveTo(W * 0.76 + (R - W * 0.76) * 0.5, 25, R - 3, 26.4, R - 1, 29.5); };
  const T = new Path2D(); T.moveTo(8, 8.5); top(T);
  const B = new Path2D(); B.moveTo(8, 27.5); bottom(B);
  const body = new Path2D(); body.moveTo(8, 27.5); body.lineTo(8, 8.5); top(body); body.lineTo(R - 0.4, 28.4);
  { const x = W * 0.76; body.bezierCurveTo(R - 3, 26.4, x + (R - x) * 0.5, 25, x, 24.4); body.bezierCurveTo(W * 0.5, 23, W * 0.3, 28.5, 8, 27.5); }
  // the curl: the back of the ribbon, folded under the lower right corner
  const curl = new Path2D(); curl.moveTo(R - 11, 25.2); curl.bezierCurveTo(R - 5, 26, R - 1.5, 26.5, R - 0.4, 28.6); curl.bezierCurveTo(R + 0.6, 32, R - 2, 35, R - 5.5, 34.4); curl.bezierCurveTo(R - 4, 32.4, R - 4.4, 29, R - 11, 25.2);
  const roll = new Path2D(); roll.moveTo(3.6, 5); roll.bezierCurveTo(3.8, 1.6, 10.4, 1.6, 10.6, 5); roll.lineTo(10, 27.5); roll.bezierCurveTo(9.6, 31.4, 2, 31.6, 1.8, 28); roll.closePath();
  const paper = g.createLinearGradient(0, 0, W, 0);
  for (const [o, c] of [[0, '#b8925c'], [0.09, '#cfae78'], [0.2, '#efdcb0'], [0.6, '#fbeecb'], [0.86, '#ecd5a3'], [1, '#c39c63']]) paper.addColorStop(o, c);
  const ribbon = g.createLinearGradient(0, 0, W, 0);
  for (const [o, c] of [[0, trim], [0.22, shine], [0.34, trim], [0.62, trim], [0.74, shine], [0.88, trim], [1, dark]]) ribbon.addColorStop(o, c);
  // shadow, then the outline of everything
  g.save(); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 4 * k; g.shadowOffsetX = k; g.shadowOffsetY = 2 * k;
  const all = new Path2D(); all.addPath(body); all.addPath(curl); all.addPath(roll); g.fillStyle = ink; g.fill(all); g.restore();
  g.lineWidth = 2; g.strokeStyle = dark; for (const p of [curl, body, roll]) g.stroke(p);
  g.fillStyle = ribbon; g.fill(curl); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill(curl);
  g.fillStyle = paper; g.fill(body);
  g.save(); g.clip(body);
  g.strokeStyle = 'rgba(120,80,30,0.35)'; g.lineWidth = 6; g.stroke(T); g.stroke(B); // paper darkens toward the trim
  g.strokeStyle = ribbon; g.lineWidth = 4.4; g.stroke(T); g.stroke(B);
  g.restore();
  // the roll, with its trimmed ends and the spiral at the foot
  const tube = g.createLinearGradient(2, 0, 10.6, 0);
  for (const [o, c] of [[0, '#d8bb85'], [0.35, '#fff6dc'], [0.7, '#e2c592'], [1, '#8f6a3a']]) tube.addColorStop(o, c);
  g.fillStyle = tube; g.fill(roll);
  g.save(); g.clip(roll); g.fillStyle = trim; g.fillRect(0, 0, 12, 5.2); g.fillRect(0, 26, 12, 8);
  g.fillStyle = shine; g.fillRect(4.8, 2, 2, 3.2); g.fillRect(4, 26, 1.8, 2.5); g.restore();
  g.strokeStyle = dark; g.lineWidth = 0.9; g.beginPath(); g.ellipse(5.9, 29, 2, 1.3, 0, 0.3, Math.PI * 1.6); g.stroke();
  g.lineWidth = 1; g.beginPath(); g.moveTo(10.6, 6); g.lineTo(10, 27); g.strokeStyle = 'rgba(43,28,16,0.75)'; g.stroke();
  // the name, following the ribbon's slight rise
  g.font = BANNER_FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
  g.translate((W + 9) / 2, 16.2); g.rotate(Math.atan2(-2.4, W * 0.75)); g.fillText(text, 0, 0.3);
  const b = { cv, w: W + pad * 2, h: H + pad * 2, pad };
  banners.set(key, b);
  return b;
}
// Width of a map's name pill (the widths scale with the text, so each is measured once).
function nameWidth(m, size) {
  if (!m.nameW) { ctx.font = `600 100px ${SERIF}`; m.nameW = ctx.measureText(m.name).width / 100; }
  return m.nameW * size + size * 1.4;
}
// Centred on cx, standing just above y.
const bannerRects = []; // where this frame's banners are on screen
const bannerOff0 = new Map(Object.entries(M.banners ?? {})), bannerOff = new Map(bannerOff0); // moved banners: world offset from where they would sit
const bannerMoved = (k) => { const a = bannerOff.get(k), b = bannerOff0.get(k); return a?.[0] !== b?.[0] || a?.[1] !== b?.[1]; };
const bannerName = (k) => `the ${byId.get(k)?.name ?? SMALL.find((x) => x[0] === k)?.[1] ?? k} banner`;
const bannerAt = (sx, sy) => (opts.edit && opts.banners ? bannerRects.findLast((r) => sx >= r[0] && sx <= r[2] && sy >= r[1] && sy <= r[3]) : undefined);
const setBanner = (k, v) => { if (v) bannerOff.set(k, v); else bannerOff.delete(k); invalidate(); };
function moveBanner(k, from, to) { setBanner(k, to); pushUndo(`moving ${bannerName(k)}`, () => setBanner(k, from)); }
function putBanner(key, b, z, ax, ay, gap, [dx, dy], s) { // centered over the point ax, ay on screen
  const cx = ax + dx * s, bottom = ay + dy * s - gap, w = b.w * z, h = b.h * z, p = b.pad * z;
  if (cx + w / 2 < 0 || cx - w / 2 > vw || bottom + p < 0 || bottom - h > vh) return;
  ctx.drawImage(b.cv, cx - w / 2, bottom + p - h, w, h);
  const r = [cx - w / 2 + p, bottom - h + p * 2, cx + w / 2 - p, bottom];
  if (opts.edit) {
    const on = drag?.mode === 'banner' ? drag.key === key : !drag && lastPointer.x >= r[0] && lastPointer.x <= r[2] && lastPointer.y >= r[1] && lastPointer.y <= r[3];
    ctx.save(); ctx.setLineDash([4, 3]); ctx.lineWidth = on ? 2 : 1; ctx.strokeStyle = on ? '#f0c14a' : 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.roundRect(r[0] - 3, r[1] - 3, r[2] - r[0] + 6, r[3] - r[1] + 6, 5); ctx.stroke(); ctx.restore();
  }
  bannerRects.push(Object.assign(r, { key, off: [dx, dy] }));
}
function cityBanners(s) {
  for (const m of towns) {
    if (!shown(m)) continue;
    const [sx, sy] = toScreen(m.x, m.y), sw = m.w * s, sh = m.h * s, fs = Math.max(11, Math.min(14, sw / 24)), n = route?.index.has(m);
    if (opts.names && sw >= LABEL_MIN_PX && nameWidth(m, fs) + 12 + (n ? fs * 1.5 : 0) <= sw && sh >= fs * 1.5 + 12) continue; // its own name fits
    ctx.globalAlpha = m.hidden ? 0.5 : 1;
    putBanner(m.id, bannerFor(m.name, trimOf(townById.get(m.id)?.color ?? '#6fb9ec'), Math.max(2, Math.ceil(dpr))), 1, sx + sw / 2, sy, -1, bannerOff.get(m.id) ?? [0, 0], s);
  }
  ctx.globalAlpha = 1;
}

// Smaller banners: [map to sit on, or the start of the numbers of the maps to sit above, text, color]
const SMALL = [['010006000', 'Forgotten Hollow', townById.get('010006000')?.color], ['010007000', 'Florina Beach', PLACE_COLORS['010007']], ['000', 'Maple Island', PLACE_COLORS['000']]].filter(([k, , c]) => c && maps.some((m) => m.id.startsWith(k)));
function smallBanners(s) {
  const Z = 0.76;
  for (const [key, text, color] of SMALL) {
    const own = byId.get(key), ms = own ? [own] : maps.filter((m) => m.id.startsWith(key) && !m.hidden);
    if (!ms.length || own?.hidden) continue;
    const [x0, y0] = toScreen(Math.min(...ms.map((m) => m.x)), Math.min(...ms.map((m) => m.y))), [x1, y1] = toScreen(Math.max(...ms.map((m) => m.x + m.w)), Math.max(...ms.map((m) => m.y + m.h)));
    const fs = Math.max(11, Math.min(14, (x1 - x0) / 24));
    if (own ? opts.names && x1 - x0 >= Math.max(LABEL_MIN_PX, nameWidth(own, fs) + 12) && y1 - y0 >= fs * 1.5 + 12 : x1 - x0 > vw * 1.1 || y1 - y0 > vh * 1.1) continue; // close enough for its maps' own names
    const b = bannerFor(text, trimOf(color), Math.max(2, Math.ceil(dpr))), w = b.w * Z, h = b.h * Z, p = b.pad * Z, cx = (x0 + x1) / 2;
    const off = bannerOff.get(key), put = (o) => putBanner(key, b, Z, cx, y0, 2, o, s);
    if (off) {
      const l = cx + off[0] * s - w / 2 + p, r = l + w - p * 2, t = y0 + off[1] * s - 2 - h + p * 2, e = t + h - p * 2;
      if (opts.edit || !bannerRects.some((q) => q[1] < e && q[3] > t && Math.min(q[2], r) - Math.max(q[0], l) > (r - l) * 0.15)) put(off); // a brush at the edge is fine, covering a name isn't
      continue;
    }
    for (const bottom of [y0 - 2, y1 + 2 + h - p * 2]) { // above, or below when another banner is in the way
      const r = [cx - w / 2 + p, bottom - h + p * 2, cx + w / 2 - p, bottom];
      if (bannerRects.some((q) => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]) && !(opts.edit && bottom > y0)) continue; // editing shows them all
      put([0, (bottom + 2 - y0) / s]);
      break;
    }
  }
}

function badge(n, cx, cy, r) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = PAL.red; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(20,4,4,0.9)'; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(r * 1.15)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(n), cx, cy + 0.5);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

// A glowing frame (a stroked box with a blurred shadow). Canvas shadows are slow, so each size and colour is
// drawn once into a small picture whose corners and edges are then stamped round the map.
const glows = new Map();
function glowRect(x, y, w, h, color, lw, blur) { // blur in device px, like shadowBlur
  blur = Math.max(1, Math.round(blur)); const L = Math.max(1, Math.round(lw * dpr * 4) / 4), key = color + '|' + blur + '|' + L;
  const out = Math.ceil(L + blur * 1.25) + 1, inn = Math.ceil(blur * 1.25) + 1;
  let g = glows.get(key);
  if (!g) {
    const n = (out + inn) * 2 + 2; g = document.createElement('canvas'); g.width = g.height = n;
    const c = g.getContext('2d'); c.shadowColor = color; c.shadowBlur = blur; c.lineWidth = L; c.strokeStyle = color;
    c.strokeRect(out - L / 2, out - L / 2, n - 2 * out + L, n - 2 * out + L);
    if (glows.size > 200) glows.clear();
    glows.set(key, g);
  }
  const n = g.width, o = out / dpr, ix = Math.min(inn / dpr, w / 2), iy = Math.min(inn / dpr, h / 2), sx = ix * dpr, sy = iy * dpr;
  const X = [x - o, x + ix, x + w - ix], DW = [o + ix, w - 2 * ix, o + ix], SX = [0, out + inn, n - out - sx], SW = [out + sx, 2, out + sx];
  const Y = [y - o, y + iy, y + h - iy], DH = [o + iy, h - 2 * iy, o + iy], SY = [0, out + inn, n - out - sy], SH = [out + sy, 2, out + sy];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if ((i !== 1 || j !== 1) && DW[i] > 0 && DH[j] > 0) ctx.drawImage(g, SX[i], SY[j], SW[i], SH[j], X[i], Y[j], DW[i], DH[j]);
}
