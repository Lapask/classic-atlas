function drawOverlay(visible) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  const s = cam.s;
  const [vx0, vy0] = toWorld(0, 0), [vx1, vy1] = toWorld(vw, vh);
  const inView = (ax, ay, bx, by) => !(Math.max(ax, bx) < vx0 || Math.min(ax, bx) > vx1 || Math.max(ay, by) < vy0 || Math.min(ay, by) > vy1);
  const big = visible.filter((m) => m.onScreen && m.w * s >= 160);
  stepLines();

  // 0a. Featured maps (the towns and Sleepywood) sit in a clear circle: a soft dark disc with a thin
  // gold ring, so they stand apart from the maps around them. The picture itself is cut out.
  // Everything is clipped to the space between maps, so the circles sit behind every picture, and
  // the lines drawn later sit on top of them.
  let between = null;
  if (!discP) for (const m of featured) { // only where the GPU couldn't (see drawDiscs)
    const cx = m.x + m.w / 2, cy = m.y + m.h / 2, R = m.padR;
    if (!inView(cx - R, cy - R, cx + R, cy + R)) continue;
    const [sx, sy] = toScreen(cx, cy), r = R * s;
    if (r < 3) continue;
    if (!between) {
      between = new Path2D(); between.rect(0, 0, vw, vh);
      for (const v of visible) if (v.onScreen) { const [vx, vy] = toScreen(v.x, v.y); between.rect(vx, vy, v.w * s, v.h * s); }
    }
    ctx.save();
    ctx.clip(between, 'evenodd');
    const disc = new Path2D(); disc.arc(sx, sy, r, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(sx, sy, r * 0.35, sx, sy, r);
    g.addColorStop(0, 'rgba(240,193,74,0.10)'); g.addColorStop(0.8, 'rgba(240,193,74,0.05)'); g.addColorStop(1, 'rgba(240,193,74,0.0)');
    ctx.fillStyle = 'rgba(14,11,8,0.55)'; ctx.fill(disc);
    ctx.fillStyle = g; ctx.fill(disc);
    const ring = new Path2D(); ring.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.globalAlpha = route && !route.index.has(m) ? 0.35 : 1;
    strokeCased(ring, Math.max(1, Math.min(2, r / 120)), 'rgba(240,193,74,0.7)', 'rgba(20,12,5,0.6)');
    ctx.restore();
  }

  if (opts.glow === 'town') {
    ctx.save();
    for (const m of visible) {
      if (!m.onScreen || m.hidden) continue;
      const t = townById.get(returnTown(m));
      if (!t) continue;
      const [sx, sy] = toScreen(m.x, m.y), sw = m.w * s, sh = m.h * s;
      const g = Math.max(3, Math.min(14, Math.min(sw, sh) * 0.12));
      glowRect(sx, sy, sw, sh, t.color, Math.max(1.5, g * 0.35), g * 1.6);
    }
    ctx.restore();
  }

  if (mobRank.size) {
    ctx.save();
    for (const m of visible) {
      if (!m.onScreen) continue;
      const [sx, sy] = toScreen(m.x, m.y), sw = m.w * s, sh = m.h * s;
      if (!mobRank.has(m)) continue;
      const g = Math.max(3, Math.min(12, Math.min(sw, sh) * 0.1));
      glowRect(sx, sy, sw, sh, PAL.mob, Math.max(2, g * 0.4), g * 1.8);
    }
    ctx.restore();
  }

  // 0e. The unused maps stand in one block with a thin brown outline.
  if (opts.hiddenMaps && M.hiddenGrid) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of M.hiddenGrid.ids) { const m = byId.get(id); if (!m?.hidden) continue; x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
    // once new maps make it clearly taller than wide, it is a plain rectangle
    const bw = x1 - x0, bh = y1 - y0, pad = 2 * M.hiddenGrid.pad, side = Math.max(bw, bh);
    const ow = (bh > bw * 1.25 ? bw : side) + pad, oh = (bw > bh * 1.25 ? bh : side) + pad, bx = (x0 + x1 - ow) / 2, by = (y0 + y1 - oh) / 2;
    if (side > 0 && inView(bx, by, bx + ow, by + oh)) {
      const [sx, sy] = toScreen(bx, by);
      ctx.beginPath(); ctx.roundRect(sx, sy, ow * s, oh * s, Math.min(10, ow * s * 0.02));
      ctx.lineWidth = 1.25; ctx.strokeStyle = 'rgba(176,122,70,0.55)'; ctx.stroke();
    }
  }

  // 1. Frames and the markers that sit on the picture.
  const labels = [];
  for (const m of visible) {
    if (!m.onScreen) continue;
    const [sx, sy] = toScreen(m.x, m.y);
    const sw = m.w * s, sh = m.h * s;
    const onRoute = route?.index.has(m);
    const isDest = onRoute && route.index.get(m) === route.maps.length - 1;
    if (route && !onRoute) { ctx.fillStyle = 'rgba(14,12,10,0.55)'; ctx.fillRect(sx, sy, sw, sh); }
    if (sw > 5) {
      const rr = Math.min(6, sw * 0.03);
      ctx.beginPath(); ctx.roundRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1, rr);
      if (onRoute || m === routeStart || m === routeWant) {
        ctx.lineWidth = 3; ctx.strokeStyle = PAL.red; ctx.stroke();
      } else {
        ctx.lineWidth = hover?.m === m ? 2 : 1;
        ctx.strokeStyle = hover?.m === m ? PAL.gold : m.onRing ? PAL.frameRing : PAL.frame;
        ctx.stroke();
      }
    }
    if (sw >= Math.min(WARP_MIN_PX, detailMin())) overlayFor(m);
    if (sw >= DETAIL_MIN_PX) drawDetail(m, sx, sy, s, sw);
    if (sw > PORTAL_FADE[0]) drawPortals(m, sx, sy, s, sw);
    if (m.hidden) { ctx.fillStyle = 'rgba(14,12,10,0.5)'; ctx.fillRect(sx, sy, sw, sh); }
    labels.push([m, sx, sy, sw, sh, onRoute]);
  }

  for (const m of visible) {
    if (!m.onScreen || m.w * s < WARP_MIN_PX || !opts.warps) continue;
    const ov = ovCache.get(m.id);
    if (ov && ov !== 'loading' && ov.warps?.length) drawWarps(m, ov.warps, s);
  }
  if (route) drawRoute(s);

  // 3. Links between maps, on top of everything else: thin warm line over a dark casing,
  //    with a dot where each end lands (only the arriving end on a route).
  if (opts.links) {
    const hoverKey = hover?.portal && byId.has(hover.portal.to) ? linkKey(hover.m, byId.get(hover.portal.to)) : null;
    const lw = linkW(s);
    const dimmed = new Path2D(), normal = new Path2D(), hot = new Path2D();
    const dots = [], hotDots = [], guessAt = [];
    for (const L of links) {
      if (L.off || L.a.hidden || L.b.hidden || !inView(L.ax, L.ay, L.bx, L.by)) continue;
      let [x0, y0] = toScreen(L.ax, L.ay), [x1, y1] = toScreen(L.bx, L.by);
      const leg = route?.legs.get(L.key);
      if (leg) continue; // drawn as a red arrow
      if (leg && leg !== L.a) { [x0, y0, x1, y1] = [x1, y1, x0, y0]; } // draw from the exit toward the arrival
      const p = L.key === hoverKey ? hot : route && !leg ? dimmed : normal;
      p.moveTo(x0, y0); p.lineTo(x1, y1);
      if (L.guess) guessAt.push((x0 + x1) / 2, (y0 + y1) / 2);
      if (Math.hypot(x1 - x0, y1 - y0) < 10) continue;
      const d = L.key === hoverKey ? hotDots : dots;
      if (leg) d.push(x1, y1); else d.push(x0, y0, x1, y1);
    }
    // Zoomed in on a few maps, the lines fan out across the pictures: fade the ones you aren't
    // following (hover a portal or plan a route to bring its line up).
    const r = Math.max(1.5, Math.min(4.2, s * 140));
    const fade = (big.length && !route ? Math.max(0.3, Math.min(1, 1.15 - big.reduce((a, m) => Math.max(a, m.w * s), 0) / 900)) : 1) * (linePin ? 1 - 0.65 * (lineGlow.get(linePin) ?? 0) : 1);
    let cut = clipCrowded();
    ctx.globalAlpha = 0.3;
    strokeCased(dimmed, lw, PAL.link, PAL.linkCase, null, opts.outW);
    ctx.globalAlpha = fade;
    strokeCased(normal, lw, PAL.link, PAL.linkCase, null, opts.outW);
    if (cut) ctx.restore();
    ctx.globalAlpha = 1;
    strokeCased(hot, lw + 1, '#ffcf8a', PAL.linkCase, null, opts.outW);
    for (const [arr, fill, a] of [[dots, PAL.linkDot, fade], [hotDots, '#ffcf8a', 1]]) {
      if (!arr.length || s < 0.003 || !opts.dots) continue;
      cut = arr === dots && clipCrowded();
      ctx.globalAlpha = a;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 2) { ctx.moveTo(arr[i] + r, arr[i + 1]); ctx.arc(arr[i], arr[i + 1], r, 0, Math.PI * 2); }
      ctx.fillStyle = fill; ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = PAL.linkDotEdge; ctx.stroke();
      if (cut) ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < guessAt.length; i += 2) guessMark(guessAt[i], guessAt[i + 1]);
    drawNpcLinks(s, inView, fade, lw, r);
  }
  if (route) drawRouteLegs(s);

  if (mobRank.size) {
    ctx.fillStyle = 'rgba(8,6,4,0.72)';
    for (const m of visible) if (m.onScreen && !mobRank.has(m) && m !== npcPin?.m && m !== place) { const [sx, sy] = toScreen(m.x, m.y); ctx.fillRect(sx - 2, sy - 2, m.w * s + 4, m.h * s + 4); }
  }

  drawHotLines(s);
  // 4. Labels and step numbers.
  bannerRects.length = 0;
  for (const [m, sx, sy, sw, sh, onRoute] of labels) {
    const n = onRoute ? route.index.get(m) + 1 : 0;
    ctx.globalAlpha = m.hidden ? 0.5 : 1;
    const fs = Math.max(11, Math.min(14, sw / 24)), named = opts.names && sw >= LABEL_MIN_PX && nameWidth(m, fs) + 12 + (n ? fs * 1.5 : 0) <= sw && sh >= fs * 1.5 + 12;
    if (named) {
      const ly = Math.max(sy + 6 + fs / 2 + 3, Math.min(sy + sh - fs - 6, 58)); // sticks near the top while the map is in view
      if (ly + fs > sy + sh) continue;
      let lx = sx + 6;
      if (n) { badge(n, lx + fs * 0.6, ly, fs * 0.62); lx += fs * 1.5; }
      ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, sw, sh); ctx.clip();
      pill(m.name, lx, ly, { fg: PAL.ink, bg: PAL.panel, border: onRoute ? PAL.gold : PAL.frame, size: fs, serif: true, align: 'left' });
      ctx.restore();
    } else if (n) {
      badge(n, sx + sw / 2, sy + sh / 2, 8);
    }
  }
  ctx.globalAlpha = 1;
  if (opts.banners) { cityBanners(s); smallBanners(s); }
  ctx.globalAlpha = 1;

  if (mobRank.size) {
    const rects = [];
    for (const m of visible) if (m.onScreen) { const [x, y] = toScreen(m.x, m.y); rects.push([x, y, x + m.w * s, y + m.h * s, mobRank.has(m) ? 3 : 1]); }
    const ranked = visible.filter((m) => m.onScreen && mobRank.has(m)).sort((a, b) => mobRank.get(a).rank - mobRank.get(b).rank);
    const put = [];
    const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    for (const m of ranked) {
      const { rank } = mobRank.get(m);
      const [sx, sy] = toScreen(m.x, m.y), sw = m.w * s, sh = m.h * s, rad = sw >= 60 ? 11 : 8, off = Math.max(0, sw / 2 - rad);
      let best = null;
      const tryAt = (cx, cy, extra) => {
        const box = [cx - rad - 1, cy - rad - 1, cx + rad + 1, cy + rad + 1];
        if (box[0] < 0 || box[1] < 0 || box[2] > vw || box[3] > vh) return;
        let cost = extra, hit = 0;
        for (const q of rects) cost += over(box, q) * q[4];
        for (const q of bannerRects) cost += over(box, q) * 3;
        for (const q of put) hit += over(box, q);
        cost += hit * 20;
        if (!best || cost < best.cost) best = { cost, cx, cy, box, hit };
      };
      const mid = sx + sw / 2, up = sy - rad - 3, down = sy + sh + rad + 3, step = rad * 2 + 3;
      for (const dx of off > 4 ? [0, -off, off] : [0]) { tryAt(mid + dx, up, dx ? 12 : 0); tryAt(mid + dx, down, dx ? 18 : 6); }
      // Crowded: stand further out, with a thin line back to the map.
      if (!best || best.hit) for (let k = 0; k <= 5; k++) for (let j = -4; j <= 4; j++) if (k || j) { const far = (k * k + j * j) * 14; tryAt(mid + j * step, up - k * step, far); tryAt(mid + j * step, down + k * step, far + 6); }
      if (!best) continue;
      const { cx, cy } = best; put.push(best.box);
      const ex = Math.max(sx, Math.min(cx, sx + sw)), ey = cy < sy ? sy : sy + sh;
      if (Math.hypot(cx - ex, cy - ey) > rad + 8) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(cx, cy); ctx.lineWidth = 3; ctx.strokeStyle = PAL.mobEdge; ctx.stroke(); ctx.lineWidth = 1.2; ctx.strokeStyle = PAL.mob; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = PAL.mob; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = PAL.mobEdge; ctx.stroke();
      ctx.fillStyle = PAL.mobEdge; ctx.font = `800 ${rank > 99 ? rad * 0.85 : rad * 1.1}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(rank), cx, cy + 0.5);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }

  drawEditing(visible);
  gatherHandles(); drawHandles();
  drawScaleBar();
}

// In-map warps, drawn like the quest plan's shortcuts: a dashed line with a dark casing, a chevron at
// each free end pointing into the line, and a short tick where one warp hands off to the next.
const WARP_COLORS = ['#ffe066', '#ff6b6b', '#3ddc84']; // warp, trap (sends you back), safe path
function drawWarps(m, warps, s) {
  const k = Math.max(0.45, Math.min(1.8, (m.w * s) / 500));
  const pts = warps.map((w) => [toScreen(m.x + w[0], m.y + w[1]), toScreen(m.x + w[2], m.y + w[3])]);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 6 * s + 0.5;
  const shared = (pt, self) => pts.some((q, j) => j !== self && (near(q[0], pt) || near(q[1], pt)));
  warps.forEach((w, i) => {
    const [[x0, y0], [x1, y1]] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 6) return;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len, nx = -uy, ny = ux;
    const color = WARP_COLORS[w[4]] ?? WARP_COLORS[0];
    const line = new Path2D(); line.moveTo(x0, y0); line.lineTo(x1, y1);
    ctx.globalAlpha = fadeIn(m.w * s, WARP_FADE);
    ctx.lineCap = 'round';
    // Dashes stay put on the line; as zooming spreads them apart, new ones fade in halfway between.
    const lenW = Math.hypot(w[2] - w[0], w[3] - w[1]), step = len / Math.max(1, Math.round((lenW * 62.5) / m.w));
    const oct = Math.log2(step / (8 * k)), j = Math.floor(oct + 1e-6), P = step / 2 ** j, d = 4 * k, base = ctx.globalAlpha;
    const mid = Math.max(0, Math.min(1, (oct - j - 0.35) / 0.65));
    ctx.setLineDash([d, P - d]);
    for (const [width, style] of [[4 * k, 'rgba(26,20,5,0.75)'], [2.5 * k, color]]) {
      ctx.lineWidth = width; ctx.strokeStyle = style;
      ctx.lineDashOffset = d / 2; ctx.stroke(line);
      if (mid > 0) { ctx.globalAlpha = base * mid; ctx.lineDashOffset = d / 2 - P / 2; ctx.stroke(line); ctx.globalAlpha = base; }
    }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    const ends = [[x0, y0, ux, uy, pts[i][0]], [x1, y1, -ux, -uy, pts[i][1]]];
    for (const [ex, ey, dx, dy, pt] of ends) {
      const mark = new Path2D();
      if (shared(pt, i)) {
        // Joint: short tick across the line.
        mark.moveTo(ex + nx * 3.4 * k, ey + ny * 3.4 * k); mark.lineTo(ex - nx * 3.4 * k, ey - ny * 3.4 * k);
        ctx.lineCap = 'round';
        ctx.lineWidth = 3.6 * k; ctx.strokeStyle = 'rgba(26,20,5,0.8)'; ctx.stroke(mark);
        ctx.lineWidth = 2 * k; ctx.strokeStyle = color; ctx.stroke(mark);
      } else {
        // Free end: a chevron a few pixels in, pointing along the line.
        const tx = ex + dx * 3 * k, ty = ey + dy * 3 * k;
        mark.moveTo(tx - dx * 3.4 * k + nx * 2.7 * k, ty - dy * 3.4 * k + ny * 2.7 * k);
        mark.lineTo(tx, ty);
        mark.lineTo(tx - dx * 3.4 * k - nx * 2.7 * k, ty - dy * 3.4 * k - ny * 2.7 * k);
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.lineWidth = 3.4 * k; ctx.strokeStyle = 'rgba(26,20,5,0.8)'; ctx.stroke(mark);
        ctx.lineWidth = 1.8 * k; ctx.strokeStyle = color; ctx.stroke(mark);
      }
    }
  });
  ctx.globalAlpha = 1;
}

function drawDetail(m, sx, sy, s, sw) {
  const k = s; // overlay coordinates are map pixels, which are world units
  const u = Math.max(0.55, Math.min(1, sw / 900));
  const ov = overlayFor(m);
  if (ov && opts.mobs) {
    const r = 4 * u;
    for (const mob of ov.mobs) { // only the kinds that have no picture
      if (!life || drawn(mob.n)) continue;
      const x = sx + mob.x * k, y = sy + mob.y * k, bigger = hover?.mob === mob || (mobHi && mob.n === mobHi && m === focusMap) ? 1.6 : 1;
      ctx.beginPath(); ctx.arc(x, y, r * 2 * bigger, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,176,32,0.22)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r * bigger, 0, Math.PI * 2); ctx.fillStyle = PAL.mob; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = PAL.mobEdge; ctx.stroke();
    }
  }
  if (ov && opts.npcs && ov.npcs?.length) {
    const named = sheetUI() ? s > Math.max(0.1, Math.min(vw / m.w, vh / m.h) * 1.1) : s > Math.min(vw / m.w, vh / m.h) * 0.87; // closer than a click on the map takes you
    for (const n of ov.npcs) if (named || hover?.npc === n) pill(n.n, sx + n.x * k, sy + n.y * k + 12, { fg: '#d9ffe8', bg: '#102416', border: '#3ecf7a', size: 11 });
  }
}
const PORTAL_FADE = [280, 560], WARP_FADE = [180, 420]; // map widths on screen over which they fade in
const fadeIn = (x, [a, b]) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function drawPortals(m, sx, sy, k, sw) {
  const u = Math.max(0.55, Math.min(1, sw / 900)), see = fadeIn(sw, PORTAL_FADE);
  for (const p of m.portals) {
    const kind = portalKind(m, p);
    ctx.globalAlpha = kind === 'exit' || kind === 'entry' ? 1 : see;
    if (picOn(p) && kind !== 'missing' && portalPic.naturalWidth) drawPortalPic(m, sx + p.x * k, sy + p.y * k, kind, hover?.portal === p);
    else if (opts.dots) drawPortal(sx + p.x * k, sy + p.y * k, kind, u, hover?.portal === p);
    if (p.guess) guessMark(sx + p.x * k + 14 * u, sy + p.y * k - 14 * u);
  }
  ctx.globalAlpha = 1;
}
