// Maps with so many links that their lines and dots run behind the picture; portals and hovered lines still show.
const CROWDED = maps.filter((m) => m.id === '080002000');
function clipCrowded() { // returns true if a clip was set: ctx.restore() undoes it
  if (opts.edit) return false;
  const rects = CROWDED.filter((m) => shown(m)).map((m) => [...toScreen(m.x, m.y), m.w * cam.s, m.h * cam.s]).filter(([x, y, w, h]) => x < vw && y < vh && x + w > 0 && y + h > 0);
  if (!rects.length) return false;
  const p = new Path2D(); p.rect(-50, -50, vw + 100, vh + 100);
  for (const r of rects) p.rect(...r);
  ctx.save(); ctx.clip(p, 'evenodd');
  return true;
}
// One line at a time: hovering grows it, clicking keeps it lit and dims the rest.
let hoverLine = null, linePin = null, lineAt0 = 0;
const lineGlow = new Map(); // line -> 0..1
const lineShown = (L) => opts.links && !L.off && !L.a.hidden && !L.b.hidden && !route?.legs.has(L.key);
function linePoints(L) {
  const p = toScreen(L.ax, L.ay), q = toScreen(L.bx, L.by);
  if (!L.curve) return [p, q];
  const c = toScreen(L.ax + L.curve[0], L.ay + L.curve[1]), d = toScreen(L.bx + L.curve[2], L.by + L.curve[3]), out = [];
  for (let i = 0; i <= 32; i++) { const t = i / 32, u = 1 - t; out.push([0, 1].map((k) => u * u * u * p[k] + 3 * u * u * t * c[k] + 3 * u * t * t * d[k] + t * t * t * q[k])); }
  return out;
}
function lineAt(sx, sy) {
  if (!opts.links || (opts.edit && (handleAt(sx, sy) || resetAt(sx, sy)))) return null;
  const h = hitTest(sx, sy);
  if (h && (h.portal || h.mob || h.npc)) return null;
  if (h && !opts.edit && (CROWDED.includes(h.m) || h.m.w * cam.s < vw * 0.5)) return null; // a click there goes to the map
  let best = null, bd = touchUI ? (h ? 8 : 14) : h ? 4 : 6;
  for (const list of [links, npcLinks]) for (const L of list) {
    if (!lineShown(L)) continue;
    const pts = linePoints(L);
    if (Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 10) continue;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (sx < Math.min(x0, x1) - bd || sx > Math.max(x0, x1) + bd || sy < Math.min(y0, y1) - bd || sy > Math.max(y0, y1) + bd) continue;
      const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((sx - x0) * dx + (sy - y0) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(sx - x0 - dx * t, sy - y0 - dy * t);
      if (d < bd) { bd = d; best = L; }
    }
  }
  return best;
}
function stepLines() {
  if (hoverLine && !lineShown(hoverLine)) hoverLine = null;
  if (linePin && !lineShown(linePin)) linePin = null;
  for (const L of [hoverLine, linePin]) if (L && !lineGlow.has(L)) lineGlow.set(L, 0);
  const now = performance.now(), dt = Math.min(50, now - lineAt0); lineAt0 = now;
  let moving = false;
  for (const [L, g] of lineGlow) {
    const to = L === linePin ? 1 : L === hoverLine ? 0.8 : 0;
    if (g === to) continue;
    const n = still.matches ? to : to > g ? Math.min(to, g + dt / 140) : Math.max(to, g - dt / 200);
    if (n <= 0 || !lineShown(L)) lineGlow.delete(L); else lineGlow.set(L, n);
    if (n !== to) moving = true;
  }
  if (moving) invalidate();
}
function drawHotLines(s) {
  if (!lineGlow.size) return;
  ctx.save();
  for (const [L, g] of lineGlow) {
    const e = g * (2 - g), pts = linePoints(L), p = new Path2D();
    const lw = linkW(s) + 2.2 * e;
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    ctx.globalAlpha = e; ctx.lineCap = ctx.lineJoin = 'round';
    for (const m of [L.a, L.b]) {
      const [x, y] = toScreen(m.x, m.y), w = m.w * s, h = m.h * s;
      ctx.beginPath(); ctx.roundRect(x - 1, y - 1, w + 2, h + 2, Math.min(6, w * 0.03));
      ctx.lineWidth = 2; ctx.strokeStyle = PAL.gold; ctx.stroke();
    }
    ctx.globalAlpha = 0.22 * e; ctx.lineWidth = lw + 8; ctx.strokeStyle = '#ffcf8a'; ctx.stroke(p);
    ctx.globalAlpha = e; strokeCased(p, lw, '#ffdf9e', PAL.linkCase, null, opts.outW);
    const r = Math.max(2.5, Math.min(4.2, s * 140)) + 1.6 * e;
    if (opts.dots) for (const [x, y] of [pts[0], pts.at(-1)]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffdf9e'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = PAL.linkDotEdge; ctx.stroke();
    }
    if (L.npc !== undefined) { // one way
      const [x1, y1] = pts.at(-1), [x0, y0] = pts.at(-2), d = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / d, uy = (y1 - y0) / d, n = 10 + 3 * e, bx = x1 - ux * (r + 1), by = y1 - uy * (r + 1);
      ctx.beginPath(); ctx.moveTo(bx - ux * n - uy * n * 0.5, by - uy * n + ux * n * 0.5); ctx.lineTo(bx, by); ctx.lineTo(bx - ux * n + uy * n * 0.5, by - uy * n - ux * n * 0.5); ctx.closePath();
      ctx.fillStyle = '#ffdf9e'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = PAL.linkCase; ctx.stroke();
    }
  }
  ctx.restore();
}
// NPC teleports: drawn like the brown portal lines, with a dot at the NPC and an arrow tip where you
// land, and a "?" on ends nobody has checked yet. On a route, the legs you take stay bright.
function drawNpcLinks(s, inView, fade, lw, dotR) {
  const hotNpc = hover?.npc && hover.m.npcOut.filter((L) => L.npc === hover.npc.n);
  for (const L of npcLinks) {
    if (L.off || L.a.hidden || L.b.hidden) continue;
    // Some bend around land (links.json "curve": bend points, dx, dy from each end).
    const c = L.curve && [L.ax + L.curve[0], L.ay + L.curve[1], L.bx + L.curve[2], L.by + L.curve[3]];
    if (!inView(L.ax, L.ay, L.bx, L.by) && !(c && (inView(L.ax, L.ay, c[0], c[1]) || inView(c[0], c[1], c[2], c[3]) || inView(c[2], c[3], L.bx, L.by)))) continue;
    const [x0, y0] = toScreen(L.ax, L.ay), [x1, y1] = toScreen(L.bx, L.by);
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 6) continue;
    const hot = hotNpc?.includes(L);
    const onRoute = route?.legs.get(L.key);
    if (onRoute) continue; // drawn as a red arrow
    ctx.globalAlpha = hot || onRoute ? 1 : route ? 0.3 : c ? fade * 0.8 : fade;
    const col = hot ? '#ffcf8a' : PAL.link;
    let ux = (x1 - x0) / len, uy = (y1 - y0) / len, c0, c1;
    if (c) { c0 = toScreen(c[0], c[1]); c1 = toScreen(c[2], c[3]); const d = Math.hypot(x1 - c1[0], y1 - c1[1]) || 1; ux = (x1 - c1[0]) / d; uy = (y1 - c1[1]) / d; }
    const head = Math.min(Math.max(6, lw * 5), len * 0.4);
    const p = new Path2D(); p.moveTo(x0, y0);
    if (c) p.bezierCurveTo(...c0, ...c1, x1 - ux * head * 0.7, y1 - uy * head * 0.7); else p.lineTo(x1 - ux * head * 0.7, y1 - uy * head * 0.7);
    const cut = !hot && clipCrowded();
    strokeCased(p, hot ? lw + 1 : lw, col, PAL.linkCase, null, opts.outW);
    if (cut) ctx.restore();
    if (!opts.dots) { // an arrow shows the way instead
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * head - uy * head * 0.45, y1 - uy * head + ux * head * 0.45); ctx.lineTo(x1 - ux * head + uy * head * 0.45, y1 - uy * head - ux * head * 0.45); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); if (opts.outW) { ctx.lineWidth = 1; ctx.strokeStyle = PAL.linkCase; ctx.stroke(); }
    } else if (s >= 0.003) {
      if (!route) ctx.globalAlpha = 1;
      for (const [x, y] of [[x0, y0], [x1, y1]]) {
        ctx.beginPath(); ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fillStyle = hot ? '#ffcf8a' : PAL.linkDot; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = PAL.linkDotEdge; ctx.stroke();
      }
    }
    if (L.guess) guessMark(x1 + 8, y1 - 8);
  }
  ctx.globalAlpha = 1;
}
// A small amber "?" for a spot in links.json marked as a guess.
function guessMark(x, y) {
  if (!opts.edit) return;
  ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c14a'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#1a140e'; ctx.stroke();
  ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1a140e'; ctx.fillText('?', x, y + 0.5);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

function drawScaleBar() {
  if (!opts.scale) return;
  const target = 120 / cam.s;
  const pow = 10 ** Math.floor(Math.log10(target));
  const len = [1, 2, 5, 10].map((f) => f * pow).reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  const w = len * cam.s, mx = sheetUI() ? (vw - (opts.lefty ? -46 : 46)) / 2 : vw / 2, x = mx - w / 2, y = vh - 22 - sheetH;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y - 5); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = PAL.ink; ctx.stroke();
  ctx.font = '11px ui-sans-serif, system-ui, sans-serif'; ctx.fillStyle = PAL.ink; ctx.textAlign = 'center';
  ctx.fillText(`${len.toLocaleString()} game px · ${(cam.s * 100).toFixed(cam.s < 0.1 ? 2 : 0)}%`, mx, y - 8);
  ctx.textAlign = 'left';
}
