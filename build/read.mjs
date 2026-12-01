// Reads the temporary copies of the data files. ATLAS_SRC names the folder holding the copies; no other
// file is ever opened, and only plain PKG1 files are read (anything else is refused, not unlocked).
import { readFileSync, existsSync } from 'node:fs';
import zlib from 'node:zlib';
const ROOT = process.env.ATLAS_SRC.replace(/\/?$/, '/');
const vhash = (v) => { let h = 0; for (const c of String(v)) h = (Math.imul(h, 32) + c.charCodeAt(0) + 1) >>> 0; return h; };
class Pack {
  constructor(path) {
    const b = this.b = readFileSync(path);
    if (b.toString('latin1', 0, 4) !== 'PKG1') throw new Error('unexpected file format');
    this.fs = b.readUInt32LE(12); this.cache = new Map();
    const enc = b.readUInt16LE(this.fs), raw = this.entries(this.fs + 2), imgs = raw.filter((x) => x[0] === 4);
    let ok = !imgs.length;
    for (let v = 1; v < 5000 && !ok; v++) {
      const h = vhash(v); let e = 0xff;
      for (let k = 0; k < 4; k++) e ^= (h >>> (8 * k)) & 255;
      if (e !== enc) continue;
      this.h = h;
      ok = imgs.slice(0, 40).every((x) => { const o = this.off(x); return o > this.fs && o < b.length && b[o] === 0x73; });
    }
    if (!ok) throw new Error('could not work out the file version');
    this.files = new Map(imgs.map((x) => [x[1], this.off(x)]));
  }
  cint() { const v = this.b.readInt8(this.p++); if (v !== -128) return v; const r = this.b.readInt32LE(this.p); this.p += 4; return r; }
  str() {
    const b = this.b; let n = b.readInt8(this.p++), o = '';
    if (n === 0) return '';
    if (n > 0) { if (n === 127) { n = b.readInt32LE(this.p); this.p += 4; } for (let i = 0; i < n; i++, this.p += 2) o += String.fromCharCode(b.readUInt16LE(this.p) ^ ((0xaaaa + i) & 0xffff)); return o; }
    if (n === -128) { n = b.readInt32LE(this.p); this.p += 4; } else n = -n;
    for (let i = 0; i < n; i++) o += String.fromCharCode(b[this.p++] ^ ((0xaa + i) & 255));
    return o;
  }
  entries(p) {
    const b = this.b, out = []; this.p = p;
    for (let n = this.cint(); n-- > 0;) {
      let t = b[this.p++], nm;
      if (t === 1) { this.p += 10; continue; }
      if (t === 2) { const o = b.readInt32LE(this.p), s = this.p + 4; this.p = this.fs + o; t = b[this.p++]; nm = this.str(); this.p = s; } else nm = this.str();
      this.cint(); this.cint(); out.push([t, nm, this.p, b.readUInt32LE(this.p)]); this.p += 4;
    }
    return out;
  }
  off(x) { let o = (Math.imul((x[2] - this.fs) ^ -1, this.h) - 0x581c3f6d) >>> 0; const k = o & 31; o = k ? ((o << k) | (o >>> (32 - k))) >>> 0 : o; return (((o ^ x[3]) >>> 0) + this.fs * 2) >>> 0; }
  img(n) { if (this.cache.has(n)) return this.cache.get(n); const base = this.files.get(n); if (base == null) return null; this.p = base; const r = this.obj(base); this.cache.set(n, r); return r; }
  sb(base) { const t = this.b[this.p++]; if (t === 0 || t === 0x73) return this.str(); const o = this.b.readInt32LE(this.p), s = this.p + 4; this.p = base + o; const r = this.str(); this.p = s; return r; }
  obj(base) {
    const b = this.b, k = this.sb(base);
    if (k === 'Property') { this.p += 2; return this.props(base); }
    if (k === 'Canvas') {
      this.p++; let d = {}; if (b[this.p++] === 1) { this.p += 2; d = this.props(base); }
      const w = this.cint(), h = this.cint(), f = this.cint(), f2 = b[this.p++]; this.p += 4; const len = b.readInt32LE(this.p); this.p += 4;
      Object.defineProperty(d, '$', { value: { w, h, fmt: f + (f2 << 8), pos: this.p + 1, len: len - 1, b } }); return d;
    }
    if (k === 'Shape2D#Vector2D') return { x: this.cint(), y: this.cint() };
    if (k === 'Shape2D#Convex2D') { const a = []; for (let n = this.cint(); n-- > 0;) a.push(this.obj(base)); return a; }
    if (k === 'UOL') { this.p++; return { uol: this.sb(base) }; }
    return { kind: k };
  }
  props(base) {
    const b = this.b, d = {};
    for (let n = this.cint(); n-- > 0;) {
      const k = this.sb(base), t = b[this.p++]; let v = null;
      if (t === 2 || t === 11) { v = b.readInt16LE(this.p); this.p += 2; } else if (t === 3 || t === 19) v = this.cint();
      else if (t === 20) { v = b.readInt8(this.p++); if (v === -128) { v = Number(b.readBigInt64LE(this.p)); this.p += 8; } }
      else if (t === 4) { if (b[this.p++] === 0x80) { v = b.readFloatLE(this.p); this.p += 4; } else v = 0; }
      else if (t === 5) { v = b.readDoubleLE(this.p); this.p += 8; } else if (t === 8) v = this.sb(base);
      else if (t === 9) { const e = b.readUInt32LE(this.p) + this.p + 4; this.p += 4; v = this.obj(base); this.p = e; }
      else if (t !== 0) throw new Error('unknown value type ' + t);
      d[k] = v;
    }
    return d;
  }
}
const dirs = new Map();
export function dir(p) {
  if (!dirs.has(p)) {
    const base = p.split('/').pop(), a = [];
    for (let i = 0; i < 50; i++) { const f = `${ROOT}${p}/${base}_${String(i).padStart(3, '0')}.wz`; if (existsSync(f)) a.push(new Pack(f)); else break; }
    dirs.set(p, a);
  }
  return dirs.get(p);
}
export const list = (p) => dir(p).flatMap((w) => [...w.files.keys()]);
export function img(p) { const i = p.lastIndexOf('/'); for (const w of dir(p.slice(0, i))) { const r = w.img(p.slice(i + 1)); if (r) return r; } return null; }
export function get(path, depth = 0) {
  const m = /^(.*?\.img)(?:\/(.*))?$/.exec(path); if (!m || depth > 8) return null;
  let n = img(m[1]); if (!m[2]) return n;
  const parts = m[2].split('/');
  for (let i = 0; i < parts.length; i++) {
    n = n?.[parts[i]];
    if (n?.uol) { const bp = m[1].split('/').concat(parts.slice(0, i)); for (const s of n.uol.split('/')) s === '..' ? bp.pop() : bp.push(s); n = get(bp.join('/'), depth + 1); }
    if (n == null) return null;
  }
  return n;
}
export function canvas(node, path, depth = 0) {
  if (!node || depth > 6) return null;
  if (node._outlink) return canvas(get(node._outlink), node._outlink, depth + 1);
  if (node._inlink) { const q = /^(.*?\.img)/.exec(path)[1] + '/' + node._inlink; return canvas(get(q), q, depth + 1); }
  return node.$ ?? null;
}
export function decode(c) {
  let z; try { z = zlib.inflateSync(c.b.subarray(c.pos, c.pos + c.len), { finishFlush: zlib.constants.Z_SYNC_FLUSH }); } catch { return null; }
  const { w, h } = c, n = w * h, o = Buffer.alloc(n * 4);
  if (c.fmt === 1 && z.length >= n * 2) { for (let i = 0; i < n; i++) { const a = z[i * 2], d = z[i * 2 + 1]; o[i * 4 + 2] = (a & 15) * 17; o[i * 4 + 1] = (a >> 4) * 17; o[i * 4] = (d & 15) * 17; o[i * 4 + 3] = (d >> 4) * 17; } return o; }
  if (c.fmt === 2 && z.length >= n * 4) { for (let i = 0; i < n * 4; i += 4) { o[i] = z[i + 2]; o[i + 1] = z[i + 1]; o[i + 2] = z[i]; o[i + 3] = z[i + 3]; } return o; }
  if (c.fmt === 513 && z.length >= n * 2) { for (let i = 0; i < n; i++) { const v = z.readUInt16LE(i * 2); o[i * 4] = ((v >> 11) * 255) / 31; o[i * 4 + 1] = (((v >> 5) & 63) * 255) / 63; o[i * 4 + 2] = ((v & 31) * 255) / 31; o[i * 4 + 3] = 255; } return o; }
  // A flat colour sheet stored at 1/16 size (16-bit colour).
  const bw = Math.ceil(w / 16), bh = Math.ceil(h / 16);
  if (z.length === bw * bh * 2) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = z.readUInt16LE(((y >> 4) * bw + (x >> 4)) * 2), k = (y * w + x) * 4; o[k] = ((v >> 11) * 255) / 31; o[k + 1] = (((v >> 5) & 63) * 255) / 63; o[k + 2] = ((v & 31) * 255) / 31; o[k + 3] = 255; } return o; }
  return null;
}
