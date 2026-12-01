// Thumbnails: a quarter-size set first so the maps show at once, then the sharp sheets over it.
const sheets = [], sharpSheet = [];
const boot = { done: false, frames: 0, missing: 0, seen: [], bg: 0, life: false, animating: false, most: 1 };
async function loadSheet(i, name) {
  const bmp = await createImageBitmap(await grab(`atlas/${name}-${i}.webp`, `?v=${M.sheetsV ?? 0}`), { premultiplyAlpha: 'premultiply' });
  if (name === 'sheet' || !sharpSheet[i]) {
    const old = sheets[i];
    sheets[i] = makeTexture(bmp, true);
    if (old) gl.deleteTexture(old);
    if (name === 'sheet') sharpSheet[i] = true;
    invalidate();
  }
  bmp.close();
}
{
  const pause = (ms) => new Promise((r) => setTimeout(r, ms)), all = Array.from({ length: M.sheets }, (_, i) => i);
  const small = Promise.all(all.map((i) => loadSheet(i, 'small').catch(() => {}))); // without them the sharp ones still come
  Promise.race([small, pause(4000)]).then(() => all.forEach(async (i) => {
    for (let n = 0; n < 4; n++) try { await loadSheet(i, 'sheet'); return; } catch (e) { console.warn('thumbnails not loaded, trying again:', i, e); await pause(1000 * 2 ** n); }
  }));
}

const cache = new Map();   // key -> { tex, bytes, used, born }
let cacheBytes = 0;
const inflight = new Map(); // key -> AbortController
const uploads = [];         // decoded bitmaps waiting for a frame to upload
const pendingUpload = new Set();
let frameNo = 0;
const stats = { drawn: 0, fallback: 0, wanted: 0, loaded: 0, evicted: 0, aborted: 0, maps: 0, cpu: 0, fps: 0 };

// Each picture is one file holding all its tiles; ask for just the bytes of one tile. If the server
// sends the whole file instead (or the data is on another address, where a range needs extra round trips), keep it and cut the tiles out here.
const packs = new Map(); // img -> { at: 'z/x_y' -> [from, length] }
for (const m of M.maps) {
  if (!m.img || packs.has(m.img)) continue;
  const at = new Map(); let n = 0, off = 0;
  for (let z = 0; z <= m.z; z++) {
    const nx = Math.ceil(Math.ceil(m.iw / 2 ** z) / M.tile), ny = Math.ceil(Math.ceil(m.ih / 2 ** z) / M.tile);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { at.set(`${z}/${x}_${y}`, [off, m.pk[n]]); off += m.pk[n++]; }
  }
  packs.set(m.img, at);
}
const whole = new Map(); // img -> Promise<Blob>, only when the server ignores byte ranges
async function fetchTile(key, signal) {
  const i = key.indexOf('/'), img = key.slice(0, i), [from, len] = packs.get(img).get(key.slice(i + 1));
  const path = `packs/${img}.bin`, clear = async (b) => new Blob([clearBytes(await b.arrayBuffer(), path, from)], { type: 'image/webp' }), cut = (b) => clear(b.slice(from, from + len));
  if (whole.has(img)) return cut(await whole.get(img));
  const r = await fetch(`${fileAt(path)}?${from}`, { signal, ...(DATA ? {} : { headers: { Range: `bytes=${from}-${from + len - 1}` } }) });
  if (r.status === 206) { const b = await r.blob(); if (b.size !== len) throw new Error('short tile'); return clear(b); }
  if (!r.ok) throw new Error(r.status);
  if (whole.has(img)) { r.body?.cancel(); return cut(await whole.get(img)); }
  const p = r.blob(); whole.set(img, p);
  p.catch(() => whole.delete(img));
  while (whole.size > 12) whole.delete(whole.keys().next().value);
  return cut(await p);
}

const tileKey = (m, z, tx, ty) => `${m.img}/${z}/${tx}_${ty}`;

function request(key, priority) {
  wanted.push({ key, priority });
}
let wanted = [];

function pump(now) {
  // Cancel downloads that are no longer wanted (scrolled away, or zoomed to another level).
  const want = new Set(wanted.map((w) => w.key));
  for (const [k, ctl] of inflight) if (!want.has(k)) { ctl.abort(); inflight.delete(k); stats.aborted++; }
  stats.wanted = wanted.length;
  // While the zoom is changing, the level keeps changing too: wait until it settles.
  if (now - lastZoomAt < 90) {
    // Come back once the zoom has settled, even if nothing else asks for a frame.
    if (wanted.length) setTimeout(invalidate, 100);
    return;
  }
  wanted.sort((a, b) => a.priority - b.priority);
  for (const w of wanted) {
    if (inflight.size >= MAX_INFLIGHT) break;
    if (inflight.has(w.key) || cache.has(w.key) || pendingUpload.has(w.key)) continue;
    const ctl = new AbortController();
    inflight.set(w.key, ctl);
    fetchTile(w.key, ctl.signal)
      .then((b) => createImageBitmap(b, { premultiplyAlpha: 'premultiply' }))
      .then((bmp) => {
        if (inflight.get(w.key) !== ctl) { bmp.close(); return; }
        inflight.delete(w.key);
        uploads.push({ key: w.key, bmp });
        pendingUpload.add(w.key);
        invalidate();
      })
      .catch(() => { if (inflight.get(w.key) === ctl) inflight.delete(w.key); });
  }
}

function uploadSome(now) {
  for (let n = 0; n < UPLOADS_PER_FRAME && uploads.length; n++) {
    const { key, bmp } = uploads.shift();
    pendingUpload.delete(key);
    if (cache.has(key)) { bmp.close(); continue; }
    const tex = makeTexture(bmp, false);
    const bytes = bmp.width * bmp.height * 4;
    cache.set(key, { tex, bytes, used: frameNo, born: now, w: bmp.width, h: bmp.height });
    cacheBytes += bytes;
    stats.loaded++;
    bmp.close();
  }
  if (uploads.length) invalidate();
}

function evict() {
  if (cacheBytes <= TEX_BUDGET) return;
  const entries = [...cache.entries()].filter(([, e]) => e.used < frameNo).sort((a, b) => a[1].used - b[1].used);
  for (const [k, e] of entries) {
    if (cacheBytes <= TEX_BUDGET * 0.9) break;
    gl.deleteTexture(e.tex);
    cache.delete(k);
    cacheBytes -= e.bytes;
    stats.evicted++;
  }
}
