const DEFAULTS = {
  mobs: true, edges: true, npcs: true, npcEdge: true, grow: true, floors: false, floorW: 1, crop: true, glow: 'town',
  links: true, lineW: 1, lineCol: '#b07a45', outW: 1, outCol: '#140c05', dots: true, warps: true, portals: 'sprite', blue: true,
  bg: 'sky', bgCol: '#0e0c0a', bgBlur: true, blurBg: false, banners: true, names: true, scale: false,
  lefty: false, dblTap: true, listMin: false, buzz: true, scrolls: true,
  hud: false, skeleton: false, hiddenMaps: false, edit: false,
};
for (const [k, x] of Object.entries(M.defaults ?? {})) if (typeof x === typeof DEFAULTS[k]) DEFAULTS[k] = x; // a settings file given to the build
const SKELETON = { mobs: false, npcs: false, floors: true, links: true, dots: true, warps: true, portals: 'dots', names: true, bg: 'solid', bgBlur: false, blurBg: false, glow: 'none' };
const chosen = { ...DEFAULTS }, opts = { ...DEFAULTS }; // what was picked; what applies (skeleton mode overrides some)
let bgFill = [0.055, 0.047, 0.039];
const linkW = (s) => (s > 0.15 ? 1.5 : 1) * opts.lineW;
const picOn = (p) => p.pic && opts.portals === 'sprite';
const detailMin = () => (opts.skeleton ? 60 : DETAIL_MIN_PX);
const shown = (m) => !!m && (!m.hidden || opts.hiddenMaps);
const glow = { tex: null, box: null, key: NaN, timer: 0, ready: false };
