// Solo per l'anteprima nel browser: trascinando col mouse si scorre come col dito (su e giù, destra e sinistra), con un po' di inerzia
const SKIP = 'input, textarea, select, [contenteditable="true"]';
function canScroll(el: HTMLElement, axis: 'x' | 'y') {
  const cs = getComputedStyle(el);
  const ov = axis === 'y' ? cs.overflowY : cs.overflowX;
  if (ov !== 'auto' && ov !== 'scroll') return false;
  return axis === 'y' ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1;
}
function scrollerFor(t: HTMLElement | null, axis: 'x' | 'y') {
  for (let el = t; el && el !== document.body; el = el.parentElement) if (canScroll(el, axis)) return el;
  return null;
}
export function installDragScroll() {
  let down: { x: number; y: number; t: HTMLElement; xOnly: boolean } | null = null;
  let drag: { el: HTMLElement; axis: 'x' | 'y'; last: number; v: number; ts: number } | null = null;
  let anim = 0;
  const stopAnim = () => cancelAnimationFrame(anim);

  document.addEventListener('pointerdown', (e) => {
    stopAnim();
    // solo con impaginazione da telefono: su tablet e PC col mouse si usa la rotellina, e il trascinamento serve per spostare le schede
    // ogni nuovo tocco riparte da zero: il trascinamento precedente non conta più
    (window as any).__dsUsed = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const t = e.target as HTMLElement;
    if (t.closest(SKIP)) return;
    // su tablet e PC: solo le file che scorrono di lato (statistiche, allenatori…); su e giù si usa la rotellina
    const xOnly = window.innerWidth >= 700;
    if (xOnly && !t.closest('[data-hscroll]')) return;
    down = { x: e.clientX, y: e.clientY, t, xOnly };
    (window as any).__dsUsed = false;
    drag = null;
  }, true);

  document.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!drag) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) < 6) return;
      const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (down.xOnly && axis !== 'x') { down = null; return; }
      const el = scrollerFor(down.t, axis);
      // un elemento che segue già il dito (cursori, foto) ha la precedenza, a meno che non sia lui a contenere
      // la lista da scorrere (le pagine e le schede: se sotto il mouse non c'è niente da scorrere, cambiano pagina)
      const pan = down.t.closest('[data-pan]');
      if (!el || (pan && !pan.contains(el))) { down = null; return; }
      (window as any).__dsUsed = true;
      drag = { el, axis, last: axis === 'y' ? e.clientY : e.clientX, v: 0, ts: performance.now() };
      document.body.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';
    }
    const p = drag.axis === 'y' ? e.clientY : e.clientX;
    const d = drag.last - p;
    const now = performance.now();
    if (drag.axis === 'y') drag.el.scrollTop += d; else drag.el.scrollLeft += d;
    drag.v = 0.8 * (d / Math.max(1, now - drag.ts)) + 0.2 * drag.v;
    drag.last = p;
    drag.ts = now;
    e.preventDefault();
  }, true);

  const end = () => {
    const d = drag;
    down = null;
    drag = null;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    if (!d) return;
    // il rilascio dopo un trascinamento non è un clic
    const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, true), 50);
    // inerzia
    let v = performance.now() - d.ts > 80 ? 0 : d.v * 16;
    const step = () => {
      if (Math.abs(v) < 0.4) return;
      if (d.axis === 'y') d.el.scrollTop += v; else d.el.scrollLeft += v;
      v *= 0.94;
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  };
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);
  // la rotellina ferma l'inerzia
  document.addEventListener('wheel', stopAnim, { passive: true, capture: true });
}
