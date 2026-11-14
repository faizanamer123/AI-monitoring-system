# Roomlog intro (v2)

**The wall rises, the room is drawn, the door swings, the name arrives.** It takes 1.34 s and
starts only once the page has painted (`.brand-go` on `<html>`). It changes only
`stroke-dashoffset`, `opacity` and `transform`. Nothing else on the page waits for it.

- Frames: `animation-frames.png` (140 / 380 / 640 / 900 / 1340 ms, plus the end state on a
  light header).
- Live preview: open `animation-demo.html`, then press Replay or hover the logo.

## Why v1 seemed missing on refresh, and what v2 changes

1. **It ran before first paint.** v1 started in CSS at parse time and lasted 900 ms. On a
   heavy page the first paint came after it had finished. v2 waits for `.brand-go`, which
   Layout.astro already sets (DOMContentLoaded + 2 animation frames, with a 1500 ms safety
   timer and a bfcache replay on `pageshow`). The animations run after a paint, so they can
   be seen.
2. **It was short and small.** v2 runs 1.34 s in four visible stages, on the whole word,
   not only a 30 px icon.
3. **Two things that still make it "not appear", by design:**
   - The dashboard has no intro. DESIGN.md says "Dashboard: state motion only, no
     page-load choreography". If the user wants it there too, pass `intro` on the
     dashboard as well. That is the user's call.
   - **macOS System Settings › Accessibility › Display › Reduce motion** (or the Windows or
     iOS equivalent) sets `prefers-reduced-motion: reduce`. Then the logo only fades in for
     300 ms. If the user has this on, they will never see the drawing. Check this first
     when they report it.

## Timeline

| Stage | Element (class) | Property | Delay | Duration | Easing |
|---|---|---|---|---|---|
| The wall rises (bottom → top) | `.mk-stem` | stroke-dashoffset 1 → 0, opacity 0 → 1 in the first 4 % | 0 | 420 ms | `cubic-bezier(.5,0,.2,1)` |
| The room is drawn (clockwise from the wall) | `.mk-room` | same | 180 ms | 540 ms | same |
| The door swings (amber) | `.mk-door` | same | 560 ms | 560 ms | `--ease-out-expo` |
| The name arrives ("oomlog") | `.wm-rest` | opacity 0 → 1, translateX(-4px) → 0 | 640 ms | 700 ms | `--ease-out-expo` |
| **Done** | | | | | **1340 ms** |

- **No bare P.** The door starts swinging before the room closes, and the name arrives
  after that. A first draft read "Poomlog" at 700 ms; this order fixes it.
- **Hover replay (optional, hover devices only):** the door swings again, `mk-swing`
  620 ms. The intro stays first in the animation list with the same name, so the browser
  does not restart it. The replay is added after it and removed on leave.
- **Reduced motion:** no drawing and no transforms. The whole logo fades in
  (`opacity` 0 → 1, 300 ms) on `.brand-go`.
- **Fails safe:**
  - Without JS there is no `.js` class, so the logo is never hidden and simply shows.
  - If `.brand-go` never comes, the Layout's 1500 ms timer sets it.
  - The `.js` pre-state hides only the logo, never content.

**Measured in Chromium (Playwright, `frames.cjs`):**
- The latest `endTime` is 1340 ms.
- On hover, the door's animations are `mk-draw@1120` (finished, not restarted) plus
  `mk-swing@117`. After leave, only `mk-draw@1120: finished` remains.
- With `reducedMotion: 'reduce'` the only animations are two opacity transitions, and
  `stroke-dasharray` computes to `none`.

## Code

### Files

Copy `lockup.svg` and `mark.svg` to `web/src/assets/brand/`, `favicon.svg`, `favicon-32.png` and
`apple-touch-icon.png` to `web/public/`. (Raw brand sources go to `web/meta/brand-source/`
first, per the brand-assets skill.)

### `src/components/Logo.astro`

```astro
---
/** Roomlog logo. The R is a wall (stem), a room in plan (bowl) and a door swing (amber leg,
 *  the enter / exit moment). `variant="lockup"` is the whole word with the R drawn as the mark;
 *  `variant="mark"` is the R alone. `intro` plays the 1.34 s draw-in once `.brand-go` is set. */
import lockupRaw from '../assets/brand/lockup.svg?raw';
import markRaw from '../assets/brand/mark.svg?raw';

interface Props { intro?: boolean; variant?: 'lockup' | 'mark' }
const { intro = false, variant = 'lockup' } = Astro.props;

const raw = variant === 'lockup' ? lockupRaw : markRaw;
const cls = ['mark', `mark--${variant}`, intro && 'mark--intro'].filter(Boolean).join(' ');
const html = raw
  .replace(/\s(role|aria-label|aria-hidden|focusable|width|height)="[^"]*"/g, '')
  .replace('<svg ', `<svg class="${cls}" aria-hidden="true" focusable="false" `);
---
<Fragment set:html={html} />
```

### `src/layouts/Layout.astro`

```astro
<!-- header: the word is in the SVG, the link carries the name -->
<a class="brand" href={url()} aria-label="Roomlog, home"><Logo intro /></a>

<!-- footer: same lockup, no intro -->
<a class="brand" href={url()} aria-label="Roomlog, home"><Logo /></a>

<!-- head -->
<link rel="icon" href={url('favicon.svg')} type="image/svg+xml" />
<link rel="icon" href={url('favicon-32.png')} sizes="32x32" type="image/png" />
<link rel="apple-touch-icon" href={url('apple-touch-icon.png')} />
```

Remove the `<span class="brand-name">ai-monitoring</span>` elements and the
`.site-header .brand-name { display: none }` rule under 420 px. At 105×29 px the lockup is
narrower than v1's mark plus name, so it can stay visible at 320 px.

The existing `brand-go` script in `<head>` can stay as it is. If you prefer the coordinator's
"after load" timing, swap `DOMContentLoaded` for `load` and keep the 1500 ms timer, so a
slow image cannot hold the logo back.

### `src/styles/global.css`: replace the v1 "brand mark" block

```css
/* ------------------------------------------------------------------ brand mark (Roomlog) */

.brand .mark--lockup { height: 29px; width: auto; display: block; }
.brand .mark--mark { width: 30px; height: 30px; display: block; }

/* the door swing: amber on ink, the AA accent on light (amber on white is only 2.1:1) */
.brand { --mark-accent: var(--accent); }
.site-header[data-tone='ink']:not(.is-scrolled) .brand,
.on-ink .brand, .site-footer .brand { --mark-accent: #F59E0B; }

/* intro: the wall rises, the room is drawn, the door swings, the name arrives (1.34 s).
   Started by `.brand-go` on <html> once the page has painted (Layout.astro). */
.mark { --mk-draw-ease: cubic-bezier(.5, 0, .2, 1); --mk-out: var(--ease-out-expo); }

@media (prefers-reduced-motion: no-preference) {
  /* before .brand-go: hidden only when JS is there to start it (no JS = static logo) */
  .js .mark--intro :is(.mk-stem, .mk-room, .mk-door) { stroke-dasharray: 1 1; stroke-dashoffset: 1; opacity: 0; }
  .js .mark--intro .wm-rest { opacity: 0; }

  .brand-go .mark--intro :is(.mk-stem, .mk-room, .mk-door) { stroke-dasharray: 1 1; }
  .brand-go .mark--intro .mk-stem { animation: mk-draw 420ms var(--mk-draw-ease) 0ms both; }
  .brand-go .mark--intro .mk-room { animation: mk-draw 540ms var(--mk-draw-ease) 180ms both; }
  .brand-go .mark--intro .mk-door { animation: mk-draw 560ms var(--mk-out) 560ms both; }
  .brand-go .mark--intro .wm-rest { animation: mk-name 700ms var(--mk-out) 640ms both; }
}

/* optional: hovering the logo swings the door again (the intro is not restarted) */
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .brand:hover .mark .mk-door { stroke-dasharray: 1 1; animation: mk-swing 620ms var(--mk-out) both; }
  .brand-go .brand:hover .mark--intro .mk-door {
    animation: mk-draw 560ms var(--mk-out) 560ms both, mk-swing 620ms var(--mk-out) both;
  }
}

/* reduced motion: a short fade of the whole logo, no drawing */
@media (prefers-reduced-motion: reduce) {
  .js .mark--intro { opacity: 0; }
  .brand-go .mark--intro { opacity: 1; transition: opacity 300ms ease-out; }
}

@keyframes mk-draw {
  from { stroke-dashoffset: 1; opacity: 0; } /* opacity hides the cap dot a 0-length dash can leave */
  4%   { opacity: 1; }
  to   { stroke-dashoffset: 0; opacity: 1; }
}
@keyframes mk-swing {
  from { stroke-dashoffset: 1; }
  to   { stroke-dashoffset: 0; }
}
@keyframes mk-name {
  from { opacity: 0; transform: translateX(-4px); }
  to   { opacity: 1; transform: none; }
}
```

**Token note:** `--mk-draw-ease` is a logo-only curve. The drawing reads calmer with a
gentle in-out than with expo-out, which finishes most of each stroke in the first 30 %.
Everything that moves into place (the door, the name) uses the site token
`--ease-out-expo`. If DESIGN.md's frozen motion tokens must not gain a curve, set
`--mk-draw-ease: var(--ease-out-expo)`. The stages still read, only snappier.

## Verify after implementing

1. Hard-refresh `/`: the stages are visible after the page appears, and done in about 1.3 s.
2. Hover the logo: only the amber door swings again.
3. DevTools › Rendering › emulate `prefers-reduced-motion: reduce`, reload: a 300 ms fade only.
4. Disable JavaScript: the logo is fully drawn at once.
5. `npm run build && npm run gate`.
