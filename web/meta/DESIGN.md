# Design: Roomlog site (repository: AI-monitoring-system)

<!-- phase 2 output (design-director); tokens frozen -->

> **2026-12-02: competition redesign.** The landing page and the dashboard now follow
> [`COMPETITION.md`](COMPETITION.md) ("Rows, not recordings"), which wins wherever it differs from
> this file: display type, the ink and paper worlds, the CTA style, motion ("lock-on", content
> visible at rest) and section composition. The data colours, the ink text ramp and the spacing
> below still apply. The redesign's own tokens live in `src/styles/global.css`: `--ink-0`,
> `--paper`, `--paper-line`, `--font-display`, `--fs-hero`, `--fs-display`, `--fs-lead`,
> `--fs-body`, `--fs-small`, `--fs-label`, `--fs-mono`, `--container-wide`, `--section-y-xl`,
> `--ease-lock`, `--grain`, `--r` and `--r-pill`.

The landing page (`/`) and the event dashboard (`/dashboard/`). The process and rules
follow the alpha.web workflow: design-director → content → astro-architect → design craft → a11y / verify.
Tokens below are frozen; polish works inside them.

**Scene.** A developer or facilities researcher at a desk in daylight, reading what a
camera logged in a room: who was there, how long they sat, when they left. Second scene:
the same person with the monitor running on a laptop, watching the dashboard fill in live.
→ **One theme, no light/dark switch** (user, 2026-11-13: "use contrast of dark and white
like used in" the alpha.web reference sites). White and ice sections carry the reading;
deep ink bands carry the hero, the dashboard band, the photo band, the footer and the
dashboard's command band. The contrast between them is the design, not a mode.

## Style decision (ui-ux-pro-max decides, impeccable polishes)

`ui-ux-pro-max --design-system` was run for four queries; recorded in the research brief.

| Option | Source query | Verdict |
|---|---|---|
| **Data-Dense Dashboard** (WCAG AA) for `/dashboard/`, **Real-Time / Operations Landing** pattern for `/` | "analytics dashboard", "AI computer vision monitoring dashboard" | **Chosen.** The product *is* a log and a dashboard; the page should show data, not decoration. |
| Dark Mode (OLED) everywhere, slate + neon green `#22C55E` | "AI computer vision monitoring dashboard" | Rejected as default: impeccable's first-order test ("monitoring → dark navy + neon green") fails. Ink is used as bands against white instead, as on the reference sites. |
| Bento Grid Showcase | "security surveillance tech" | Rejected: surveillance framing is the opposite of the product's privacy stance, and a bento of identical cards is a listed anti-pattern. |
| AI-platform violet `#7C3AED` + cyan | domain lookup | Rejected: impeccable's detector flags violet/cyan as an AI tell. |

Colour strategy: **Restrained**. Security blue carries trust, ONE warm amber marks moments
(the thing the system detects), green is only for the primary action and "live".

## Colour tokens

One theme. Measured against the reference sites (rathjegruppe: slate-blue scale, white
cards on a near-white canvas, deep slate bands; meine-kinderversicherungen: petrol bands,
30px cards, pill buttons) and kept in this site's own security blue.

| Token | Value | Role |
|---|---|---|
| `--bg` | `#F5F8FB` | page canvas (never `#FFFFFF`) |
| `--bg-tint` | `#EDF2F7` | seam softener, calm zones, FAQ |
| `--surface` | `#FFFFFF` | cards, chart surfaces, the white Privacy section |
| `--surface-alt` | `#F0F4F8` | alternating bands, table heads |
| `--primary-tint` | `#E8F0F8` | the light CTA band |
| `--text` / `--text-2` / `--muted` | `#0F1F2B` / `#3C5265` / `#566A7C` | body, leads, captions and axes |
| `--border` / `--control` | `#D6E1EA` / `#7B8FA1` | hairlines / input borders (≥3:1) |
| `--primary` / `--primary-dark` | `#1D5F96` / `#154A76` | links, focus, charts; hover, the key-figure gradient |
| `--accent` / `--accent-text` | `#B45309` / `#92400E` | moments, peaks, exits ≈5%; amber text on amber tints |
| `--cta` / `--on-cta` | `#157A4B` / `#FFFFFF` | the primary action on light; `#22C55E` with `#0F172A` text on ink |
| `--ink` / `--ink-2` | `#0A1622` / `#10263A` | every dark band, as a 135–160° gradient |
| `--on-ink` / `--on-ink-2` / `--on-ink-muted` | `#E8F0F6` / `#A9BCCD` / `#8FA6BA` | text ramp on ink |
| `--ink-accent` | `#9CC9EC` | the light accent line, kickers and focus rings on ink |
| `--shadow-soft` / `--shadow-lift` | layered, ink-tinted | panels / raised cards (key figures, product shot) |

**Contrast, computed** (`npm run contrast -- "<fg>:<bg>:<ratio>"`, WCAG 2.x, 2026-11-13):

| Pair | Ratio | Need | |
|---|---|---|---|
| text · text-2 · muted / bg | 15.75 · 7.62 · 5.26 | 4.5 | PASS |
| muted / white · bg-tint · surface-alt · primary-tint | 5.60 · 4.97 · 5.07 · 4.87 | 4.5 | PASS |
| primary / bg · white; white / primary · primary-dark | 6.30 · 6.71; 6.71 · 9.24 | 4.5 | PASS |
| white / cta (light) · `#0F172A` / `#22C55E` (on ink) | 5.36 · 7.83 | 4.5 | PASS |
| accent / white (graphic) · accent-text / amber tint | 5.02 · 6.28 | 3 / 4.5 | PASS |
| control border / white | 3.34 | 3 | PASS |
| on-ink · on-ink-2 · on-ink-muted / ink | 15.84 · 9.35 · 7.24 | 4.5 | PASS |
| on-ink-2 · on-ink-muted / ink-2 | 7.91 · 6.12 | 4.5 | PASS |
| ink-accent / ink · ink-2 | 10.41 · 8.81 | 4.5 / 3 | PASS |
| key-figure sub text (white 86%) / primary-dark | 7.35 | 4.5 | PASS |
| sample note on ink · product-shot caption · sample tag | 13.38 · 8.75 · 8.49 | 4.5 | PASS |
| labels inside bars: black / sitting · white / working · near-black / standing | 4.76 · 5.77 · 6.99 | 4.5 | PASS |

## Chart palette (dataviz method)

Two categorical sets, each its own lane, validated with `validate_palette.js` against the
real chart surface (`#FFFFFF`; every chart sits on a white panel), adjacent pairs:

| Lane | Slots | Result |
|---|---|---|
| Posture: sitting · standing · walking | `#2a78d6 #1baf7a #eb6834` | ALL PASS; contrast WARN on aqua (2.82) |
| Activity: working · using phone · on a call | `#6250d6 #e87ba4 #eda100` | ALL PASS; contrast WARN on magenta, yellow |
| "Not readable" / "No activity" | `#B8C2CE` | neutral, never a hue |
| Single-series marks (people over time, time in view, heat strip, sparklines) | `--primary`, area/heat as its tints | one hue; sequential heat from 6% to 100% primary |
| Entries / exits | `--primary` above the line / `--accent` below | direction carries the meaning, colour repeats it |
| In conversation (2026-12-02) | `#3c5265` slate, drawn dotted (timelines) or as two rings (feed, log) | no seventh hue: against the six series every candidate failed a pair (red vs walking, teal vs standing and phone, green vs standing); a neutral dark series with its own mark shape instead |
| Live stage, on `#0A1622` | posture `#2a78d6 #1baf7a #eb6834` | ALL PASS all-pairs in dark mode, contrast ≥ 3:1 on the ink |

WARN relief, as the method requires: every chart has a legend, direct labels where they
fit, and a table view. Moments are **shapes** in ink (▶ enter, ◀ exit, ▼ sit down, ▲ stand
up), not colours. Status colours are reserved for the live connection badge.

## Typography

**2026-11-14 change (user: "it feels AI generated … refer zahnspange-versichert and
ukv-zahnzusatzversicherung"):** h1/h2 and the big figures are set in **Fraunces** (variable,
optical sizes, self-hosted from `@fontsource-variable/fraunces` 5.3.0, SIL OFL 1.1), weight 600,
−0.02 em, as the live reference sites set theirs. One phrase per heading may be italic Fraunces
over a hand-drawn amber stroke (`.hl`). Body, labels, buttons and dashboard panel titles stay in
Manrope; times, file names and table headers in Fira Code. The paragraph below describes the
earlier all-Manrope decision.

**Manrope** (variable 200–800) for everything, **Fira Code** for code only. Chosen with
`ui-ux-pro-max --domain typography` ("modern technical product, dashboard, data, calm") and
checked against both reference sites: rathjegruppe sets its display in Manrope 800,
meine-kinderversicherungen pairs Manrope with a rounded display face. Manrope is not on
impeccable's reflex-reject list (Inter, Plus Jakarta, Outfit, Space Grotesk, DM Sans, IBM
Plex). It replaced Fira Code headings + Fira Sans body on the user's request for a modern,
polished look; Fira Code stays where mono carries meaning (commands, file names, camera ids,
the brand word). Self-hosted via `@fontsource-variable`, no font CDN.

- `h1 clamp(2.375rem, 1.25rem + 4.2vw, 4.25rem)/1.03, 800, -0.035em` (hero
  `clamp(2.5rem, 1.3rem + 4.4vw, 4.5rem)`, a second line in `--ink-accent`);
  `h2 clamp(1.875rem, 1.25rem + 2.2vw, 3rem)/1.08, 780, -0.03em`; `h3 1.25rem/1.3, 700`;
  body `1.0625rem/1.65`; small `.875rem`. Never under 12px.
- Dashboard: key-figure values `clamp(2rem, 1.55rem + 1vw, 2.625rem)` 800, proportional
  digits (tabular "1" looks indented at that size); `tabular-nums` in tables, axes, feed times.
- `text-wrap: balance` on headings, `pretty` on paragraphs.

## Component standards

- Radius: cards and panels 18px (`--radius`), large frames 26px (`--radius-lg`), controls
  10px, buttons and chips pill.
- Shadow: layered and ink-tinted (`--shadow-soft` for panels, `--shadow-lift` for raised
  cards), never pure black.
- Buttons: `min-height 48px`, `inline-flex`, gap `.55rem`. Icon after the label = continue in
  this flow (→); icon before = switch tool or open a file. Hover `filter: brightness(1.06)`.
- Focus: `outline 3px solid var(--primary); outline-offset 2px` everywhere.
- Motion: `--ease-out-expo cubic-bezier(.16,1,.3,1)`, 180–250ms state, 600ms reveal.
  Reveals use the blueprint's `.js-fade` contract with a 2 s fallback; all of it off under
  `prefers-reduced-motion`. Dashboard: state motion only, no page-load choreography.
- Z-index scale: `--z-base 1, --z-sticky 20, --z-nav 40, --z-tip 60, --z-overlay 80`.

## Section Composition

**Site map (revised 2026-11-13 on the user's instruction: "don't add unnecessary pages;
a landing page and a dashboard, and other pages only if they make sense").** Three pages,
each with a job no other page can do:

```
/              the landing page: understand it (what it keeps, six capabilities, how it
               works, scored results, the dashboard, privacy, where it came from)
/get-started/  run it: install → the four-question setup check → run → watch
/dashboard/    read a log: live, from a file, or simulated sample data
```

The reference sites' mechanics survive inside these pages: the hub's sticky numbered
selector became an in-page vertical tab list on the landing page; the browser check
became stage 2 of Get started; every page still ends dark/light CTA band → FAQ.

Nav: Capabilities · How it works · Results · Privacy (anchors on the landing page) ·
Get started · [Open the dashboard]. Footer: Overview, Tools, Code.

**Pattern:** Real-Time / Operations Landing on the Authority spine.
**Hero:** landing = full-bleed animated camera view (`min(100svh, 900px)`), captioned as an
illustration; Get started = `PageHero` (crumbs, h1 + accent line, lead, ≤ 2 CTAs, chips,
terminal motif).

### Landing `/`

| # | Section | Type | Answered question | Transition to next |
|---|---|---|---|---|
| 1 | Hero | full-bleed generated office photo with tracker boxes drawn over it (fallback: the animated camera view) | What is this? | "Here is what one morning leaves behind." |
| 2 | **A morning, as the log sees it** (signature) | day timeline: kept vs never kept | What does it record, and what not? | "Each row comes from one of six detectors." |
| 3 | Six things it tells apart | vertical tab list + detail card (photo header with a monitor-style label, chips, uses / stops, score) | What can it recognise, and where does each fail? | "How a frame becomes one of those rows:" |
| 4 | From frame to row | five steps with connector | How does it work? | "And how often is it right?" |
| 5 | Measured, not promised | KPI band + tabbed before → after charts + "how it was scored" disclosure | How good is it, honestly? | "You can see your own runs the same way." |
| 6 | Your runs, on one screen | **ink band**: copy + three ways in, then a real screenshot of `/dashboard/?sample` in a window frame | What will I see? | "Built so the log stays yours." |
| 7 | Privacy | photo split (generated empty meeting room) + four icon rows; the file table in a disclosure | Who sees what? | "Two ways in." |
| 8 | Two ways in | light CTA band: Get started / Explore the dashboard | What next? | "Questions." |
| 9 | FAQ | calm | What are the limits? | – |

**Refined 2026-11-13** (user: "remove unnecessary parts from the home page … use images"):
removed the hands band (the project's history, not the product), the models table and
cache callout under the steps, the step-by-step accordion in each capability card; the
scoring method and the file table moved into disclosures. Photos came in at the hero, the
six capability cards, the privacy split and the Get started hero.

### Get started `/get-started/`

| # | Section | Answered question | Transition |
|---|---|---|---|
| 1 | PageHero (terminal motif) | What does it take? | "Stage 1." |
| 2 | Stage 1: get the code and its environment | How do I install it? | "Now build your command." |
| 3 | **Stage 2: build your command** (signature: the setup check) | Which flags does my camera need? | "Run it." |
| 4 | Stages 3 and 4: run it, then watch it | How do I run and stop it, and see the log? | "If something fails:" |
| 5 | When something fails | What do the errors mean? | "Running? Look at the log." |
| 6 | Dark CTA band | What next? | – |
| 7 | FAQ | – | – |

### Dashboard `/dashboard/` (product register)

Rebuilt 2026-11-13 from a research pass over occupancy and analytics products (Density,
Verkada, VergeSense, Butlr, Plausible, Vercel, Grafana, Datadog, Linear, Stripe): lead with
an answer, then a few key figures, one big chart, a live feed, then detail.

1. **Command band** (ink): title, data-origin chip (live / paused / quiet / unreachable,
   file, sample), load actions, a **one-sentence summary** built from templates (busiest
   moment, median time in view, the largest activity share), run and camera filters, the
   sample-data note.
2. **Key figures**, overlapping the band: People seen (primary card), Most in view at once
   (sparkline with the peak), Median time in view (mini histogram), Working at a computer
   and On the phone (meters). No invented deltas: a figure gets a comparison only when a
   real one exists.
3. **People over time** (2/3) with a metric switch (in view · seated · at a computer · on
   the phone), one camera at a time because cameras never share a clock; the peak labelled
   on the chart; arrow keys read it; **entries and exits** on the same x axis below.
   **Moments** feed (1/3): newest first live, latest-first by video time otherwise.
4. **How time was spent** (100% bars: all cameras + each camera) and **Time in view, per
   person** (histogram; people still in view at the end shown hatched, not as leavers).
5. **Cameras compared** (two or more cameras): heat strip lined up by time into each video,
   then a table with a sparkline per camera; a camera name filters the page.
6. Per-person timelines (one per camera), People table, Event log.

Added 2026-12-02 (user: "integrate all features which are working into the dashboard so it shows
real time results"):

- **Right now** (live and sample only), overlapping the band in place of the key figures: a
  16:9 ink stage drawing each person as a COCO-17 stick figure from `live/<camera>.json`
  (posture colour, tracker corners, a label chip in the monitor's words, a dotted arc between
  people in conversation, objects as dashed boxes, an amber ring for a sit down / stand up in
  the last 4 s), beside the count in view, a posture bar and the live counts; "Who is in view"
  cards below. Figures glide between snapshots (half a second apart); under reduced motion they
  jump. Ids the monitor has not confirmed are dashed and not counted. No image is ever drawn.
- **Door check-in** (when checkin.py's log is loaded): four figures (in now, checked in,
  unknown visitors, last event), the day as a timeline of visits per person (still-in visits
  open-ended, a green "now" line on a live day, unknown visitors as hollow diamonds), a table
  twin, and how it decides. The privacy line in the band changes to say names appear.
- **Conversations** everywhere the log goes: a metric on the over-time chart, a third bar in
  How time was spent, a dotted lane under each person's timeline, a column in the People table,
  a kind in the event log and the moments feed, one highlight (never naming anyone).
- **Process a video** (user, 2026-12-02: "upload a video and show results on the dashboard like
  live activity"): Open → Process a video, a drop, or a fourth card on the empty page; a dialog
  asks first (the speed: like a live camera, the default, or as fast as the computer can; where
  the copy goes and that it is deleted); a job bar in the band shows upload, then "0:42 of 3:10
  into the video", then Done or why it failed, with Cancel. The run itself arrives like any live
  run: Right now plays it, the charts fill in, and a finished video says "Finished", not
  "Stopped", and is no longer reported "so far".

Every chart has a Table view. The view (run, camera, chart) lives in the URL. Polling
skips while the tab is hidden. Empty state teaches the three ways in.

## Section-Treatments

| # | Section | Ground | Background treatment | Alpha |
|---|---|---|---|---|
| 1 | Hero | ink → `#0E1A2F` diagonal | 24px SVG line grid + 2 glows | 0.05 / 0.18 |
| 2 | Morning | `--bg` → `--bg-tint` | 6px SVG dot pattern | 0.08 |
| 3 | Capabilities | `--bg` → `--bg-tint` | 20px SVG line grid | 0.05 |
| 4 | Frame to row | `--surface-alt` | 20px SVG line grid | 0.06 |
| 5 | Measured | `--bg` | primary + amber blobs | 0.08 / 0.07 |
| 6 | Dashboard | ink | CSS dots + one primary glow under the product shot | 0.07 / 0.55 |
| 7 | Privacy | `--surface` (white) | 2 soft blobs | 0.06 |
| 8 | Two ways in | `--primary-tint` | 24px line grid | 0.06 |
| 9 | FAQ | `--bg-tint` | none (calm zone) | – |

Dark bands on the landing page: the hero and the dashboard band, never adjacent. Footer is ink.

## Signature Section: "Measured, not promised"

Tabs pick a detection problem (sit down / stand up, enter / exit, phone use, on a call);
each tab shows a before → after chart of precision, recall and F1 from the repository's
own scored runs, the change that moved it, and the caveat in plain words. A second chart
shows false alarms falling as each rule was added on the MM-Office tuning split
(216 → 109 → 40 → 23). Bars grow on reveal (off under reduced motion). Data source:
`src/data/facts.ts`, every number with its commit. It is the strongest moment because it
is the one thing a demo video cannot show: how often it is wrong.

## Image art direction

Generated photos (user, 2026-11-13), nine slots, prompts and the shared STYLE block in
`meta/ASSETS.md`: soft diffuse daylight, a calm cool office in this palette (`#F5F8FB`,
`#EDF2F7`, `#1D5F96`, `#0A1622`, one amber `#B45309` object), anonymous people, no CCTV
look, no text. Over them, the site draws the monitor's own vocabulary: tracker boxes and
`P3 sitting | working` labels (hero), one label per capability card. Each photo is
labelled a generated illustration. Everything without a photo is SVG drawn from the same
vocabulary: COCO-17 skeletons, tracker boxes, labels, door zones, the event-log rows;
palette inside illustrations: ink, posture/activity series colours, amber `#F59E0B` for
moments. The real EgoHands photo left with the hands band.

## Hero

Form: full-bleed band (no photo), scene SVG anchored right (`xMaxYMid slice`), a scrim
from the left: `rgba(11,18,32,.96) 0%, .92 28%, .70 45%, .35 62%, .12 80%, .10 100%`.
Mobile (≤768px) flips to a vertical vignette with the scene behind, faded to .62 under the
text. Height `min(100svh, 900px)`. Max two CTAs; trust line last.

## Reference mechanics borrowed (mechanics only, not colours or fonts)

- rathjegruppe / meine-kinderversicherungen: dark bands against white sections (one
  theme, no toggle), Manrope display, pill buttons, large-radius cards, layered shadows.
- jugend-versichert-hamburg (§0.10a): selector → detail with one shared state (the
  signature tabs drive both charts).
- zahnversicherung-kiel (§0.10b): 4px connector line behind process steps; bg → bg-tint
  seams between light sections.
- dienstunfaehig-beamte: a signature section that tells a data story with its caveat.

### 2026-11-14 reference pass (user: "inspect each link deeply … follow this wrt my content")

Measured from the live alpha-platform sites (zahnspange-versichert and subpages,
meine-kinderversicherungen, ukv-zahnzusatzversicherung); spec in the session's scratchpad,
mapped onto our tokens only.

- **Name and mark:** Roomlog, the R drawn as wall, room and amber door swing (brand-assets skill).
- **Load intro** (`.pl` in Layout + global.css): the references' logo loader. Tile pops, the R
  draws, the name rises, a glint, the overlay fades at 1.06 s (0.55× on the dashboard). CSS
  alone ends it; `pointer-events: none`; skipped without JS and under reduced motion.
  `--pl-wait` delays hero entrances and the header logo intro until it lifts.
- **Header:** dark in every state; a dark glass capsule once scrolled; the active link's
  underline draws in.
- **Label pill** (`Eyebrow.astro`, `.eyebrow`) over section heads, one glyph each; `.kicker`
  shares the look. **One highlighted phrase** per h2 (`.hl`, amber underlay, never gradient text).
- **Colour families by category** (`.t-blue`, `.t-green`, `.t-amber`: `--t`, `--t-ink`,
  `--t-hell`, `--t-soft`, `--t-edge`), never by position. Capabilities: green tested, amber
  not tested yet. Get started troubleshooting: Install blue, Run amber, Dashboard green.
- **How it works:** the dark step list (`.rail`): 56 px gradient badges with a glow, a 3 px
  rail that fills as you scroll (62 % reading line), rows of photo | text | filled result
  box, the last step (the list) the one warm row, a glass link bar to the dashboard.
- **Capability explorer:** light sticky list with status medallions; cards with a short
  header (medallion, status chip, title, the photo fading in from the right, 4 px tone
  line), three fact chips (the first filled), "What it uses" and "Where it stops" side by side.
- **Results:** one anchor KPI tile (ink gradient, amber top line), 3 px tone lines on the
  rest, scores count up over 1.4 s, bars grow.
- **Two ways in:** full-colour action tiles (green CTA, primary blue; glass on ink) with a
  56 px glass icon tile and a white arrow disc; breathing rings and a wash behind.
- **FAQ:** separate cards, a plus that turns into a filled minus, a bar that grows down the
  open card's edge.
- **Tracker boxes on photos** (`HudBox.astro`): faint tinted box, thin outline, corner
  brackets, the label as a dark chip (dot + person number in the box colour). Standing is
  violet `#8B5CF6` on photos (green read too light, user 2026-11-14); labels in plain words,
  no underscores. Dashboard chart colours unchanged.
- **Background drawings** (`GlyphField.astro`) in light sections: line drawings from the
  monitor's vocabulary along the edges, ±6° tilt over 14–26 s, half hidden below 1100 px,
  none on phones.
- **Hero scrim:** one smooth left-to-right fade plus a short band under the header (link
  contrast ≥ 6:1 measured), no bottom darkening.
- **Motion:** reveals rise 20 px over 620 ms on `--ease` (`cubic-bezier(.22,1,.36,1)`).

### 2026-11-14 "not AI-looking" pass

- **Room tour** (`RoomTour.astro`), the capabilities section's centrepiece, rebuilt from the UKV
  page's own animated teeth diagram (`zk-fort`, `zk-ring`, `zk-radar`, `zk-halo`, `zk-tipp`): a
  large drawn room; the tour moves through the six capabilities on its own (6 s each, a progress
  bar on the tab and a ring round the spot), idle spots ping, and each one acts itself out:
  P7 walks in through the door, P3 stands, lowers and sits, P4's phone lights up, P5's call
  pulses in waves, lines type across the screen. The person in focus gets the monitor's mark
  (HudBox) with marching edges; the card beside it shows the photo, status and an example line
  of the list typed out. Stops off screen, on hover or focus, after a click, with the pause
  button, and under reduced motion; without JavaScript the first capability shows, controls
  hidden. Numbers removed from the detail list and status chips (they were not a sequence).
- **Room tour, redrawn** (user: "fix this, refine this"): filled and lit like the UKV diagram: a
  tinted wall and floor, a window with sky, skyline, light on the glass and a plant on the sill, the
  camera's view as a soft cone, a filled door, a wooden desk with drawer unit, mug, dark screen and
  keyboard, the dark-blue office chair from the photos, floor shadows; people as a soft body with
  the skeleton and joints on top, taking the box colour when in focus (`@property --sil/--bone`
  transitions). The active marker gets a dashed halo turning in 18 s (`zk-halo`). Chip text in
  HudBox carries `stroke="none"` so it never inherits a group's outline. The receipt is no longer
  tilted: a chart must stay level.
- **Sheen** (`.sheen`, after the UKV tariff reflection): a slow light band every 9 s across the
  result anchor tile, the "0 frames" box and the two action tiles.
- **Receipt** for "What it keeps": white paper with torn edges, a slight tilt, printed rows and
  dashed rules, against the dark camera card.
- **Dashboard:** a run ribbon in the band (one lane per camera on a shared scale, ▶ arrivals and
  ◀ departures, the busiest moment marked; drawn once), the key figures as one instrument strip
  with mono labels and serif readings, and the event log as printed rows (mono times, dotted
  rules, each kind as its glyph and word).

### 2026-11-14 clean / minimal pass (meta/DESIGN_REVIEW.md)

- The capabilities are shown once: the room tour with one card (status, one sentence, an example line,
  the score as plain 0–1 bars; details behind a disclosure). The explorer list and detail cards are gone.
- Label pills: hero only (Get started keeps its "Stage n" labels). Italic phrase (`.hl`): "not what it
  saw" and "not promised" only. Amber: moments only; "not tested yet" uses the neutral `.t-amber`/
  `.t-neutral` family. One green for the dashboard action (`.site-header .btn-cta` = `.on-ink .btn-cta`).
- Every generated photo carries a `.photo-credit` chip ("Generated illustration"); the footer says once
  that boxes and labels are drawn, not detected.
- Minimum text size 12 px (`0.75rem`); the reveal safety net reveals only what is on screen.

## Token change log

- **2026-11-14, display font:** `--font-display` (Fraunces) added for h1/h2 and big figures; see Typography.
- **2026-11-14, additions (no existing token changed):** `--ease`, `--ease-soft`, `--sh-1`,
  `--sh-2`, `--amber #F59E0B` (fills and text on ink only), `--radius-xl 30px`, `--pl-wait`;
  the `.t-*` colour families above are built from existing tokens.

- **2026-11-13, dark theme primary `#38BDF8`/`#7DD3FC` → `#60A5FA`/`#93C5FD`** (hue 199° → 212°).
  impeccable's detector (critique, assessment B) flagged the sky blues on dark as the
  "cyan neon on dark" AI-palette tell (hue band 160–200°), which matches an anti-reference
  the user chose in PRODUCT.md ("generic AI SaaS"). Contrast recomputed with
  `npm run contrast`: 7.18 on bg, 6.39 on cards, 10.38 light blue on ink, 7.02 dark text
  on the primary button. Light theme unchanged.
- **2026-11-13, single theme.** The light/dark toggle and every dark-theme value were removed
  on the user's instruction ("dont add light dark theme use contrast of dark and white like
  used in" the reference sites). Tints moved toward neutral (`--bg-tint #E8EFF5 → #EDF2F7`,
  `--surface-alt #EDF3F8 → #F0F4F8`, `--primary-tint #E3EEF7 → #E8F0F8`); ink text ramp and
  `--ink-accent` added as tokens; hard-coded `#93C5FD`/`#B4C0D0` replaced by them.
- **2026-11-13, fonts.** Fira Code headings + Fira Sans body → Manrope (all text) + Fira Code
  (code only); see Typography. The dark-theme primary entry above no longer applies.
