---
name: astro-mobile-first
description: Mobile-first rules for web/ - touch targets, no fixed bottom bars, menu behaviour, reflow at 320px, hero mobile flip, tables and terminals that scroll inside named regions, progressive enhancement. Adapted from alpha.web's astro-mobile-first for an English technical site.
---

# astro-mobile-first – web/

Design and test at 390 px first, then widen.

- **Targets** ≥ 44 px for primary controls (buttons, nav, menu items, chips, sort
  headers where possible), ≥ 8 px apart. Footer and inline text links may be smaller.
- **No floating or sticky CTA** over the content (alpha.web K1). The header is fixed;
  `scroll-padding-top` keeps anchors clear of it.
- **Menu**: a disclosure (`aria-expanded`, Escape and focus-out close it, focus returns
  to the button). Without JavaScript the links show instead and the button hides.
- **Reflow**: no horizontal page scroll at 320 px. Wide things scroll **inside**
  focusable, named regions (`tabindex="0" role="region" aria-label`): tables, terminals.
- **Hero**: ≤ 768 px flips to a vertical vignette; the camera HUD hides; text sits at the
  bottom. Subpage motifs stack under the copy.
- **Grids** collapse 3 → 2 → 1; the capability selector's vertical tab list becomes a horizontal scroller.
- **Type** never under 12 px; inline code never wraps mid-flag (`white-space: nowrap`).
- **Progressive enhancement**: content visible without JS (`.js-fade` contract), tabs
  show all panels without JS, the setup check explains itself in `<noscript>`.

Verify with Playwright screenshots at 320, 390, 768 and 1440, light and dark.
