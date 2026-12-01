const maps = M.maps.map((m, i) => ({
  i, id: m.id, name: m.n, x: m.r[0], y: m.r[1], w: m.r[2], h: m.r[3],
  padR: m.f ?? 0, // featured maps: radius of the clear circle around them
  img: m.img, iw: m.iw, ih: m.ih, zmax: m.z, thumb: m.t,
  portals: m.p.map(([x, y, to, f = 0]) => ({ x, y, to, guess: !!(f & 1), extra: !!(f & 2), pic: !!(f & 4), x0: x, y0: y })),
  hidden: !!m.hid, hid0: !!m.hid, // hidden maps: drawn faded, no lines, kept out of routes
  spawn: m.sp ? { x: m.sp[0], y: m.sp[1] } : { x: m.r[2] / 2, y: m.r[3] / 2 }, // where NPC teleports land
  sc: m.sc ?? 1, // featured maps are drawn larger than 1:1
  npcOut: [],
  rg: m.rg ?? null,
  mobKinds: m.mb ?? [], // [name, spawn points, estimated mobs/hr]
  mobRate: m.mr ?? null, mobTimes: m.mt ?? {},
  cat: m.id.slice(0, 3),
}));
const byId = new Map(maps.map((m) => [m.id, m]));
const [, , WORLD_W, WORLD_H] = M.world;
