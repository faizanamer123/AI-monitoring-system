/**
 * One passive, rAF-throttled scroll handler for the whole page (web/meta/COMPETITION.md, Motion).
 * Every scroll-linked piece (the header, the hero story) registers a callback here instead of adding
 * its own listener; each frame runs all of them once with the current scroll position. Callbacks
 * only write CSS custom properties or classes: CSS does the rest.
 */
type Frame = (y: number, vh: number) => void;

const frames = new Set<Frame>();
let queued = false;
let bound = false;

function run() {
  queued = false;
  const y = scrollY;
  const vh = innerHeight;
  for (const f of frames) f(y, vh);
}

/** Ask for one more frame (after a resize, a font load or a layout change). */
export function requestFrame() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(run);
}

/** Run `fn` on every scrolled frame (and once now). Returns a function that removes it. */
export function onFrame(fn: Frame) {
  frames.add(fn);
  if (!bound) {
    bound = true;
    addEventListener('scroll', requestFrame, { passive: true });
    addEventListener('resize', requestFrame, { passive: true });
  }
  requestFrame();
  return () => frames.delete(fn);
}
