// Moving windows: on a computer each has a bar along its top to drag it by. Where a window was put is
// remembered in this browser; a double-click on the bar puts it back.
const WINDOWS_KEY = 'classic-atlas-windows', windowsAt = {};
const WINDOW_IDS = ['route', 'msres', 'areasum', 'mobsum', 'help', 'optbox', 'hud'];
const canMove = () => !touchUI && innerWidth > 700;
try { for (const [id, p] of Object.entries(JSON.parse(localStorage.getItem(WINDOWS_KEY) ?? '{}'))) if (WINDOW_IDS.includes(id) && p?.every?.(Number.isFinite)) windowsAt[id] = p; } catch { /* none saved */ }
const saveWindows = () => { try { localStorage.setItem(WINDOWS_KEY, JSON.stringify(windowsAt)); } catch { /* storage blocked */ } };
function putWindow(id) {
  const el = $(id), p = canMove() && windowsAt[id];
  el.classList.toggle('moved', !!p);
  if (!p) { el.style.removeProperty('--mx'); el.style.removeProperty('--my'); return; }
  el.style.setProperty('--my', `${$('bar').getBoundingClientRect().bottom + 4}px`); // measured at full height
  const w = el.offsetWidth, h = el.offsetHeight, top = $('bar').getBoundingClientRect().bottom + 4; // 0 while it is closed
  el.style.setProperty('--mx', `${Math.max(4, Math.min(innerWidth - (w || 300) - 4, p[0]))}px`);
  el.style.setProperty('--my', `${Math.max(top, Math.min(innerHeight - Math.min(h || 120, 160) - 4, p[1]))}px`);
}
{
  let d = null;
  const drop = () => { if (d?.moved) { saveWindows(); document.body.classList.remove('dragwin'); } d = null; };
  addEventListener('pointerdown', (e) => {
    const bar = e.target.closest?.('[data-drag]'), el = bar && document.getElementById(bar.dataset.drag);
    if (!el || e.button || !canMove()) return;
    e.preventDefault(); e.stopPropagation();
    const r = el.getBoundingClientRect();
    for (const id of WINDOW_IDS) $(id).classList.toggle('top', id === el.id);
    d = { el, pointer: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.moved) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return; d.moved = true; document.body.classList.add('dragwin'); hideTip(); }
    windowsAt[d.el.id] = [e.clientX - d.dx, e.clientY - d.dy];
    putWindow(d.el.id);
    e.preventDefault();
  });
  addEventListener('pointerup', (e) => {
    if (!d || e.pointerId !== d.pointer) return;
    if (d.moved) { // keep the place it ended up in, and don't let the release count as a click
      const r = d.el.getBoundingClientRect(); windowsAt[d.el.id] = [Math.round(r.left), Math.round(r.top)];
      const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', eat, true), 0);
    }
    drop();
  });
  addEventListener('pointercancel', drop);
  addEventListener('blur', drop);
  addEventListener('dblclick', (e) => {
    const id = e.target.closest?.('[data-drag]')?.dataset.drag;
    if (!id || !windowsAt[id]) return;
    delete windowsAt[id]; saveWindows(); putWindow(id);
  });
  addEventListener('resize', () => WINDOW_IDS.forEach(putWindow));
  // a window that opens or changes size is kept on the screen
  const seen = new ResizeObserver((all) => { if (!d) for (const { target } of all) if (windowsAt[target.id]) putWindow(target.id); });
  for (const id of WINDOW_IDS) { putWindow(id); seen.observe($(id)); }
}

// Pointing at a setting explains it.
{
  const box = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'optip', role: 'tooltip' }));
  let timer = 0, on = null;
  const hide = () => { clearTimeout(timer); on?.removeAttribute('aria-describedby'); on = null; box.classList.remove('open'); };
  const show = (el) => {
    const [title, text] = TIPS[el.dataset.tip] ?? [];
    if (!text) return;
    on = el;
    box.innerHTML = `<b>${title}</b>${text.split('\n').map((t) => `<p>${t}</p>`).join('')}`;
    box.classList.add('open');
    el.setAttribute('aria-describedby', 'optip');
    const r = el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, gap = 10;
    const left = r.right + gap + w <= innerWidth - 4 ? r.right + gap : r.left - gap - w >= 4 ? r.left - gap - w : null;
    box.style.left = `${left ?? Math.max(4, Math.min(innerWidth - w - 4, r.left))}px`;
    box.style.top = `${Math.max(4, Math.min(innerHeight - h - 4, left != null ? r.top - 4 : r.bottom + gap + h <= innerHeight - 4 ? r.bottom + gap : r.top - gap - h))}px`;
  };
  addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest?.('[data-tip]') ?? null;
    if (el === on) return;
    const quick = !!on;
    hide();
    if (el && !e.buttons) timer = setTimeout(() => { if (el.isConnected) show(el); }, quick ? 60 : 350);
  });
  document.documentElement.addEventListener('pointerleave', hide);
  addEventListener('pointerdown', hide, true);
  addEventListener('blur', hide);
  addEventListener('scroll', hide, true);
  addEventListener('keydown', hide, true);
  addEventListener('focusin', (e) => { const el = e.target.matches?.(':focus-visible') && e.target.closest('[data-tip]'); if (el && el !== on) { hide(); if (!touchUI) timer = setTimeout(() => show(el), 350); } });
  addEventListener('focusout', hide);
}
