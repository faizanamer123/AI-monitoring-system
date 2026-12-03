/**
 * The detection cursor (web/meta/COMPETITION.md, signature 3). Fine pointers only, never under
 * reduced motion; the native cursor stays. Four corner brackets follow the pointer softly, the way
 * the tracker's box follows a person, and lock onto links and buttons with a small label in the
 * monitor's words. Everything is pointer-events: none (it never takes a click) and the label sits
 * outside the thing it names (it never covers it). Labels: `data-cursor` on an element wins;
 * otherwise the kind of thing it is ("link", "button", "tab", …). Links inside running text get the
 * brackets without a label.
 */
const TARGETS = 'a[href], button:not([disabled]), [role="button"], [role="tab"], summary, label[for], select, [data-cursor]';
const IDLE = 13; // half the bracket box around the bare pointer, px
const PAD = 6; // space between a locked target and its brackets, px
const ARM = 10; // bracket arm length, px (matches .dc-box i in global.css)

export function startCursor() {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || still.matches) return;

  const box = document.createElement('div');
  box.className = 'dc-box';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<i></i><i></i><i></i><i></i>';
  const label = document.createElement('div');
  label.className = 'dc-label';
  label.setAttribute('aria-hidden', 'true');
  document.body.append(box, label);
  const corners = [...box.children] as HTMLElement[];
  const root = document.documentElement;
  root.classList.add('dc-off'); // hidden until the pointer moves

  let px = -100, py = -100; // pointer
  // the drawn box (x1, y1, x2, y2), eased toward the target box each frame
  const cur = [px - IDLE, py - IDLE, px + IDLE, py + IDLE];
  let target: Element | null = null;
  let raf = 0;
  let labelText = '';

  const name = (el: Element) => {
    const own = el.getAttribute('data-cursor');
    if (own !== null) return own;
    // a link in running text: brackets, no label (the label would sit on the line above)
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p, li, td, dd')) return '';
    if (el.getAttribute('role') === 'tab') return 'tab';
    if (el.tagName === 'SUMMARY') return 'open';
    if (el.tagName === 'SELECT') return 'choose';
    if (el.tagName === 'A') {
      const href = el.getAttribute('href') ?? '';
      if (/^https?:/.test(href) && !href.startsWith(location.origin)) return 'link ↗';
      return 'link';
    }
    return 'button';
  };

  const want = (): number[] => {
    if (target) {
      const r = target.getBoundingClientRect();
      // too large to frame (a whole card or canvas): fall back to the pointer box
      if (r.width * r.height < innerWidth * innerHeight * 0.25 && r.width > 0) {
        return [r.left - PAD, r.top - PAD, r.right + PAD, r.bottom + PAD];
      }
    }
    return [px - IDLE, py - IDLE, px + IDLE, py + IDLE];
  };

  const frame = () => {
    raf = 0;
    const t = want();
    const k = target ? 0.3 : 0.24;
    let moving = false;
    for (let i = 0; i < 4; i++) {
      const d = t[i] - cur[i];
      if (Math.abs(d) > 0.15) { cur[i] += d * k; moving = true; } else cur[i] = t[i];
    }
    const [x1, y1, x2, y2] = cur;
    corners[0].style.transform = `translate3d(${x1}px, ${y1}px, 0)`;
    corners[1].style.transform = `translate3d(${x2 - ARM}px, ${y1}px, 0)`;
    corners[2].style.transform = `translate3d(${x1}px, ${y2 - ARM}px, 0)`;
    corners[3].style.transform = `translate3d(${x2 - ARM}px, ${y2 - ARM}px, 0)`;
    if (labelText) {
      // above the box's top-left corner, kept on screen
      const lw = label.offsetWidth;
      const lx = Math.min(Math.max(4, x1), innerWidth - lw - 4);
      const ly = y1 - 24 < 4 ? y2 + 6 : y1 - 24;
      label.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
    }
    if (moving || target) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const lock = (el: Element | null) => {
    if (el === target) return;
    target = el;
    labelText = el ? name(el) : '';
    label.textContent = labelText;
    label.classList.toggle('is-on', !!labelText);
    // a button or a .lock-on element draws its own tracker corners: hide ours, keep the label
    box.style.opacity = el?.closest('.lock-on, .btn') ? '0' : '';
    kick();
  };

  // the brackets follow a moving pointer; once it rests for IDLE_MS they fade until it moves again
  const IDLE_MS = 2400;
  let idleT = 0;
  const wake = () => {
    root.classList.remove('dc-idle');
    clearTimeout(idleT);
    idleT = window.setTimeout(() => root.classList.add('dc-idle'), IDLE_MS);
  };

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') { root.classList.add('dc-off'); return; }
    wake();
    px = e.clientX; py = e.clientY;
    if (root.classList.contains('dc-off')) {
      // first move: start where the pointer is, not from the corner of the screen
      root.classList.remove('dc-off');
      cur[0] = px - IDLE; cur[1] = py - IDLE; cur[2] = px + IDLE; cur[3] = py + IDLE;
    }
    const el = (e.target as Element | null)?.closest?.(TARGETS) ?? null;
    lock(el && !el.closest('.dc-box, .dc-label') ? el : null);
    kick();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { root.classList.add('dc-off'); lock(null); });
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') root.classList.add('dc-off'); }, { passive: true });
  addEventListener('blur', () => root.classList.add('dc-off'));
  // a locked target moves with the page
  addEventListener('scroll', () => { if (target) kick(); }, { passive: true });
}

/**
 * Magnetic primary buttons: the pill leans toward the pointer by at most 6 px (COMPETITION.md, Craft
 * details). Uses the `translate` property, so a component's own `transform` is left alone.
 */
export function startMagnets() {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches || still.matches) return;
  const MAX = 6;
  document.querySelectorAll<HTMLElement>('.btn-cta, [data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      const dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * MAX;
      const dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * MAX * 0.6;
      el.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
    });
    el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  });
}
