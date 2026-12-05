# Competition redesign: art direction (2026-12-02)

A global web design competition jury scored the site **2/10**. The owner wants a substantial redesign of
the landing page and the dashboard. **Do not load or follow the project's skills** (`.claude/skills/*`:
impeccable, ui-ux-pro-max, section-catalog, design-system and the rest). The owner judges them a ceiling.
The rules here replace them for this redesign. `web/CLAUDE.md` §1 still holds: every number comes from
`src/data/facts.ts` with its source, nothing is invented, and generated photos carry their label.

## Why it scored 2/10

1. **Hidden content.** 36 content blocks rested at `opacity: 0` until scrolled into view, so full-page
   captures and quick scrolls showed whole sections empty. This is fixed in `global.css`: a block that has
   not arrived yet only sits 18 px lower. **Rule for everything new: content is visible by default.
   Motion may move or reveal it, but its resting state is never invisible.**
2. **A template look.** Card grids, small section titles (36–44 px), icon tiles, and a hero that is a
   photo with a heading on top. It looks like many SaaS sites.
3. **No signature idea.** The best visual (the live stick-figure stage) lives on another page, and the
   room tour is a small widget in a box.
4. **Too many words**: 1,207 on the landing page, 107 in the first screen. Award sites say less, bigger.

## The concept: "Rows, not recordings"

The product looks at a camera picture, writes down what happened ("P3 sat down 09:02"), and throws the
picture away. The site is built on that idea and moves between **two worlds**:

- **The camera world** (dark): what the monitor sees. Deep ink `--ink-0 #05090F` → `--ink #0A1622`, film
  grain (`.grain`), light from screens, people as COCO-17 stick figures with soft bodies, tracker
  corners that lock on, labels in the monitor's words.
- **The paper world** (light): what it keeps. Cool paper `--paper #F7F9FB`, white sheets, hairline rules
  `--paper-line`, rows set in Fira Code like a printed receipt or a typed log.

Every section belongs to one world. Moving from one world to the other is the story told while scrolling:
the frame becomes a row.

## Type

- **Display**: Fraunces Variable at large optical sizes. The hero uses `--fs-display` (up to 168 px) at
  `line-height 0.9`, `letter-spacing -0.035em` and weight 400–500, with *italic* for one emphasised phrase.
  Section titles use `--fs-h2` (up to 76 px) at `line-height 0.98` and `letter-spacing -0.03em`. Big type
  is the main visual on paper sections.
- **Text**: Manrope. Leads use `--fs-lead` (18–22 px), body 17 px with line-height 1.6, and a measure of
  60–68ch at most.
- **Data and the log**: Fira Code, 13–15 px. Uppercase labels are 12 px with letter-spacing 0.08em. Use
  it for times, ids (P3) and rows only.
- Use about 10 sizes in total. Nothing on a page is under 12 px.

## Colour

- Ink and paper, as above. One light accent on ink: `--ink-accent #9CC9EC`.
- Data colours are unchanged: sitting `#2a78d6`, standing `#1baf7a` in charts, walking `#eb6834`,
  working `#6250d6`, phone `#e87ba4`, call `#eda100`. On photos, **standing boxes are violet**, as the
  owner asked.
- **Amber `#F59E0B` means a moment** (sit down, stand up, enter, exit) and is used for nothing else.
- CTAs: on ink, a white pill with ink text; on paper, an ink pill with white text. The one primary label
  everywhere is "Explore with sample data". Secondary actions are text links with an arrow.

## Layout

- Wide editorial grid: content up to `--container-wide` (1440 px) with fluid gutters. Compositions are
  asymmetric (7/5 and 8/4 splits, type hanging off the grid) instead of centred card rows.
- A lot of space: sections use `--section-y-xl` (96–192 px) top and bottom. One idea per section.
- No identical card grids, no icon tiles, no boxed stat tiles. Show numbers as typography or as honest
  bars.

## Motion: "lock-on"

Things arrive the way the monitor detects them: corner brackets close in, a label snaps on, lines draw
left to right like a timeline, numbers count up, rows print one after another.

- Easing `--ease-lock` (expo out). Arrivals take 700–900 ms; hovers 160–220 ms. Stagger 50–70 ms.
- Scroll-linked work runs from one passive, rAF-throttled scroll handler that sets CSS custom
  properties such as `--p` (0..1). CSS computes transforms and opacity from them. Animate only transforms,
  opacity, clip-path and filter.
- **Reduced motion**: no pinning, no scroll-linked transforms, no custom cursor and no autoplay. Show the
  final states statically.
- Never gate content on motion (see "Why it scored 2/10").

## Signature interactions

1. **Hero, "the frame becomes a row".** A sticky visual with three text acts scrolling beside it.
   - Act 1, *the frame*: the generated office photo with violet, blue and orange tracker boxes.
   - Act 2, *what it sees*: the photo darkens away and the real stick figures draw on. These are the pose
     model's actual output for this photo, in `src/data/heroPose.json`: 3 people with 17 points each.
     Labels lock on.
   - Act 3, *what it keeps*: the figures collapse into printed rows on a paper strip. "That's all it keeps."

   The text acts scroll in normal flow (visible in any capture); only the visual is sticky.
2. **The live stage on the landing.** The dashboard's real canvas engine (`src/scripts/liveStage.ts`
   with `simulatedLive()` from `src/lib/live.ts`) runs on the landing inside a product frame. Hovering a
   figure lights its row. This is the product, shown working.
3. **A detection cursor** (fine pointers only, never with reduced motion). The native cursor stays.
   Four corner brackets follow it softly and lock onto links and buttons with a tiny Fira Code label, in
   the monitor's own vocabulary. It must never hide content or block a click.

## Craft details

- Grain on every ink section (`.grain`). A vignette and screen light (radial gradients) behind the stage.
- Cross-document view transitions between pages (`@view-transition { navigation: auto; }`), plus a
  short fade and lift.
- Keep the logo intro on every load (the owner asked for it), but make it cinematic: about 900 ms,
  skippable, off under reduced motion.
- Magnetic primary buttons (≤ 6 px pull) and underline-draw hovers on text links.
- Numbers count up once when they come into view, and the final value is in the HTML from the start.

## Words (plain, for clients)

- Landing page: at most ~700 visible words (was 1,207). The first screen holds the headline, one
  sentence, one CTA and one secondary link.
- Use plain everyday words on the landing page (owner's rule). Flags, file names and metric names belong
  on Get started.
- Conversations are logged by default (commit b7640e8). Say so on the landing page, using `TALKING` in
  facts.ts.
- Privacy copy must match the code: the room monitor never names anyone; the optional door check-in
  names only enrolled people and keeps a snapshot of unknown visitors (`checkin.py`); processing a video
  keeps a copy only until it is processed. Never write "nothing leaves this computer" or "only reads".

## Kept on purpose (owner's earlier asks)

- The logo intro on load.
- Background drawings in light sections, reworked as finer, larger line drawings in the margins of paper
  sections.
- The animated drawn room tour, now large and immersive.
- Violet standing boxes on photos.
- Photos in the How-it-works steps.
- The printed receipt.
- Box labels in plain words.
- One theme: ink and paper, with no light/dark toggle.

## Who owns what during the build (parallel agents; never edit another owner's files)

| Owner | Files |
|---|---|
| Shell & hero | `src/layouts/Layout.astro`, `src/styles/global.css`, `src/components/Hero.astro`, `HeroScene.astro`, `HudBox.astro`, `Logo.astro`, `Eyebrow.astro`, new `src/components/HeroStory.astro`, `src/pages/index.astro`, `src/data/heroPose.json` |
| Landing story | `src/components/DayTimeline.astro`, `CapabilitySelector.astro`, `RoomTour.astro`, `HowItWorks.astro`, `GlyphField.astro`, `Figure.astro`, `Motif.astro`, `src/content/capabilities/*` |
| Landing proof | `src/components/Results.astro`, `BarChart.astro`, `DashboardTeaser.astro`, `Privacy.astro`, `CtaBand.astro`, `Faq.astro`, `src/data/faqs.ts`, `src/data/facts.ts`, `src/data/evidence.ts` |
| Dashboard | `src/pages/dashboard/index.astro`, `src/styles/dashboard.css`, `src/scripts/dashboard.ts`, `src/scripts/liveStage.ts`, `src/lib/live.ts`, `src/lib/checkins.ts`, `src/lib/events.ts`, `src/lib/sample.ts` |

- `liveStage.ts` keeps its public API (`new LiveStage(canvas)`, `set(source, now, glide)`, `draw(now)`,
  `fit()`, `hover`, `reduceMotion`, `personAt(x, y)`), because the landing embeds it.
- Shared styles go in `global.css` (Shell & hero owner) or in a component's own `<style>`. Do not edit
  `web/tests/*`; they are updated at integration.
- Work against the shared dev server at http://127.0.0.1:4400/. It reloads on save. Do not run
  `npm run build` and do not stop the server.

## Rules learned from the jury rounds (2026-12-03)

- **Captures are a first reading.** No picture may live only in a pinned (sticky) layer: Chromium
  rasters those layers only inside the viewport, so a full-page capture shows them half painted or not at
  all. Keep an in-flow twin of every pinned picture and let it stand in outside the pinned range (the hero:
  `.is-live` only while the reader is inside the film).
- **The minifier drops "neutral" overrides.** A later `translate: none` or `translate: 0 0` that undoes an
  earlier translate was removed from the build. Scope the original rule instead of overriding it, and check
  layout in the built CSS, not only on the dev server.
- **Astro renders a component's script where the component sits**, between sections, so `+` sibling
  selectors between sections need a `script +` variant.
- **The page canvas is ink** (`html` background), so nothing pale shows before a page paints or during the
  page-to-page fade.
- **Type:** only the ten tokens (`--fs-hero` … `--fs-label`); **words:** about 700 visible on the landing.
- **The detection cursor** fades after a short rest, so it never sits parked in a screenshot.
- **Slow machines are judged too** (4× CPU): no backdrop blur on anything that stays on screen while
  scrolling; one scroll handler per scene that only reads `scrollY`; no inherited custom property
  set on a large subtree per frame (set it on the one element that uses it); scene changes by
  opacity and transform on pre-painted layers.
- **Motion that plays while a page starts is transform and opacity only.** A clip-path or SVG stroke
  animation is run by the main thread and stands still while the page's scripts run (measured: 500 ms
  frozen, Chromium 147); the same move as a transform keeps 60 fps. Wipes become scaled panels, focus
  changes are a pre-blurred copy faded by opacity, never a per-frame `filter: blur()`.
- **Page to page is the camera shutter** (the load intro opened over the old page, `.pl-vt`): one
  motion for every load and every page change. Test it on a build without request interception:
  Playwright's `route()` stops Chrome's cross-document view transitions.
- **Nothing laid over a picture may cover its subject.** The collage overlaps (the receipt over a
  frame's edge) move with the grid: 64 px at 1280 but 12 px at 1440, where everyone tests. Wherever
  a picture's subject reaches its edge (P3 at the doorway in the time-lapse), give the picture its own
  column, and measure the overlap and the label boxes at 1100, 1280, 1440 and 1920.
- **No labels and no numbering by habit** (2026-12-05). A section opens with its headline; no small
  caps label above it. Numbers only where the order is the content (the five steps of "How a picture
  becomes a line"). The page ends by asking for one thing: one button, other ways as quiet links.
- **The first screen shows the product working** (2026-12-05): the headline over the live view and
  its printing log, one button. The photo film that used to open the page explains it further down.
- **Tell each idea once** (2026-12-05): the photo film is the page's only "How it works"; a
  second telling of the same story (five photo steps) was cut rather than kept for variety.
- **One home per idea** (2026-12-05): the log is printed by the hero and kept by "A whole morning";
  "the picture is not kept" lives in the headline and Privacy; the FAQ asks only what no section
  answers; one sample button per screen (the header's steps aside for the page's own).
