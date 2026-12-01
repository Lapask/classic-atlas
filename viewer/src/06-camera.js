// ------------------------------------------------------------------ camera

let vw = 0, vh = 0, dpr = 1;
const cam = { x: WORLD_W / 2, y: WORLD_H / 2, s: 0.01 }; // s = CSS px per world unit
const fitScale = () => Math.max(1e-5, Math.min(vw / WORLD_W, vh / WORLD_H) * 0.92);
const MIN_S = () => fitScale() * 0.5;
const MAX_S = 6;
const toScreen = (wx, wy) => [(wx - cam.x) * cam.s + vw / 2, (wy - cam.y) * cam.s + vh / 2];
const toWorld = (sx, sy) => [(sx - vw / 2) / cam.s + cam.x, (sy - vh / 2) / cam.s + cam.y];
let lastZoomAt = 0;

let home = null; // the opening view, while nobody has moved it
const atHome = () => !!home && !flight && Math.abs(cam.s / home.s - 1) < 1e-6 && Math.hypot(cam.x - home.x, cam.y - home.y) * cam.s < 0.5;
function homeView() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of maps) if (shown(m) && !m.hidden) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  for (const L of npcLinks) if (L.curve && !L.off && shown(L.a) && shown(L.b) && !L.a.hidden && !L.b.hidden) for (let i = 0; i <= 32; i++) { // the curved line over the sea
    const t = i / 32, u = 1 - t, at = (a, c, d, b) => u * u * u * a + 3 * u * u * t * c + 3 * u * t * t * d + t * t * t * b;
    const x = at(L.ax, L.ax + L.curve[0], L.bx + L.curve[2], L.bx), y = at(L.ay, L.ay + L.curve[1], L.by + L.curve[3], L.by);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  const cx = ringCenter ? ringCenter.x + ringCenter.w / 2 : (x0 + x1) / 2, cy = ringCenter ? ringCenter.y + ringCenter.h / 2 : (y0 + y1) / 2; // Sleepywood's circle in the middle
  const top = document.getElementById('bar').getBoundingClientRect().bottom, pad = 20;
  const s = Math.max(MIN_S(), Math.min((vw / 2 - pad) / Math.max(x1 - cx, cx - x0), ((vh - top) / 2 - pad) / Math.max(y1 - cy, cy - y0)));
  return { x: cx, y: cy - top / 2 / s, s };
}
function resize() {
  const stay = atHome();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  vw = innerWidth; vh = innerHeight;
  if (stay && vw && vh) Object.assign(cam, home = homeView());
  for (const c of [glCanvas, ovCanvas]) { c.width = Math.round(vw * dpr); c.height = Math.round(vh * dpr); }
  invalidate();
}

function zoomAt(sx, sy, factor) {
  const [wx, wy] = toWorld(sx, sy);
  cam.s = Math.min(MAX_S, Math.max(MIN_S(), cam.s * factor));
  cam.x = wx - (sx - vw / 2) / cam.s;
  cam.y = wy - (sy - vh / 2) / cam.s;
  lastZoomAt = performance.now();
  invalidate();
}

// Smooth flight that zooms out on the way when the target is far (log-scale arc).
let flight = null;
let focusMap = null; // the map last clicked or flown to; its mob counts show while it fills the view
function flyTo(x, y, s, ms = 900) {
  const from = { ...cam };
  const dist = Math.hypot(x - from.x, y - from.y) * Math.min(from.s, s);
  const dip = Math.max(0, Math.log(Math.max(1, dist / Math.max(vw, vh))) * 0.9);
  flight = { from, to: { x, y, s }, dip, t0: performance.now(), ms };
  velocity.x = velocity.y = 0;
  invalidate();
}
const focusScale = (m) => Math.max(MIN_S(), Math.min(MAX_S, sheetUI() ? Math.min(vw / m.w, 2 * (midY() - 54) / m.h) * 0.94 : Math.min(vw / m.w, vh / m.h) * 0.85));
function flyToMap(m, ms) {
  setMobMin(touchUI && opts.listMin);
  focusMap = m;
  const s = focusScale(m);
  flyTo(m.x + m.w / 2, m.y + m.h / 2 + (vh / 2 - midY()) / s, s, ms);
}
function stepFlight(now) {
  if (!flight) return false;
  const t = Math.min(1, (now - flight.t0) / flight.ms);
  const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const { from, to, dip } = flight;
  cam.x = from.x + (to.x - from.x) * e;
  cam.y = from.y + (to.y - from.y) * e;
  cam.s = Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e - dip * Math.sin(Math.PI * e));
  lastZoomAt = now;
  if (t >= 1) flight = null;
  return true;
}
