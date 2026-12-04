/**
 * Lock-on arrivals for the proof sections (meta/COMPETITION.md, "Motion"). Everything RESTS in its
 * final state: without JavaScript, under reduced motion, in a full-page capture, and before the
 * reader has scrolled. An arrival plays once, when the reader has scrolled and 30% of the element
 * is on screen (or as much of it as the screen can hold), so a bar, a figure or a line of type is
 * only ever unfinished while someone watches it finish. All the motion itself is CSS keyed on
 * [data-play]: transforms, opacity and clip-path, no per-frame script.
 */

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let scrolled = false;
addEventListener('scroll', () => { scrolled = true; }, { passive: true, once: true });

/** Run `play` once, when `at` of `el` (default 30%) is in view after the reader has scrolled. */
export function onArrive(el: Element, play: (el: HTMLElement) => void, at = 0.3) {
  if (reduced() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      // in view before any scroll (a deep link, a capture): leave it as it is
      if (!e.isIntersecting || !scrolled) continue;
      // a block taller than the screen can never be 30% in view: then most of the screen will do
      const need = Math.min(at, (0.85 * innerHeight) / Math.max(1, e.boundingClientRect.height));
      if (e.intersectionRatio < need) continue;
      io.unobserve(e.target);
      play(e.target as HTMLElement);
    }
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8] });
  io.observe(el);
}

/** Mark an element as arriving: CSS keyed on [data-play] runs its keyframes once. */
export const play = (el: HTMLElement) => { el.dataset.play = ''; };

/** A soft pull towards the pointer on primary buttons (≤ 6 px); fine pointers only, never under reduced motion. */
export function magnetic(el: HTMLElement, max = 6) {
  if (reduced() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * 2;
    el.style.translate = `${(dx * max).toFixed(1)}px ${(dy * max * 0.6).toFixed(1)}px`;
  });
  el.addEventListener('pointerleave', () => { el.style.translate = ''; });
}
