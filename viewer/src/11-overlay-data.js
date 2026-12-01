// ------------------------------------------------------------------ overlays (per-map JSON, small LRU)

const ovCache = new Map(); // id -> data | 'loading'
function overlayFor(m) {
  const o = ovCache.get(m.id);
  if (o) { if (o !== 'loading') { ovCache.delete(m.id); ovCache.set(m.id, o); } return o === 'loading' ? null : o; }
  ovCache.set(m.id, 'loading');
  fetch(`${DATA}ov/${m.id}.json`).then((r) => r.json()).then((d) => {
    ovCache.set(m.id, d);
    while (ovCache.size > (opts.skeleton ? 800 : 48)) { const id = ovCache.keys().next().value, b = ovCache.get(id).floorBuf; if (b) gl.deleteBuffer(b); ovCache.delete(id); }
    invalidate();
  }).catch(() => ovCache.delete(m.id));
  return null;
}
