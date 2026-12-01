const vmix = (x) => { x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); return x ^ (x >>> 16); };
const vsum = (s, h) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h; };
const vhex = (x) => (x >>> 0).toString(16).padStart(8, '0');
const veilName = (path) => vhex(vmix(vsum(path, 0x811c9dc5) ^ veil[2])) + vhex(vmix(vsum(path, 0x1b873593) ^ veil[3]));
function unveil(b, path, at = 0) { // at: where in the file these bytes start
  const h = vsum(path, 0x811c9dc5), s0 = vmix(h ^ veil[0]), s1 = vmix(h ^ veil[1]);
  for (let j = 0, p = at, w = 0; j < b.length; j++, p++) {
    if (j === 0 || (p & 3) === 0) w = vmix(vmix(((p >>> 2) + s0) | 0) ^ s1);
    b[j] ^= w >>> ((p & 3) * 8);
  }
  return b;
}
