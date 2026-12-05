# Design review and competitor benchmark (2026-11-14)

Asked by the user: "go through the website again and rate its design visuals and compare it with
competitors' websites … clean, minimal and attractive … visit the reference websites".

Two independent reviews ran on the built site (report only): a benchmark against competitors and the
user's two reference sites, and a strict critique with the impeccable skill (heuristics, AI-slop test,
the bundled detector, measured contrast, sizes and repetition). Raw evidence (screenshots, measurements,
detector output) is in the session scratchpad (`agents/bench/`, `agents/critique3/`); it is not kept in
the repository.

## Scores before the changes (1–10)

| Site | Score | Notes |
|---|---|---|
| Density (competitor) | 8.5 | One idea per section, the product as the photograph, one accent colour |
| UKV (reference) | 8.5 | Diagram plus one card, then stop; self-running tour with pause |
| Zahnspange (reference) | 8.3 | One rhythm everywhere, Fraunces headings, fact chips, photo cards |
| Basking (competitor) | 7.6 | One section template, one dark anchor card per figure row |
| VergeSense (competitor) | 7.4 | One CTA label everywhere, composite hero image |
| Butlr (competitor) | 6.9 | Thermal-pixel imagery carries the privacy claim |
| **Roomlog landing (before)** | **6.5** (benchmark), **5.0** (critique) | Craft at reference level; far too much on the page |
| Roomlog Get started (before) | 7.0 | Five numbering systems on one page |
| Roomlog dashboard (before) | 7.5–8 | Solid product UI; small polish |

Occuspace could not be reached from this machine and is not scored.

## What both reviews found

- The six capabilities were shown twice in a row (room tour, then six detail cards): 42 % of the page
  and 43 % of its words.
- The same message ("no video is kept", "a number, not a name") repeated about 12 times.
- AI scaffolding: a label pill over every section (9 of 9), the italic underlined phrase on 6 of 8
  headings, three styles of big-number tiles, glows and shimmer, 62 text runs at 11 px, 27 font sizes.
- Metric and dataset jargon on the landing page (F1 ×8, MEVA ×20, commit hashes).
- Amber used for status, tabs and decoration, not only for moments; two different greens for the same
  dashboard action in the first screen; the sample dashboard linked 5–7 times.
- The 2 s reveal safety net revealed every block before it was reached, so section reveals never played.
- Phones: photo labels rendered at 5–6 px; the dashboard screenshot shrank to an unreadable size.

## What changed

| | Before | After |
|---|---|---|
| Landing height at 1440 px | 16,264 px | 9,376 px |
| Landing height at 390 px | 23,179 px | 12,677 px |
| Visible words on the landing | 4,142 | 1,168 |
| Distinct font sizes (landing) | 27 | 20 |
| Text under 12 px (landing) | 62 runs | 0 |
| Get started height | 6,364 px | 5,930 px |

For scale: Zahnspange 9,602 px / 1,537 words, UKV 7,633 px / 1,144 words.

- **Capabilities, once:** the room tour is the whole explanation (diagram plus one card, as UKV). Each
  card: status, one sentence, an example line of the list, the score as two 0–1 bars in plain words;
  limits, what it uses and the technical score line behind "Where it stops, and what it uses". Without
  JavaScript all six cards show.
- **Hero:** four groups (label, heading, lead and buttons, fact chips); the example-rows panel removed;
  the 26-word note became a "Generated illustration" chip on the photo; photo labels hidden on phones.
- **What it keeps:** the receipt shows the morning's key lines; the extra timeline strip, legend and
  closing banner removed; one label on the camera card.
- **How it works:** one number per step, no glow, no result tiles, no fourth dashboard link, one-sentence
  lead, steps of at most 16 words, photos not repeated from elsewhere on the page.
- **Results:** three equal score tiles on one scale (the call counts stay in their tab); plain names;
  sources moved into "How it was tested".
- **Everywhere:** label pill only on the hero; the italic phrase on two headings; amber only for moments
  ("not tested yet" is neutral); one green for the dashboard action; one label ("Explore with sample
  data"); a "Generated illustration" chip on each photo plus one footer line; FAQ as one clean panel,
  nothing open; background drawings fewer and quieter; reveals play as sections are reached.
- **Get started:** one numbering system (the stage labels), radio dots instead of A–D, "How the check
  decides" behind a disclosure, plain white troubleshooting cards, long commands wrap.
- **Dashboard:** neutral sample-data notice, People table headers wrap to fit, the section bar scrolls in
  one line on phones; the home page shows a phone-sized crop of the dashboard screenshot on phones.

## Round 2: re-score and fixes (same day)

An independent re-score of a frozen snapshot after the cleanup: **landing about 7.5** (was 6.5),
**Get started 7.9** (was 7.0), **dashboard 8.3** (was 7.5–8). Landing categories: first impression 7.5,
hierarchy 7.5, whitespace 7.5, typography 8, colour 8, imagery 8, motion 7.5, consistency 7.5, trust 7.5,
CTA clarity 7, mobile 6.5. AI-slop test: passes on all three pages.

Fixed after it:
- Bugs: an unclosed motion block in the hero dropped every responsive hero rule under Reduce Motion (and
  the boxes' lock-on animation had gone missing); the phone credit chip covered the hero label; the
  header's blur was lost outside Safari (the build kept only the prefixed property); flags in the
  setup check's result read as dashes (Manrope joins "--"); an unclosed block in DayTimeline.
- One green action per screen: the header button is outlined; green means "Explore with sample data"
  everywhere (hero, dashboard band, "Two ways in").
- The highlighted phrase is the hero's two-tone blue, not an italic amber underline (amber is moments).
- Room tour: a quiet status chip, no repeated "not tested" line, acting only while on screen.
- How it works rows: wider photos, no dead space; Results: shorter tile text, neutral catch box,
  full-width method; light-to-light section gaps tightened; corner radii on the token scale.
- Phones: box labels written out under the hero photo; tab rows scroll in one line with an edge fade
  (room tour, Results, dashboard section bar); dashboard ribbon names above their lanes; 44 px targets
  on touch screens; the background drawings sit in the page margins and stop after two sweeps.
- Get started: headings on the landing's scale, quiet "Stage n" labels instead of pills, the
  troubleshooting gap filled, equal-width phone buttons. Landing FAQ answers in plain words.

Capped, and why: **trust** has no customers, logos or ratings (none exist; none invented) and the
repository has no LICENSE (the owner's decision); **violet** means "standing" on photos but "working"
in charts (the user chose violet for the photos; every colour is also labelled).

## Kept on purpose

The hero photo with the monitor's boxes, the receipt, the drawn room tour, the real dashboard screenshot,
the honest results (charts, "The catch", the method), the dark/white band rhythm, the frozen fonts
(Fraunces, Manrope, Fira Code), the logo intro on every load (the user asked for it), and the background
drawings in light sections (the user asked for them; now quieter).

## Not checked

Safari and Firefox, screen-reader output, and a fresh score from the reviewers after these changes.

## Round 3: the dashboard, live (2026-12-02)

Asked by the user: "integrate all features which are working fully into the dashboard so it shows real
time results; improve the design visuals of the dashboard; search how dashboards look; rich in design
visuals, but clean, minimal and attractive for clients".

A report-only research pass captured about 50 public pages and 60 vendor images. Products covered:
- Workplace and occupancy: Density, Butlr, VergeSense, XY Sense, Envoy, Robin, Microsoft Places.
- Camera and security platforms: Verkada, Rhombus, Spot AI, Coram, Avigilon, AltumView.
- Analytics interfaces: Stripe, Vercel, Linear, Grafana and Apple's chart guidelines. Plausible and shadcn `dashboard-01` were measured; Tremor's source was read.

The evidence is in the session scratchpad (`agents/dashdesign/`), not kept in the repository. What it found:
- The first chart sat below the fold. The band was 809 px tall at 1440 px.
- People in view was drawn six times.
- Boxed highlight cards with icon tiles read as generated.
- Live people should be stick figures on a drawn surface, the space-intelligence register, never boxes on footage, the surveillance register.
- The activity colours fail on the ink. On the live stage, colour carries posture only.
- The door check-in names people, so it is a separate privacy class and must say so.

**New data on the page.** The monitor writes `live/<camera>.json` (`office/live.py`), served as `/api/live`. `checkin.py`'s log is served as `/api/checkins`.
- **Right now:** stick figures from body points, live counts, and who is in view.
- **Door check-in:** a ring for those still in out of those who checked in, initials, status in words ("Left about 12:40", because check-out is inferred), the day as a timeline, and a table twin.
- **Conversations** appear in every view.

**Visual changes, from the spec's ranked list:**
- **Band:** the selects and one Open menu sit in the title row. The summary is at most 2 lines, the ribbon lanes are thinner, and the sample note is a chip. Amber now means moments only: the sample dot is a hollow accent ring and a quiet live run is muted.
- **Sticky bar:** there is one. The site header slides away on the way down.
- **Key figures:** each one opens its chart, and units are quieter than the numbers.
- **Trend chart:**
  - Value tabs show each metric's peak.
  - Solid hairline grid and a 2 px line.
  - A "now" mark while live.
  - Entries and exits as slim columns labelled "in" and "out".
- **Highlights and moments:** highlights are hairline rows with "Show →". The moments feed runs on a rail with mono times.
- **Visits and cameras:**
  - Visit lengths are a bar list, with still-in-view hatched.
  - Cameras compared drops its duplicate sparkline column and rings the busiest cell.
- **Page frame:** panels without shadows, a 1,280 px page, and the notes at the end as a disclosure.
- **Stage:**
  - A drawn perspective floor, with camera and count tags.
  - Soft bodies under light bones.
  - Boxes only on the person under the pointer, linked to the list.
  - 12 px labels with time in posture.
  - Conversation arcs, and an outline for groups.
  - One amber ring per sit down or stand up.
  - Fades as people arrive and leave, and "Catching up…" when an update is late.
- **Landing page:** the dashboard screenshot was regenerated, and the phone version is the Right now card.

**Measured (sample data):**

| Width | Band height | Live stage starts at | Page height |
|---|---|---|---|
| 1440 px | 546 px (was 809) | y = 531 | 7,730 px with both new panels (8,155 px with them before this pass) |
| 390 px | 817 px | y = 821 | — |

- Axe: 0 violations on sample desktop, sample phone and live.
- Tests: 139 Python, 28 unit and 36 end-to-end, all passing. Gate: PASS.

**Not done, from the spec:**
- A rolling "last 30 min" view on the trend chart.
- Mini stages per camera; the cameras are tabs instead.
- The ribbon as a time-window selector.
- Merging moment glyphs that sit close together in the timelines.
- An "enrolled" total for the door ring. It would need the server to read the face folder, which it does not do by design.

## Round 4: the competition redesign (2026-12-02/03)

Asked by the user: "we are taking part in a design competition that's happening at global level, right
now they gave the design a 2/10, we need to make it 10/10 … improve the design of landing page and
dashboard substantially", and: "don't use the skills because those skills can only get us to 3/10".
The art direction is [COMPETITION.md](COMPETITION.md) ("Rows, not recordings"); the vendored design
skills were not used.

**Why it scored 2/10 (measured first).** 36 content blocks rested at `opacity: 0` until scrolled into
view, so full-page captures and quick scrolls showed whole sections empty; the look was a SaaS template
(card grids, small titles, icon tiles, a photo hero with a heading on it); 1,207 words on the landing.

**Round 1 (four parallel agents, each owning its files):** the shell and a three-act scroll film for the
hero ("the frame becomes a row", from the pose model's real output for the hero photo), the landing's
story sections, its proof sections, and the dashboard. Content visible at rest everywhere.

**Independent jury 2 (same rubric: design .4, usability .3, creativity .2, content .1; three jurors):**
landing 4.8 → **6.4**, dashboard 5.5 → **6.3**, landing as captured 2.0 → **5.4**. Its ten weaknesses,
and what round 2 did about each:

| # | Weakness | Round 2 |
|---|---|---|
| 1 | Hero pictures vanish in full-page captures after a scroll | The pinned film plays only while the reader is inside the hero; above and after it the stills stand in. Act 1's still is the stage's twin (same box, crop, corners and camera line): the swap at the pin point differs in 0 of 1.53 M subpixels. The pinned stage's layers are only rastered inside the viewport, the stills paint everywhere. |
| 2 | Logo and nav invisible on the first screen (~1.1:1) | The header read a `photo` surface as paper; it now judges a photo band by its classes. A nav test checks light-on-ink over the hero and ink-on-paper below. |
| 3 | Act 3's receipt pushed half off-screen | The minifier dropped a later `translate: 0 0` override; the centring now lives only on the stage's receipt. Inside its frame at 320, 390, 768 and 1440 (built CSS checked). |
| 4 | First screen not composed | Two-line headline sized by width and height (`min(11vw, (100vw − gutters)/10, 1440px/10, 15svh)`), lead and button under it. Button bottom 536 px at 1280×720 (was 770); 64–78 % of the photo in view at 1024–1920. |
| 5 | White flash into the dashboard | Ink canvas (`html`), the old page holds while the new fades in: 0 bright frames on all 5 paths (was 7–10). The intro stays on every load (the owner's ask). |
| 6 | The signature ends small | Act 3 ends on a full-width receipt typed at `--fs-h3`, rows typed across most of the act; one skeleton style (P3 no longer a thick neon outline). Hero 3,136 → 2,806 px. |
| 7 | Generic generated imagery | Kept (the owner chose generated photos, each labelled), but one exposure-matched gradient-map grade, one 4:5 crop, one box and label style across the log and How-it-works photos. |
| 8 | Dashboard below the band a grey-card board | The board is one printed log sheet (tractor holes, tear lines, the rows as the main column, charts as margin notes); the whole stage, feet included, fits the first screen at 1440×900 and 1280×720 (phone: stage at 286 px, was 659); the hovered person's card shows inside the stage; a short log explains itself. The ink-band ribbon was removed (the over-time chart and the camera strip show the same). |
| 9 | Too many words and sizes | Visible words 1,013 → **685**; FAQ 8 → 5 (three moved to Get started); landing font sizes 24 → **10**, dashboard 16 → 9, all from the scale. |
| 10 | Pacing | Room tour's end run of flat ink 264 → 41 px; one gap between paper sections (an adjacency rule never fired because Astro renders component scripts between sections); the landing stage changes every ~2.4 s on a 21 s loop (was 1 in 10 s); cursor brackets fade after 2.4 s still; on phones the tour is one swipe row (3,414 → 670 px). |

**Measured on the integrated build:** landing 14,023 px at 1440 (was 14,771) and 11,898 px at 390 (was
15,314); dashboard 7,252 px (was 8,538). Gate PASS; astro check 0 errors; 28 unit tests; **40/40**
end-to-end (two new: the hero's capture behaviour and first screen, the header's tone); axe 0
violations in 12 states; Python 133/133 for the monitor and server (the full suite: 574 passed, one
pre-existing error in `tests/test_webcam_detect.py`, whose validation frames are not on this machine).

**Independent jury 3 (same rubric, on the integrated build):** landing 6.4 → **7.1**, dashboard 6.3 →
**7.1**, landing as captured 5.4 → **6.8**: every hero act keeps its picture in all nine capture modes; the
button is in the first screen at all nine sizes (360×640 to 2560×1440), with and without motion and
JavaScript; 0 bright frames between pages; 737 visible words; 10 font sizes; landing 710 KB, dashboard
493 KB. Fixed straight after:

- **A black blink into the dashboard** (4–6 flat ink frames before the page fade): the dashboard built its
  whole board before its first frame, so the browser's paint holding ran out. It now paints its shell (the
  ink band, under the intro) and builds one frame later: 0 flat and 0 bright frames on all 5 paths.
- **Labels over other people:** live-stage labels now prefer spots clear of other people's bodies (the core
  of each box), falling back to clear of labels and heads.
- **Right now contradicted the run below it** (30:00 and "in view 38 min" beside a 15-minute run): the
  simulated live view now sits ten minutes into the sample run and every time in view starts inside it;
  the landing's no-JS frame was re-rendered.
- **Taps on the landing stage did nothing:** a tap now keeps its figure lit (its tracker box, its row) until
  the next tap; the mouse still lights on hover.
- **No-JS phones:** the nav links wrapped over the headline; they are now one row that scrolls sideways on
  the header's own ink, and the page moves down by that row. The dashboard's no-JS note flows as one
  sentence.
- **Act 3 in captures** prints its receipt about as large as the film's last frame.
- **The room tour's stills** are hidden while the tour is on screen (the pinned room covers them) instead of
  painted under it every frame; off screen they show, for captures.

Jury 3's view of what separates 7 from 9–10 (not done; the first two need the owner's decision):
- one bespoke visual world instead of generated office photos (the owner chose the photos and asked for
  photos in How it works);
- a signature nobody else has, for example the visitor's own movement turned into log rows in their own
  browser (an opt-in camera demo; a privacy and licence decision);
- the dashboard's lower half drawn as a designed object rather than a set of analytics charts;
- smooth motion on mid-range hardware, and editing down to about 8–10 screens.

## Round 5: round 3 of the competition work, and the owner's requests (2026-12-03)

The three section owners again worked in parallel on their own files; the integrator took the
hero, the shell and the server. Measured on the integrated build (port 8000):

| | Before (jury 3) | After |
|---|---|---|
| Landing height at 1440 / 390 | 14,023 / 15,314 px | **10,525 / 11,572 px** |
| Visible words on the landing | 737 | 713 (the new closing band adds 24) |
| Dashboard below Right now: words / page height at 1440 | 958 / 7,158 px | **599 / 6,061 px** |
| Layout shift on load (landing, desktop / phone) | 0.05 / 0.12 | **0 / 0** |
| Page-to-page blank or bright frames | 0 (after round 2) | 0 |
| Hero at 4× CPU: frame p95 / longest / long tasks | 49.6 / 150 / 157 ms | **17.3 / 43 / 0 ms** |
| Room tour at 4× CPU | 41.5 / 133 / 505 ms | **25.4 / 41 / 0 ms** |
| Live stage at 4× CPU | 42.4 / 83 / 0 ms | **34.1 / 42 / 0 ms** |

- **Hero:** act 1's words and act 2 are shorter, act 3 keeps its full scroll; the figures now fly
  into their rows above the paper (the strip used to hide them, so they seemed to fade), their
  bones taking the person's colour on the white sheet; the scroll value is set on the stage only.
- **Room tour:** each scene is a small pre-painted plate faded by opacity; the camera is a
  translate on one layer; the scroll handler only reads scrollY. **Header:** no backdrop blur (a
  nearly opaque bar). **Intro:** skipping it only works while it plays. **Live stage:** about 30
  drawings a second. **Fonts:** the headline and body faces are preloaded.
- **Owner's requests:** a compact footer; "Dashboard" in the header; "Three ways in"; the
  Process-a-video options (features, check-in by name with at least 3 photos per person, only the
  chosen models run; `office_monitor.py --features`, `/api/refs`); five "one office" photo prompts
  with a reference image, rendered by the owner with their key.
- Checks: gate PASS, astro check 0 errors, 28 unit tests, **40/40** end-to-end, axe 0 violations in
  12 states, Python 145/145 (monitor and server).
- **One office, placed (2026-12-03):** the owner rendered the five reference-image prompts; all
  passed review and now fill the morning and How it works 01–04, shown as rendered so every
  photo on the landing has the hero's room, light and people (jury 3's first weakness: "generic
  photos in two treatments"). Boxes from yolo11n-pose / yolo11n on each picture.

## Round 6: motion, "camera and paper" (2026-12-03)

The owner was not satisfied with the landing's animations and page transitions. The concept: the
site moves like the product works. A camera opens, focuses and closes; paper prints, feeds and
tears. Measured first, in Chromium 147: a clip-path animation stood still for the full 500 ms of a
busy main thread, while the same reveal as a transform kept 60 fps, on a plain element and on a
view-transition layer alike. The load intro folded with clip-path, and the hero's first picture
wiped in with clip-path, both in the second after load when the page's scripts start.

- **Page to page: a camera shutter.** The new page's own load intro is the transition. One bright
  line cuts across the old page; the ink opens out of it (the old page dims under it) while the R
  draws and the corners lock onto the name; then the ink folds back into the line over the new
  page. About 390 ms, the same at 4× CPU. The intro is a separate layer of the view transition
  (`pl-shutter`) and the new page stays hidden until the ink covers the screen, so no frame shows
  both pages or the bare canvas. Pages restored from the back/forward cache, where no intro plays,
  get the plain fade. Reduced motion: no transition, no intro, as before.
- **The intro, composited.** Its panel folds by `scaleY` and its two edges are bright lines that
  ride the panel and meet on the row; the name slides in instead of a clip wipe. Only the logo's
  pen stroke is still drawn by the main thread (an SVG stroke cannot be composited): at 4× CPU it
  arrives a little late while everything around it keeps time.
- **The hero focuses.** A defocused copy of the photo (made from it at build time, 1.8 KB inline,
  no request) lies over the picture. On arrival it fades out: the room racks into focus with a 3 %
  lens breathing, then the boxes lock on and the labels snap on. In act 2 it comes back as the
  photo darkens, so the room goes soft and only the stick figures stay sharp, which is what the
  act says. Only its opacity changes, on its own layer; the photo's layer no longer repaints while
  the story scrolls (the boxes no longer fade on their own, the soft copy covers them).
- **The proof sections arrive like instruments.** Each plays once, when 30 % of it is in view
  (`proof/arrive.ts`), and rests complete without JS and under reduced motion.
  - *Dashboard teaser*: the tracker corners close onto the frame as it enters, and the buttons
    press in. The side panel now rewrites only the rows that changed; before, it rewrote every row
    four times a second.
  - *Results*: each figure rolls into place on odometer digits, the bars draw out (`scaleX`), and
    the call squares and false-alarm crosses fill in one by one. The printed values are the
    measured ones; only the roll passes through other digits.
  - *Privacy*: each statement types itself on, and the big P3 is drawn by its pen
    (`stroke-dashoffset`). The type-on is a clip-path, but it plays only once the section is
    reached, never while the page starts.
  - *Three ways in*: each picture plays once on arrival and again on hover. The sample dashboard
    pushes in, the live dot pulses and the terminal types.
  - *FAQ*: answers open by height (`grid-template-rows` 0fr → 1fr on `::details-content`)
    instead of jumping.
  - At 4× CPU over a 25 s scroll through these sections: p95 frame 25.1 ms, one long task of
    50 ms.
- **The morning plays.** "A whole morning, in eight lines" is now P3's morning as a time-lapse: seven
  generated frames from one fixed camera, 08:58 to 10:13, then the empty room. On wide screens with
  motion the frame and the receipt pin, and every 120 px of scroll prints one row:
  - the frame crossfades (opacity) once the next picture has decoded;
  - the tracker glides (transforms) to P3's box in that frame. The boxes are the pose model's own,
    run on each shipped frame;
  - the label switches in the monitor's words, and the clock in the corner ticks to the row's time;
  - the row types on under the log's bracket cursor.

  At the end the room dims: "The picture is gone. The rows stay."
  - *Room to scroll:* the 564 px it needs exist only while a person scrolls, and are added or
    removed only while they lie wholly below the screen. Full-page captures and scripted scrolls
    show the short section.
  - *At rest* (phones, reduced motion, no JS): P3 at work and the full receipt.
  - *Frames:* 960 px WebP, about 27 kB each. The first and last load at once, the rest when the
    section is near.
  - *Frame review:* all seven line up to the pixel, and two carry a continuity retouch (ASSETS.md).
    `day-arrive` reads as leaving and is queued for a re-render.
  - *The picture stays whole:* the receipt lay over the frame's right edge, 64 px at 1280 and 12 px
    at 1440, which is where P3 walks in and out. In the time-lapse the frame now ends one gap before
    the receipt, and a box at the right of the picture hangs its label from its top-right corner.
    Measured from 1100 to 1920: 0 px covered, labels 7–10 px inside the frame.
  - *Speed:* the receipt's print animated `color` on the main thread, a 51–52 ms long task in 3 of
    6 runs at 4× CPU. It is now opacity and translate, with 0 long tasks in 6 runs. #log p95 is
    24.5–26.0 ms shipped and 25.4–26.7 ms while the time-lapse plays.
- **How it works locks on.** As each frame arrives:
  - the photo settles from scale 1.04 to 1 (700 ms);
  - its brackets close in and its labels snap on, left to right along the row;
  - the line draws once through the dots at one speed, and each dot pings as the ink reaches it;
  - at the last dot, "08:59:01 P3 sat down" prints. On phones each step draws its own segment.

  It replaces the scroll-linked line. #how at 4× CPU: p95 went from 49–50 ms to 40–43 ms, and long
  tasks from one of 52–55 ms (2 of 3 runs) to none.
- **Integration fixes (measured on the build).**
  - *The first wheel:* the time-lapse added its scroll room inside the first wheel's task (61–78 ms
    at 4× CPU). It now does so in an idle task of its own, still only while the room is wholly
    below the screen; keys and pointers still add it at once, so a link's jump lands. The first
    wheel's longest task is now 47.9 ms.
  - *How it works:* its last row waited at half opacity, 2.4:1 for the grey time (axe, landing at
    1440 with motion). It now waits at 0.82, which is 4.9:1. axe: 0 violations on all three pages,
    at 1440 and 390, with motion and with reduced motion.
  - *Whole landing at 4× CPU*, the jury's scroll (100 px every 50 ms, 1440×900), two runs:
    p95 33.4–33.8 ms, p99 42 ms, at most 2 frames over 50 ms, no long tasks, layout shift 0. Load
    CLS is 0 on the landing (1440 and 390) and on Get started, and 0.0058 on the dashboard sample.
- **Act 2 redrawn (owner, 2026-12-04).** The blur in act 2 turned the photo into a murky smear, and
  the stick figures floated on it. Now:
  - the same photo fades into a navy night copy: grayscale, sepia and a hue turn to the ink's blue,
    darkened, as one fixed filter on its own layer, faded in by opacity, using the same file;
  - a lighter vignette leaves the room readable, and an ink layer takes over as act 3 folds;
  - each skeleton is drawn in its posture's colour (light on the night photo, full on the paper),
    on the person it was read from.

  The blur only racks the picture into focus on arrival. Checked on the build: e2e 40/40, axe 0
  violations, the whole landing at 4× CPU p95 33.4–34 ms with no long tasks (unchanged).
- **The simulated live view, rebuilt (owner, 2026-12-04).** Before, two rigid front-facing poses
  with sine tweaks: P7 slid across on stiff legs, P2's stand-up was a pose swap, and the pair in
  conversation faced the camera as two identical giants. Now:
  - *Motion:* nine CMU motion-capture trials (walk, a recorded two-person conversation, seated,
    typing, texting, picking up and answering a phone, sitting down and getting up), converted
    offline by `web/scripts/mocap_clips.py` into `src/lib/sim/clips.data.ts` (45 KB, 14.5 KB
    gzipped). They are spliced, crossfaded and foot-locked at run time (`src/lib/sim/`), deterministic
    in t. Licence and credit: ASSETS.md, "Motion data"; the dashboard caption credits CMU.
  - *Camera:* one pinhole matched to the drawn floor (horizon 0.38), mounted 2.6 m high so that P7
    passing behind the pair stays a box of its own (at 2.1 m the monitor's `drop_nested` removes
    it). People are about 20% smaller than at 2.1 m; on a phone the stage shows ID pills only.
  - *Honesty:* `web/scripts/sample_rules.py` runs `office_monitor.Rules` over the sample's own points
    at 10 fps. Every person and every label (posture, activity, conversation, moment, confirmed)
    agree 100% over a full 96 s pass, with 1.5 s slack around each label change. A planted 20 s
    error drops to 81% and fails. The old sample showed activities about 2 s before the monitor
    would.
  - *Teaser:* the first frame is drawn from built JSON at once; the simulation chunk (24.8 KB
    gzipped, builder's figure) loads only within 1200 px of the screen. The 96 s story plays in
    about 41 s per pass (21 visible changes, each held 1.7 s); gestures keep real time.
  - *Checked on the build (coordinator):*
    - `astro check` 0 errors; `npm test` 28/28; `npm run gate` PASS.
    - e2e 40/40 in 3 of 4 runs. The first run failed one timing-sensitive test, "dashboard live:
      rows written with EventStore appear without a reload" (desktop); it also failed for the
      builder while the machine was busy. Not fixed: it passes on a quiet machine.
    - axe: 0 violations on all three pages, at 1440 and 390, with motion and reduced motion.
    - Whole landing at 4× CPU, the jury's scroll, three runs: p95 24.9–25.2 ms (was 33.4–34),
      at most one frame over 50 ms, no long tasks, layout shift 0.
    - Frames reviewed: the loop every 4 s, 15 fps strips of P7's walk, P2's stand-up and sit-down
      (the phone hand stays at the ear while the other arm balances), the teaser at 1440 and 390,
      reduced motion, and the no-JS picture.
  - *Builder's figures, not re-measured:* the simulation costs 52 µs a frame for five people, and
    the dashboard stage at 4× CPU has a p95 of 17.6 ms (was 41.7 ms) with no long tasks.
  - *Not verified:* the far-side shading and the onion-skin trigger on real YOLO footage.
- **The simulation, phase 2: "Lit room" and a live log (owner, 2026-12-04).** After web research
  (`scratchpad/sim2/research-*.md`: about 30 products surveyed, 80 sources on placement, measured
  rendering costs) and three rendered directions, the owner chose A and "stage + live log".
  - *Renderer (`liveStage.ts`):* paper-white tapered bodies with a waist, neck and sphere head,
    lit from above left, sized from the torso so sitting never thins anyone; the posture on the floor
    (additive light pool, 2 px ring, contact shadow, a seat shadow under anyone seated); amber floor
    pulses and a five-word chip for moments; conversations as a dotted arc on the floor; a 1€ display
    filter (shimmer at rest 0.87 → 0.30 px, one frame of lag). New API: `focus`, `chipAt(now, take)`;
    `view` on `LiveSource` frames the sample about 1.4× closer (real data shows the whole frame).
    No `shadowBlur` or `ctx.filter`; about 0.55 ms of script per frame for five people. The object
    boxes (laptop, phone) are no longer drawn; the activity stays in the labels.
  - *Layout:* the landing's teaser is an ink stage (two thirds) beside a paper log of the same
    height; four chapters (Comes in · Takes a call · Steps away · Phone again) with Pause, Previous
    and Next; a 41.5 s loop whose first row prints at 2.7 s; it plays only when seen, holds while the
    pointer or focus is inside, and rests on Replay after three untouched loops. Phones: stage,
    controls, newest three rows. Reduced motion: no autoplay, a captioned still and the full log.
    No JS: the still and all 20 rows as HTML. The dashboard's Right now gets the same stage and a
    paper panel of the newest five rows (sample: the baked rows; live: the live log's own rows).
  - *Story:* P5 leaves the conversation at 56 s, waits at the back of the room and rejoins P4 at
    73.5 s (CMU 82_08 for the waiting stance). The rows are baked from the monitor's own rules: 20
    per pass. `tests/live.test.ts`: "exactly one conversation" became "never more than one, exactly
    one at the wrap, and at least 75% of the time" (the pair is apart for 17 s by design).
  - *Coordinator fixes:* the log's time column shows when a row's stretch ended (the moment it can
    print), so it reads in order; the no-JS picture was re-rendered at the stage's own size at 2×
    (its labels were unreadable at 1920 CSS px shrunk to 540); without JavaScript the header kept a
    transparent background on desktop and its light words vanished over paper sections (pre-existing;
    it now keeps its ink at every width).
  - *Checked on the build (coordinator):* `astro check` 0 errors; `npm test` 28/28; gate PASS;
    `sample_rules.py` 100% on every person and label (PASS); e2e 40/40; axe 0 violations on all
    three pages at 1440 and 390, with motion and reduced motion; the whole landing at 4× CPU, three
    runs: p95 25.1–25.5 ms, no long tasks, layout shift 0.
- **Landing restructure after the self-rating (owner, 2026-12-05).** Order: hero, A whole morning,
  the live preview, How it works, Seven things it notices, Results, Privacy, the closing, FAQ (ink
  and paper still alternate). Removed: the hero's act labels, the section labels over the live
  preview, Results, Privacy and the FAQ, the numbers of the privacy statements (now a plain list) and
  of the FAQ. New: `Closing.astro` ("Try it on a made-up day." with its brackets, the sample button,
  "Open your dashboard" and "Get started" as links), replacing the three pictured cards. The menu
  lists How it works before Capabilities; the e2e menu test was updated for that order on purpose.
  Checked on the build: `astro check` 0 errors; `npm test` 28/28; gate PASS; e2e 40/40; axe 0
  violations (three pages, 1440 and 390, motion and reduced); whole landing at 4× CPU, three runs:
  p95 25.0–25.3 ms, no long tasks, layout shift 0; 722 words in the landing's main.
- **The live view became the hero (owner, 2026-12-05).** `Hero.astro` renders `DashboardTeaser hero`:
  an h1 in two lines (sized so "It writes down what happened," fits its eight columns), one
  sentence and the sample button on the right, then the stage and the log. The stage's column is
  two thirds of the width or, on a short screen, (100svh - header - 19rem) at 16:9, the log taking
  the rest. Whole stage in the first screen, measured: 1440 × 900 (canvas ends at 844), 1366 × 768
  (731), 1280 × 800 (754), 1280 × 720 (674), 1920 × 1080 (902), 1024 × 768 (671), 390 × 844 (707).
  The log title is an h2 under the hero's h1 (the gate's heading order). `HeroStory.astro` is now
  the film section after "A whole morning" (h2 "It starts with a picture.", no buttons, section
  padding, a ResizeObserver re-measures its pin points). Order: hero, A whole morning, the film,
  How it works, Seven things, Results, Privacy, the closing, FAQ. The e2e hero test now asks for the
  button and the live view in the first screen, and checks the film after #how.
  Checked on the build: `astro check` 0 errors; `npm test` 28/28; gate PASS; e2e 40/40; axe 0
  violations (three pages, 1440 and 390, motion and reduced); whole landing at 4× CPU, three runs:
  p95 25.4–25.6 ms, no long tasks while scrolling, layout shift 0.0002; at load, 4×, the long tasks
  total about 620–650 ms with or without the simulation chunk (it adds none measurably).
- **One "How it works" (owner, 2026-12-05).** The film (HeroStory.astro, id `how`) absorbed the five
  steps: act 1 "...a box and a number, never a name", act 2 "Phones and computers near them are
  found too", act 3 "Plain rules turn all that into rows: ...". HowItWorks.astro is off the page
  (kept in the repo). The film's re-measure on page growth is now an idle read of its place only
  (the flights are measured again only when the film itself resizes). Order: hero, A whole morning,
  How it works, Results, Seven things it notices, FAQ, Privacy, the closing; menu How it works,
  Results, Capabilities, Privacy (e2e menu test and the film's "after" point, now #results, updated).
  Checked on the build: `astro check` 0 errors; `npm test` 28/28; gate PASS; e2e 40/40; axe 0
  violations; 671 words, 9,281 px at 1440. Whole landing at 4× CPU, the jury's scroll: p95
  25.1–26.4 ms over 16 runs; in about half of them one task of 50–85 ms at the first wheel, while the
  live hero is on screen. A trace puts most of it in the frame's commit and (headless, software)
  raster; scripts in it come to 3–9 ms. Tried and reverted: announcing the morning's room after the
  next frame (worse, 61–85 ms). Not a measured problem in a GPU-rastered browser; not proven either.
- **Each idea once (owner, 2026-12-05).** HeroStory.astro is a two-act film (picture, stick figures)
  right after the hero; act 3 and its flights are gone (StoryVisual's scale still runs to 1, the film
  stops at 0.5; its act marker shows 01 02 and its bar fills over two acts). The film's background
  starts on the hero's ink so the two dark sections meet without a step. DayTimeline's caption is
  the bridge "Plain rules turn what it sees into rows." The header's sample button hides while a
  `[data-sample-cta]` button (hero, closing) intersects the viewport (Layout.astro, one
  IntersectionObserver; opacity and visibility, none under reduced motion). The footer line is
  "Roomlog". FAQS.home: SITTING_AND_CALL and CAMERAS (shared consts, also on their own pages),
  hardware, commercial use. e2e: the hero test checks two acts, the film's "after" point at #log,
  and the header's button hidden at the top.
