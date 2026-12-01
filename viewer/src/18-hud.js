// ------------------------------------------------------------------ HUD

const hud = $('hud');
function drawHud() {
  hud.style.display = opts.hud ? '' : 'none';
  if (!opts.hud) return;
  const mb = (b) => (b / 1048576).toFixed(0);
  hud.innerHTML =
    `<b>${stats.fps ? stats.fps.toFixed(0) : '–'}</b> fps   cpu <b>${stats.cpu.toFixed(2)}</b> ms/frame\n` +
    `maps on screen  <b>${stats.maps}</b> / ${maps.length}\n` +
    `draw calls      <b>${stats.draws}</b>  (thumbs ${stats.thumbs})\n` +
    `tiles drawn     <b>${stats.drawn}</b>  stand-ins ${stats.fallback}\n` +
    `tiles wanted    <b>${stats.wanted}</b>  loading ${inflight.size}\n` +
    `tile cache      <b>${mb(cacheBytes)}</b> / ${mb(TEX_BUDGET)} MB  (${cache.size})\n` +
    `loaded ${stats.loaded}  evicted ${stats.evicted}  aborted ${stats.aborted}\n` +
    `zoom            <b>${(cam.s * 100).toFixed(cam.s < 0.1 ? 2 : 0)}%</b>`;
}
