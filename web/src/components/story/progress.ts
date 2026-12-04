/**
 * One passive, rAF-throttled scroll handler for the story sections (meta/COMPETITION.md, Motion):
 * every element handed to `track()` gets `--p` (0..1), how far it has travelled through the
 * viewport, and CSS works out the rest. Callers do not call it under reduced motion, so `--p`
 * keeps its finished value (CSS default 1) and every line stays drawn.
 */
type Fn = (p: number, el: HTMLElement) => void;
interface Item { el: HTMLElement; start: number; end: number; fn?: Fn; prop: string | null; last: number }

const items: Item[] = [];
let queued = false;
let bound = false;

function measure() {
  queued = false;
  const vh = innerHeight;
  for (const it of items) {
    const r = it.el.getBoundingClientRect();
    // 0 when the element's top reaches `start` of the viewport height, 1 when its bottom reaches `end`
    const from = vh * it.start;
    const to = vh * it.end;
    const p = Math.min(1, Math.max(0, (from - r.top) / Math.max(1, r.height + from - to)));
    if (Math.abs(p - it.last) > 0.0005) {
      it.last = p;
      if (it.prop) it.el.style.setProperty(it.prop, p.toFixed(4));
      it.fn?.(p, it.el);
    }
  }
}

const queue = () => { if (!queued) { queued = true; requestAnimationFrame(measure); } };

/** `prop`: the custom property to set on the element (default --p; null sets none and leaves it to `fn`) */
export function track(el: HTMLElement, opts: { start?: number; end?: number; fn?: Fn; prop?: string | null } = {}) {
  items.push({ el, start: opts.start ?? 0.9, end: opts.end ?? 0.5, fn: opts.fn, prop: opts.prop === undefined ? '--p' : opts.prop, last: -1 });
  if (!bound) {
    bound = true;
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
  }
  queue();
}

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
