// The night backdrop. The islands are part of the world: x, y (from the anchor town's centre), w, h in world units, fitted so Perion,
// Kerning City, Ellinia and Henesys sit on their maps. The sea, moon and clouds fill the screen and only
// shift a little with panning (never with zooming), nearer clouds more than far ones.
const ISLANDS = M.isles ?? [-97318, -90416, 174997, 109875];
const SKY_W = 574, SKY_H = 304, CLOUD_SHEET = [372, 241]; // in the picture's own pixels
// in the sheet: x, y, w, h; in the picture: x, y
const MOON = [2, 2, 52, 82, 445, 2];
// ...then how far it moves per pixel panned, or the screen edge it is held to
const CLOUDS = [[320, 210, 32, 10, 79, 82, 0.052, ""], [82, 229, 31, 6, 109, 54, 0.052, ""], [2, 229, 35, 10, 421, 101, 0.054, ""], [231, 210, 40, 13, 88, 155, 0.058, ""], [39, 229, 41, 9, 302, 11, 0.059, ""], [184, 210, 45, 13, 492, 125, 0.062, ""], [273, 210, 45, 13, 351, 250, 0.062, ""], [83, 210, 49, 16, 375, 30, 0.064, ""], [134, 210, 48, 14, 136, 270, 0.064, ""], [287, 183, 59, 20, 438, 152, 0.071, ""], [174, 183, 67, 23, 0, 151, 0.077, ""], [102, 183, 70, 23, 404, 54, 0.079, ""], [2, 210, 79, 17, 77, 11, 0.085, ""], [212, 149, 84, 27, 19, 101, 0.089, ""], [2, 149, 90, 32, 471, 84, 0.093, ""], [2, 183, 98, 25, 166, 3, 0.099, ""], [56, 2, 158, 68, 416, 236, 0, "BR"], [216, 2, 85, 61, 489, 3, 0, "TR"], [2, 86, 126, 61, 0, 243, 0, "BL"], [130, 86, 93, 58, 0, 5, 0, "TL"], [225, 86, 89, 39, 485, 159, 0, "R"], [94, 149, 116, 29, 269, 275, 0, "B"], [243, 183, 42, 22, 0, 59, 0, "L"]];
const bg = {}, isleAt = (() => { const [x, y, w, h] = M.maps.find((m) => m.id === M.anchor).r; return [x + w / 2, y + h / 2]; })();
const still = matchMedia('(prefers-reduced-motion: reduce)');
const drift = { x: 0, cx: 0, cy: 0, at: null }; // pixels panned: without limit; limited
function stepDrift() {
  const p = drift.at;
  if (p && p.s === cam.s && !still.matches) {
    const step = (d) => Math.max(-120, Math.min(120, d * cam.s)), lim = (v) => Math.max(-700, Math.min(700, v));
    const dx = step(cam.x - p.x), dy = step(cam.y - p.y);
    drift.x += dx; drift.cx = lim(drift.cx + dx); drift.cy = lim(drift.cy + dy);
  }
  drift.at = { x: cam.x, y: cam.y, s: cam.s };
}
function drawBackdrop() {
  stepDrift();
  if (opts.bg === 'solid') return;
  if (bg.sky) {
    const u = Math.max(vw / SKY_W, vh / SKY_H) * 1.05, ox = (vw - SKY_W * u) / 2;
    draws.push({ tex: bg.sky, d: [ox - drift.cx * Math.min(0.012, -ox / 700), 0, SKY_W * u, SKY_H * u], s: [0, 0, 1, 1], a: 1 });
  }
  if (bg.clouds) {
    const u = Math.max(vw / SKY_W, vh / SKY_H), ox = (vw - SKY_W * u) / 2, oy = (vh - SKY_H * u) / 2, [cw, ch] = CLOUD_SHEET;
    const put = (c, x, y, a) => { if (x < vw && y < vh && x + c[2] * u > 0 && y + c[3] * u > 0) draws.push({ tex: bg.clouds, d: [x, y, c[2] * u, c[3] * u], s: [c[0] / cw, c[1] / ch, c[2] / cw, c[3] / ch], a }); };
    put(MOON, vw - (SKY_W - MOON[4]) * u - drift.cx * 0.02, 105 * Math.min(1, vh / 600) + MOON[5] * u - drift.cy * 0.02, 1);
    for (const c of CLOUDS) {
      const w = c[2] * u, h = c[3] * u, held = c[7];
      if (held) { // cut off by the picture's edge, so it stays past the screen's edge
        const out = 700 * 0.05, mx = drift.cx * 0.05, my = drift.cy * 0.05;
        const x = held.includes('L') ? -out : held.includes('R') ? vw - w + out : ox + c[4] * u;
        const y = held.includes('T') ? c[5] * u : held.includes('B') ? vh - h + out : oy + c[5] * u;
        put(c, x - mx, y - my, 1);
      } else {
        const period = Math.max(SKY_W * u, vw) + w, x = ox + c[4] * u - drift.x * c[6] + w;
        put(c, ((x - Math.min(0, ox)) % period + period) % period + Math.min(0, ox) - w, oy + c[5] * u - drift.cy * c[6] * 0.6, 1);
      }
    }
  }
  if (bg.islands) {
    const [x, y] = toScreen(ISLANDS[0] + isleAt[0], ISLANDS[1] + isleAt[1]);
    draws.push({ tex: bg.islands, d: [x, y, ISLANDS[2] * cam.s, ISLANDS[3] * cam.s], s: [0, 0, 1, 1], a: 1 });
  }
}
const BACKDROP = M.backdrop ?? ['sky', 'clouds', 'islands']; // which of the three this build has
boot.bg += 3 - BACKDROP.length;
for (const name of BACKDROP) {
  grab(`background.${name}.webp`, `?${M.builtAt}`)
    .then((b) => createImageBitmap(b, { premultiplyAlpha: 'premultiply' }))
    .then((bmp) => { bg[name] = makeTexture(bmp, true); bmp.close?.(); invalidate(); })
    .catch((e) => console.warn('background not loaded:', name, e)).finally(() => { boot.bg++; });
}
