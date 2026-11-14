---
target: web/ landing, get-started, dashboard
total_score: 28
p0_count: 1
p1_count: 1
timestamp: 2026-11-13T13-35-22Z
slug: src-pages-index-astro
---
# Critique: web/ (landing /, /get-started/, /dashboard/), 2026-11-13

## AI-slop verdict
Mostly passes. Distinctive: COCO-17 skeleton art, the kept / never-kept morning timeline,
"Not scored yet" chips, "The catch" beside every chart, the real EgoHands photo, the hero
caption admitting what the monitor does not draw. Tells: a second-order "terminal-native
dev tool" hero; a hero-metric KPI band; icon medallions in ~6 places; identical card
grids at the ending; numbered capability tabs that are not a sequence; dark-theme sky
blues in the "cyan neon on dark" band (detector).

## Heuristics (Nielsen, 0–4): 28/40
Status 3 · Real world 2 (F1 undefined, jargon) · Control 2 (mobile auto-scroll, Start over wipes) ·
Consistency 3 · Error prevention 3 · Recognition 3 · Flexibility 3 · Minimalist 3 ·
Error recovery 3 · Help 3.

## Detector (assessment B)
10 CLI findings, 9 false positives (flags as em-dashes, CSS chevrons/triangles, timestamps
as markers); 1 real (capability tab numbers). In-page: cyan-on-dark palette (real), 3 line
lengths > 85ch (real), icon-tile stacks (real), thin border + wide shadow on dark nav
(real), type-scale drift (real). No overflow at 390px. Contrast failures only in
aria-hidden hero SVG tags.

## Priority issues
- P0 Landing auto-scrolls to the capabilities on load at ≤960px (selector scrollIntoView on init).
- P1 F1 never defined; KPI band is a hero-metric template with an ink-filled "best" number.
- P2 Template card grids at the ending (how the check decides, two ways in, troubleshooting cards, medallion rows).
- P2 Setup-check result list unstyled (scoped styles miss JS nodes); command not carried to stage 3; answers lost on refresh; Start over wipes all.
- P2 Mobile: ~170px sticky chrome on the dashboard; privacy table hides "Images?" at 390px.

## Persona red flags
Casey (mobile): P0, 18-screen page, sticky chrome. Jordan (first-timer): F1, dataset names,
two "dashboard" CTAs with different outcomes. Riley: unstyled result, refresh loses answers,
CSV error lacks the fix. Alex: marketing nav on the dashboard, legend far from camera B.

## Minor
Off-token navy gradient in 3 components; error red not a token; dark theme flattens band
rhythm; Get started "Build your command" icon before label; hero lead 5 lines; dashboard
CTA identical on the dashboard; empty-state command without Copy.

## Questions
Should the morning timeline be the first screen? Who is the KPI band for? Should the
dashboard wear the marketing nav? Would ending on a real artefact be stronger?
