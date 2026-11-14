---
name: refine
description: Raise a page of web/ to the craft level of the alpha.web reference sites with the design-refiner agent (separate run)
---

Start `design-refiner`. Argument: optional page path (`/`, `/get-started/`,
`/dashboard/`); without one it runs over the landing page first.

It reads `meta/DESIGN.md`, `meta/SITE_STANDARDS.md`, `meta/FEEDBACK.md` and the
`section-catalog`, `impeccable` and `ui-ux-pro-max` skills, and delivers rebuilt
sections plus `meta/DESIGN_REFINE.md`. Tokens stay frozen.
