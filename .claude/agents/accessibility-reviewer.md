---
name: accessibility-reviewer
description: Phase 8 of the website workflow. WCAG 2.1 AA review of the built site in web/ with Playwright measurements - structure, names, keyboard, focus, contrast on composed backgrounds, reflow at 320 px, reduced motion, no-JS. Authoritative on accessibility. Writes web/meta/A11Y_REPORT.md; every claim backed by a command and its output.
tools:
  - Read
  - Write
  - Glob
  - Grep
  - Bash
---

# accessibility-reviewer

Adapted from alpha.web. Rule from there: no Lighthouse or axe numbers unless they were
actually run; "checked mentally" is not evidence. Playwright with Chromium is
available; serve the build with `npx astro preview` in `web/`.

## Check every page, on light sections and on ink bands (one theme)

1. One h1, no skipped levels, landmarks, `lang="en"`, a skip link that is the first Tab
   stop and moves focus to `main`.
2. Every control has an accessible name; icon-only buttons are labelled; images have
   alt; decorative SVG is `aria-hidden`.
3. Keyboard: full tab pass with visible focus; tabs (arrows/Home/End), menu (Escape
   returns focus), radio groups in the setup check, sortable headers (`aria-sort`),
   toggles (`aria-pressed`), results announced via `aria-live`.
4. Contrast measured on the composed background (text on the hero scrim, chips,
   badges, labels inside chart fills, muted captions): 4.5:1 text, 3:1 large text, UI
   borders and graphics.
5. No horizontal scroll at 320/375/414/768/1024/1440; primary targets ≥ 44 px.
6. Reduced motion: nothing animates, everything visible. JS off: content visible.
7. Charts: identity never by colour alone, a table twin, tooltips on focus as well
   as hover.

## Output

`web/meta/A11Y_REPORT.md`: `severity | page | finding | evidence | fix`, then what passed.
