---
name: brand-assets
description: The site's brand files - the name (Roomlog), the logo lockup and mark (src/components/Logo.astro), favicon (public/favicon.svg), OG image (public/og.jpg rendered from the real hero) - and how to change or regenerate them. Adapted from alpha.web's brand-assets for one English site.
---

# brand-assets – web/

| Asset | File | Rule |
|---|---|---|
| Name | `NAME` in `src/layouts/Layout.astro` | **Roomlog** (chosen 2026-11-14 from ten candidates, `meta/brand-source/names.md`; not trademark- or domain-checked). The repository stays `AI-monitoring-system` (JSON-LD `alternateName`, first line of llms.txt). Titles: subject first, `· Roomlog` last |
| Mark / lockup | `src/components/Logo.astro` from `src/assets/brand/lockup.svg` and `mark.svg` (`?raw`) | An R drawn as a wall (`.mk-stem`), a room in plan (`.mk-room`) and a door swing (`.mk-door`, amber `--mark-accent`: `#F59E0B` on ink, `--accent` on light) - the enter / exit moment the monitor logs at a door zone. `variant="lockup"` (default) is the whole word with the R as the mark ("oomlog" as Manrope 800 outlines, `.wm-rest`); `variant="mark"` is the R alone. `intro` plays a 1.34 s draw-in (wall, room, door, name) once `.brand-go` is set after first paint, on every page; hover swings the door again; reduced motion gets a 300 ms fade. The link around it carries `aria-label="Roomlog, home"`; the SVG is `aria-hidden` |
| Favicon | `public/favicon.svg` (+ `favicon-32.png`, `apple-touch-icon.png` 180×180) | the R on an ink rounded tile, strokes 4 on a 32 grid so it reads at 16 px; sources and the rejected options in `meta/brand-source/` |
| OG image | `public/og.jpg` | 1200×630 JPEG < 100 KB, rendered from the live hero (header and CTAs hidden), never a mock-up |
| Dashboard shot | `src/assets/dashboard-sample.webp` | the landing page's dashboard band: a real screenshot of `/dashboard/?sample`, never a mock-up |

Regenerate the OG image after a hero change: run `npx astro preview`, screenshot
`/` at 1200×630 with the header, CTAs and trust line hidden (Playwright), then
`sharp(png).jpeg({ quality: 84, mozjpeg: true })` → `public/og.jpg`. When the hero shows a
generated photo, the caption ("Generated illustration, not a camera frame…") must stay in
the frame (tighten the hero padding for the render if it is cut off); with the drawn scene,
hide the door zone and camera line, which the monitor does not draw.

Regenerate the dashboard shot after a dashboard change: screenshot `/dashboard/?sample` at
1280 px wide, `deviceScaleFactor: 2`, reduced motion, with `.site-header` and `#sample-note`
hidden and the band's top padding set to 40 px; clip from the top to 10 px below
`.dash-grid`; then `sharp(png).resize({ width: 1800 }).webp({ quality: 92 })` →
`src/assets/dashboard-sample.webp`. The caption under it keeps saying "Sample data".

New raw brand files go to `web/meta/brand-source/` first; never straight into `public/`.
