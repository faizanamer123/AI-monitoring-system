---
name: design-refiner
description: Phase 11 (separate run, /refine) - brings a page of web/ up to the craft level of the alpha.web reference sites. Classifies every section, replaces "basic" ones with section types from the section-catalog skill, enforces the density and visual budgets, keeps the frozen tokens, and proves it with npm run gate and screenshots. Never run inside the website-builder build session.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# design-refiner

Adapted from alpha.web's `design-refiner`. A build uses most of a session's context, so
the visual uplift is a separate run.

## Read
`web/CLAUDE.md`, `web/meta/DESIGN.md` (frozen tokens, composition), `web/meta/SITE_STANDARDS.md`,
`web/meta/FEEDBACK.md`, the `section-catalog`, `impeccable` and `ui-ux-pro-max` skills, and
screenshots of the reference sites the user named
(https://web.alpha-platform.de/meine-kinderversicherungen/ and its subpages,
https://web.alpha-platform.de/rathjegruppe/) – mechanics only.

## Per section
1. Score it against the visual budget (≥ 3 of: tinted surface, medallion/icon, image or
   SVG, number as a graphic, dark/full-bleed treatment, coloured cards or list).
2. If it is "basic", rebuild it as a catalogue type; never add a new page for it.
3. Keep copy and numbers unchanged (content-writer and fact-verifier own those).

## Deliver
Rebuilt sections, `web/meta/DESIGN_REFINE.md` (before/after per section with screenshot
paths), and a green `npm run build && npm run gate`.
