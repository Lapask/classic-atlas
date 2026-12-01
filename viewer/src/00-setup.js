// Phones and tablets get touch controls and layout; everything else is untouched by these.
const touchUI = matchMedia('(hover: none) and (pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Mobi|Android/i.test(navigator.userAgent));
document.documentElement.classList.toggle('touch', touchUI);
const phoneMq = matchMedia('(max-width: 700px)');
const sheetUI = () => touchUI && phoneMq.matches; // mob lists sit in a sheet along the bottom
const midY = () => (sheetUI() ? (54 + vh * 0.64) / 2 : vh / 2); // middle of the part of the view that stays clear
let sheetH = 0, areaMode = false, moveMode = false;
const TEX_BUDGET = (touchUI ? 128 : 320) * 1024 * 1024; // bytes of tile textures kept on the GPU
const MAX_INFLIGHT = 8;
const UPLOADS_PER_FRAME = 6;
const PREFETCH = 0.35;                // extra margin around the view to prefetch, in screens
const FADE_MS = 160;
const GRID = 8192;                    // world units per culling cell
const LABEL_MIN_PX = 64;              // show a map's name once it is this wide on screen
const DETAIL_MIN_PX = touchUI ? Math.max(240, Math.min(420, Math.min(screen.width, screen.height) * 0.65)) : 420;            // draw floors, mobs, NPCs and portals once a map is this wide on screen
const WARP_MIN_PX = 180;              // load overlays and draw warp shortcuts from this width

const $ = (id) => document.getElementById(id);
const glCanvas = $('gl'), ovCanvas = $('ov');
const fail = (msg) => { $('load')?.remove(); const e = $('err'); e.textContent = msg; e.style.display = 'grid'; throw new Error(msg); };

while (!innerWidth || !innerHeight) await new Promise((r) => setTimeout(r, 100));
