---
name: section-catalog
description: House visual system, section types and page recipes for the AI Monitoring System website in web/. Adapted from alpha.web's section-catalog (§0 house system, §0.14 backgrounds, §0.15 hero doctrine, §0.17 treatment table, signature sections) for an English technical site. Use when planning (design-director) or building (astro-architect) any page or section, and when judging whether a page reads as "basic".
---

# Section catalog – web/

The vocabulary the `design-director` picks from and the `astro-architect` builds with.
Mechanics come from alpha.web's reference sites (meine-kinderversicherungen,
rathjegruppe, dienstunfaehig-beamte, jugend-versichert-hamburg, zahnversicherung-kiel);
colours, fonts and images never do.

## §0 House visual system (baseline, not optional)

**§0.1 Formula.** Deep trust colour (`--primary`) + ONE warm accent (`--accent`, moments
only, ≈ 5% of the surface) + green action (`--cta`); off-white canvas (`--bg`, never
`#FFFFFF`; white only on cards); one theme, contrast from ink bands against white; Manrope
800 headings over Manrope body, Fira Code for code only; fluid clamp type; `tabular-nums` only in tables and axes; tinted soft
shadows; images that show the headline; directed, reduced-motion-safe motion; a
signature section and at least one full-bleed coloured band per page.

**§0.2 Colour roles.** Neutrals on one hue. Status colours never double as series
colours. Chart colours follow the dataviz validator (DESIGN.md).

**§0.3 Type.** h1 `clamp(2.125rem, 1.2rem + 3.6vw, 3.5rem)/1.08`, h2
`clamp(1.625rem, 1.2rem + 1.8vw, 2.375rem)/1.15`, h3 1.25rem, body 1.0625rem/1.65.
`text-wrap: balance` on headings, `pretty` on paragraphs. Never under 12px.

**§0.4 Depth.** One hairline border **or** one tinted shadow per surface. Radius 16px
cards, pill buttons. Hover: lift 2–3px + `--shadow-lift`, or `filter: brightness(1.06)`.

**§0.5 Medallions.** 44px, 12px radius, `color-mix(primary 12%, surface)`, one-colour icon.
Not above every heading (impeccable ban).

**§0.6 Motion.** `.reveal` under `html.js-fade` + 2 s fallback; stagger `calc(var(--i) * 70ms)`;
600ms `--ease-out-expo`. Derive motion from content: skeletons draw, bars grow (scaleX),
steps advance, timelines draw. Transform and opacity only. All off under
`prefers-reduced-motion`. Nothing loops past 5 s without a stop control.

**§0.8 Spacing.** Section padding `clamp(4rem, 2.8rem + 4.5vw, 6.5rem)`; container 1180px;
gutter `clamp(1rem, 0.6rem + 1.6vw, 2rem)`; prose ≤ 66ch; targets ≥ 44px.

**§0.9 Every page has** ≥ 1 full-bleed coloured band (the hero counts on subpages), ≥ 1
image-rich section, one signature section, data shown visually.

**§0.11 Banned data graphics.** Bars without an axis or scale; hatched fills; two
denominators in one view; a graphic that only repeats the number beside it.

**§0.12 Hero.** No split panel with a framed photo next to the text column, unless it is
a product shot (the subpage `PageHero` motif is a product illustration, framed on
purpose). Above the fold: ≤ 4 groups (crumbs/eyebrow, h1, lead, CTA pair) + trust line.

**§0.14 Backgrounds.** Section `position:relative; isolation:isolate; overflow:hidden`;
decor in `.section__bg` (`aria-hidden`, `z-index:-1`, `pointer-events:none`); layers:
optional wash, an SVG `<pattern>` in a `<rect>`, 1–3 blurred blobs. Alpha lives in the
fill colour, never `opacity`. Pattern ids unique per page.

| Element | On light | On dark |
|---|---|---|
| Dot pattern (r ≈ 0.8, 6px tile) | primary @ 0.06–0.09 | white @ 0.04 |
| Line grid (20–24px tile) | primary @ 0.05, stroke 0.6 | white @ 0.05, stroke 0.8–1 |
| Blob (blur 90px) | primary @ 0.08–0.10 | sky @ 0.16–0.20 |

Home: ≥ 4 sections with a layer, ≥ 2 real SVG patterns, never 6 treated in a row.

**§0.15 Hero form (home).** Full-bleed ink band, the animated camera view anchored right
(`xMaxYMid slice`), scrim from the left
`.96 → .92 (28%) → .70 (45%) → .35 (62%) → .12 (80%) → .10`; ≤ 768px a vertical vignette
`.62 → .72 → .86 → .92`. Height `min(100svh, 900px)`.

## Section types

| Type | Component | Use |
|---|---|---|
| Animated camera hero | `Hero` + `HeroScene` | landing only, captioned as an illustration |
| Subpage hero | `PageHero` (crumbs, h1 + accent line, lead, ≤ 2 CTAs, chips, `Motif`) | Get started |
| Day timeline (signature) | `DayTimeline` | landing: what is kept vs never kept |
| Capability selector | `CapabilitySelector` | landing: vertical tab list + detail panel (the reference hub's selector, in place) |
| Process steps with connector | `HowItWorks` | real sequences only (numbers allowed) |
| Tabbed evidence | `Results` + `BarChart` | landing; table twin per chart |
| Tool teaser | `DashboardTeaser` | build-time render from the sample generator |
| Photo split + icon rows | `Privacy` | landing; generated photo left, points right, the file table in a disclosure |
| Photo slots | `src/data/photos.ts` | hero, capability cards, privacy, Get started; SVG fallback while a photo is missing |
| Four-question check (signature) | `SetupCheck` | Get started, stage 2 |
| Terminal | `.term` in pages | commands; Copy button; focusable `pre` |
| Two-option CTA band | `CtaBand` (`tone="dark"` subpages, `light` landing) | always directly before the FAQ |
| FAQ | `Faq` + `faqSchema()` | always last |

## Page recipes (three pages; add one only if it does a job no page can)

- **Landing:** Hero (photo) → Day timeline → Capability selector (photo cards) → From frame
  to row → Measured → Dashboard band (ink, real screenshot) → Privacy (photo split) → light
  CTA band → FAQ.
- **Get started:** PageHero → Stage 1 → Setup check (stage 2) → Stages 3–4 →
  Troubleshooting → dark CTA → FAQ.
- **Dashboard:** product register; see DESIGN.md.

## "Too basic" checklist (from alpha.web client feedback)

A section reads as basic when it is heading + paragraph only (fewer than 3 of: tinted
surface, medallion/icon, illustration or image, number as a graphic, dark/full-bleed
treatment, coloured cards or list); when cards exceed 45 words or six per section; when
two neighbouring sections share a treatment; when the hero is static; when every section
fades up the same way; when a graphic repeats its own number; when buttons lack icons.
