# Accessibility report, round 4 (2026-11-14)

Replaces round 3 (2026-11-13). Round 3's status is listed under "Round 3 status" below; its full text is kept outside the repository at `<session scratchpad>/agents/a11y4/A11Y_REPORT.round3.bak.md`. (`web/` is untracked, so git has no copy.)

## Scope

- **Target:** the frozen snapshot at `http://127.0.0.1:8790/`, served by `serve_dashboard.py --site …/scratchpad/snapshot/site --runs …/scratchpad/snapshot/runs` (PID 71587, started 23:04:37).
- **Build:** byte-identical to `web/dist`, built 23:04. `shasum` of the three `index.html` files matched (`4938ab32…`, `5a3f0a6d…`, `309ba2a5…`).
- **URLs:** `/`, `/get-started/`, `/dashboard/` (live API at `/api/`, empty runs folder, so the live empty state), and `/dashboard/?sample`.
- **Standard:** WCAG 2.1 AA, plus WCAG 2.2 AA notes (2.4.11, 2.5.8) and `meta/SITE_STANDARDS.md` §3–4. One theme.

**The source moved during the audit.** It was unchanged from 23:05 to 23:41 (hash diff empty). From 23:45 another agent edited `Hero.astro`, `DayTimeline.astro`, `CtaBand.astro`, `SetupCheck.astro`, `PageHero.astro`, `pages/index.astro`, `styles/global.css` and `styles/dashboard.css`.
- Findings describe the **snapshot**.
- Unless a finding says "Fixed in source", its cause was still present in the source at 23:47.
- Line numbers are as of 23:47. The quoted selectors and code are the stable reference.
- Two findings (F1, F13) are already fixed in the unbuilt source. Re-verify them after the next build.

## Method

Playwright 1.59.1 with Chromium 147.0.7727.15.
- **Accessibility tree:** DOM queries plus CDP accessibility trees.
- **Keyboard walks:** forward and backward walks, with a focused-versus-blurred screenshot diff at every stop. This shows that focus visibly changes something and measures the ring against what it replaced. A grid hit-test at each stop checks whether the fixed header or the sticky bar covers the element, and outline clipping by `overflow` ancestors is detected.
- **Contrast:** measured on the composed background. A full-page screenshot is taken with all text made transparent, then sampled under every line box. Ancestor opacity and alpha are composited, and lazy images are forced to load so the photos are real. Header states were measured on viewport screenshots.
- **Motion:** `document.getAnimations()` sweeps.
- **Viewports and modes:** `reducedMotion: 'reduce'` and `'no-preference'`; `javaScriptEnabled: false`; a 390 px touch viewport (`isMobile`, `hasTouch`); reflow at 320/375/414/768/1024/1440; WCAG text-spacing overrides.

Not used:
- **Lighthouse was not run.**
- **No real screen reader was used.** "Announced" below means "exposed through ARIA or a live region in the accessibility tree".

**axe-core 4.13.0 was run** with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`. That made 20 runs: 4 URLs plus the dashboard with twins open, at 1440 and 390, with motion reduced and allowed.

**Evidence folder** (scripts, outputs, screenshots): `<session scratchpad>/agents/a11y4/`. Below, `out/x.txt` and `shots/y.png` are relative to it. Each script is named after its output file (`tour.js` → `out/tour-1440.txt`).

**Gate.** `GATE_DIST=<snapshot> node scripts/gate.mjs` gives `gate: 3 pages, 0 blocker(s), 0 warning(s) → PASS`. The gate checks none of the findings below, so under `web/CLAUDE.md` §1 none of them is a formal BLOCKER. The three **Major** findings are the accessibility release blockers.

**Severity.**
- **Major:** blocks or seriously degrades a main task for one user group, or a Level A failure on every page.
- **Minor:** an AA failure with a workaround or limited reach, or a broken house standard.
- **Nit:** best practice.

**Totals:** 3 Major, 13 Minor, 6 Nit. axe found 1 violation (F4).

## Findings

| # | Severity | Page | Finding | Evidence | Fix |
|---|---|---|---|---|---|
| F1 | **Major** | `/` hero with reduced motion: text fails at 390 and 768 px (measured); the box overlap reaches 1360 px | **With reduced motion on, the hero loses its phone and tablet layout, and the h1, lead and trust chips sit on the photo.** `Hero.astro`'s `<style>` had two unclosed braces. The compiler closed them at the end, so every responsive hero rule (769–1360, 769–1180, 769–1023, ≤ 600, ≤ 768) is nested inside `@media (prefers-reduced-motion: no-preference)`. WCAG 1.4.3. The HUD chips "P5 standing \| on a call" and "P7 walking" also cross the h1. **Fixed in source at 23:45, not built.** | Compiled `_astro/index.3ipIrYbi.css`: `@media (prefers-reduced-motion:no-preference){…@media (width<=768px){…}}}}`. Brace count at audit time: `Hero.astro: open 59 close 57`.<br>`out/heroshot.txt` @390, reduced: `.hero__media 0,0 390x860`, `padding-top 104px`. With motion: `0,64 390x300`, `330px`.<br>`out/contrast-hero-390.txt`, reduced: trust chip "things it tells apart" **3.76** (p10 3.39, 12 px); lead p10 **1.23** (min 1.09); accent line p10 **1.48** (min 1.11). With motion: 0 failures (lead 9.28, chips 10.52).<br>`out/contrast-hero-mid.txt` @768, reduced: h1 p10 **2.22**, lead min **1.21**, "frames kept…" p10 3.33.<br>`out/tab-home-390.txt`: hero CTA ring **1.05** on one side.<br>Screenshots: `shots/hero-390-reduce.png` vs `hero-390-no-preference.png`, `hero-768-reduce.png`, `hero-1024-reduce.png` (P3 box under the accent line and lead). | Already done in source: the reduced-motion block now closes after the hero and HUD animations, the stray `@media (max-width: 960px) {` is gone, and every layout query is top-level. Rebuild, then re-run `node contrast.js / 390 reduce` and `node contrast.js / 768 reduce`. To stop a repeat, add a brace-balance check to `scripts/gate.mjs`. The one-off check that found this (Python, `{`/`}` count per `<style>` block) reported only `Hero.astro` (−2) and `DayTimeline.astro` (−1, harmless last block). |
| F2 | **Major** | `/` room tour; also GlyphField backgrounds and the CTA rings on `/` and `/get-started/` | **"Pause the tour" stops only the auto-advance. The room keeps moving**: five infinite animations run after a pause (march, orbit, sway, tap hint, and the active capability's loop), and three or four after a click has stopped the tour. Only the OS reduced-motion setting stops them, and that is not a mechanism the content provides. WCAG 2.2.2 (Level A). GlyphField (`gf-tilt`, infinite, 14–26 s per swing) and `ring-breathe` (infinite in the snapshot; 3 × 7 s = 21 s in the 23:45 source) have no control at all. | `out/tour-1440.txt` H, 3 s after Enter on pause: `rt-sway(∞ 6000ms) plant, rt-bob(∞ 700ms) walker, rt-march(∞ 1000ms) HUD outline, rt-orbit(∞ 18000ms), rt-radar(∞ 1800ms) tap hint`. The tour itself stayed paused for 8 s.<br>Still running after a click picked each capability: phone-use `rt-glow ∞`, phone-calls `rt-wave ∞`, computer-work `rt-type ∞`, plus march, orbit and sway everywhere.<br>`out/motion.txt` (motion allowed): `gf-tilt@gf__g(∞)`, `ring-breathe(∞)`. Reduced motion: `running at the end: 0` on all 4 URLs. | **`RoomTour.astro`, ambient loops: run them only while the tour runs**, by adding `.is-auto` to the selector:<br>L481 `.rt.is-auto.is-visible .rt__halo.is-on :global(.hud-box > rect:first-child)`<br>L482 `.rt.is-auto.is-visible .rt__spot.is-on .rt__orbit`<br>L483 `.rt.is-auto.is-visible .rt__plant`<br>L485 `.rt.is-auto.is-visible:not(.is-touched) .rt__tap::after`<br>**Acting loops: make them finite, ≤ 5 s:**<br>L490 `rt-bob 700ms ease-in-out 6 alternate`<br>L496 `rt-glow 1.6s ease-in-out 3`<br>L498 `rt-wave 1.4s ease-out 3`<br>L501 `rt-type 2.4s steps(8, end) 2`, with the `--2`/`--3` delays cut to 0.1 s and 0.2 s.<br>**Elsewhere:** `GlyphField.astro` L60, drop the loop (static glyphs) or cap it at ≤ 5 s. `CtaBand.astro` L112, `ring-breathe 5s ease-in-out 1`. |
| F3 | **Major** | `/` room tour | **Keyboard focus stops holding the tour once the pointer also passes over it. The card that holds focus can then vanish, and focus falls to `<body>`.** Hover and focus share one `held` flag (L295, L337–340), so `pointerleave` clears it while focus is still inside. WCAG 2.4.3, 2.4.7, and the spec's "stops for focus". This hits keyboard users who also touch the mouse or touchpad, and magnifier users who pan with the mouse. | `out/tour-1440.txt` (instant scroll, pointer parked outside):<br>**D1:** focus on the Posture tab, pointer crosses the room and leaves → advance at 6.3 s. Focus stays on `#rt-tab-posture`, now `aria-selected=false`, while "Sit down / stand up" is selected.<br>**D2:** focus on the active card's "Where it stops, and what it uses" summary, pointer crosses → advance at 6.3 s, card hidden, `focus: BODY`.<br>Controls: **B**, focus only: no advance in 9 s. **C**, hover only: no advance in 9 s. **A**, focus outside the tour: two advances (≈ 7 s each), focus never moved. | `RoomTour.astro`: L295 becomes `let visible = false, hovered = false, focused = false, stopped = still;`.<br>L337–340: `pointerenter` → `hovered = true`; `pointerleave` → `hovered = false`; `focusin` → `focused = true`; `focusout` (relatedTarget outside) → `focused = false`.<br>L345: `if (!stopped && visible && !hovered && !focused)`. |
| F4 | Minor | `/` room tour | **All six tabs point `aria-controls` at ids that do not exist** (`rt-panel-*`; the panels are `cap-*`), so no tab is tied to its panel. WCAG 1.3.1 and 4.1.2. This is the only axe violation on any URL. | `out/axe.txt`: `aria-valid-attr-value [critical] #rt-tab-posture … aria-controls="rt-panel-posture"` (axe flags only the selected tab) on `/` at 1440 and 390, both motion modes.<br>`out/structure.txt`: `broken idrefs (6)`; `tabpanels: cap-posture … controlledBy=NONE`. | `RoomTour.astro` L220: ``aria-controls={`cap-${c.id}`}``. |
| F5 | Minor | All pages, first ≈ 1.34 s (≈ 0.74 s on the dashboard) | **The load intro hides the focused skip link.** `.pl` has z-index 90 and `.skip-link` has 80. A keyboard user who presses Tab at once sees an unreadable blur. WCAG 2.4.7 and 2.4.11 (2.2), transient. Otherwise the intro is clean: `aria-hidden`, `pointer-events: none`, no focus trap, and absent under reduced motion. | `out/overlay.txt`, Tab at +150/+450/+900 ms on `/`: focus on the skip link, `.pl opacity=1 visibility=visible z=90 (skip z=80)`. On screen the ring vs its surroundings measures **1.08**. At +2500 ms the link fill is `#ffffff`.<br>Screenshots: `shots/skip-_-450.png` vs `skip-_-2500.png`.<br>AX tree during the intro: first node `link:"Skip to content"`. `elementFromPoint(700,450)` returns page content. Enter → `MAIN#main-content`. Reduced motion: `.pl display=none`, first Tab is the skip link. | `Layout.astro` L104: `if (!still) { d.classList.add('pl-on'); addEventListener('keydown', function () { d.classList.remove('pl-on'); }, { once: true, capture: true }); }`.<br>Also `global.css` `.skip-link` (L127–128): `z-index: calc(var(--z-overlay) + 20);`. |
| F6 | Minor | `/` room tour | **The pause button misreports its state.** Under reduced motion it reads "Pause the tour, not pressed" although nothing runs. After one press it reads "Play the tour, pressed", and further presses do nothing. With motion on, the name and `aria-pressed` change together ("Play the tour, toggle button, pressed"), which breaks the house rule that toggles keep a fixed label. WCAG 4.1.2. | `out/tour-1440.txt` I (reduced motion): start `pause:"false/Pause the tour"`; after one press `true/"Play the tour"`; after two presses still `true/"Play the tour"`, tour still not running. E, H: the label flips together with the pressed state. | After L296: `pause.hidden = still;`.<br>Delete `pause.setAttribute('aria-label', …)` in `stop()` (L319) and in the click handler (L334), so the name stays "Pause the tour" and `aria-pressed` carries the state. |
| F7 | Minor | `/` room tour | **A card disclosure opened with the mouse disappears within 7 s** once the pointer leaves the tour. Opening "Where it stops, and what it uses" does not stop the tour. Related to WCAG 2.2.2. | `out/tour-1440.txt` J: `opened details: true`, then a click outside → advance at 6.4 s; the card changed from `cap-posture` to `cap-sit-down-stand-up`. | `RoomTour.astro` script: `tour.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) stop(); }));` |
| F8 | Minor | `/` ≤ 700 px | **The focused room-tour tab loses three sides of its focus ring**, clipped by the tab strip's `overflow-x: auto`. On the selected (dark) tab only a sliver on the right remains. WCAG 2.4.7 (weak indicator) and 1.4.11. | `out/tab-home-390.txt` stop 7: `CLIPPED top+bottom+left by div.rt__tabs … changed 287px`. At 1440 the full ring changes 1022 px, all four sides 5.88–6.35.<br>Screenshots: `shots/focus-tour-tab-390.png` vs `focus-tour-tab-1440.png`. | `RoomTour.astro`, ≤ 700 px block (L538): add `padding: 6px 6px 8px; margin: -6px; scroll-padding-inline: 6px;` to `.rt__tabs`. |
| F9 | Minor | `/`, `/get-started/` FAQ | **`.faq__list { overflow: hidden }` clips the question focus ring.** Middle rows keep only the top and bottom 3 px lines. The first row keeps only a bottom line, which reads like a divider; the last row keeps only a top line. WCAG 2.4.7 (weak). | `out/tab-home-1440.txt` stops 21–27 (and 7 rows in each of the other three walks): `CLIPPED top+left+right by div.faq__list`; the visible sides measure 6.71.<br>Screenshot: `shots/focus-faq-first-1440.png`. | `Faq.astro`: add `summary:focus-visible { outline-offset: -4px; border-radius: calc(var(--radius-lg) - 6px); }`. The inset ring is `#1d5f96` on white, 6.71. |
| F10 | Minor | `/dashboard/?sample` ≤ 1000 px | **Sticky section bar: the focus ring is clipped top and bottom by the `ul` scroller (only the curved ends remain), and a partly visible link is not scrolled into view.** On Tab, "How counted" stays 42 % outside the strip; on Shift+Tab, "Activity" is 67 % hidden. WCAG 2.4.7 (weak). 2.4.11 passes, since no stop was entirely hidden. Following a bar link is fine. | `out/tab-dashs-390.txt` stops 7–13: `CLIPPED top+bottom by ul.`, changed 177–356 px.<br>`out/dash.txt`: `focused "How counted": box 300,477,115,40 ul visible 27–367 … PARTLY OUTSIDE the strip`.<br>`out/tab-dashs-back-390.txt` stop 73: `COVERED 67%`.<br>Screenshots: `shots/dashnav-390-How_counted.png`, `dashnav-390-Activity.png`. | `dashboard.css`: `.dash-nav a:focus-visible { outline-offset: -3px; }` (inset `#1d5f96` on the white bar, 6.71).<br>`dashboard.ts`, in `wire()`: `$('#dash-nav ul').addEventListener('focusin', (e) => (e.target as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' }));`. |
| F11 | Minor | `/dashboard/?sample` ≤ 560 px | **"CSV" and "Report" disappear on narrow screens** (`.dash-nav__actions { display: none; }`, `dashboard.css` L516), and no other control exports the data. This is loss of functionality at 320 CSS px, i.e. 400 % zoom. WCAG 1.4.10. | `out/reflow.txt`: `[320 functions: export:HIDDEN(none) print:HIDDEN(none)]` in both motion modes. `#export-group` (`dashboard/index.astro` L54) is an empty `<span>`. | Put two `btn-band` buttons (`data-action="export"` with label "CSV", `data-action="print"` with label "Report") inside `#export-group` in `dashboard/index.astro` L54. Add `@media (min-width: 561px) { #export-group { display: none !important; } }` to `dashboard.css`. The script already binds every `[data-action=export\|print]` (`dashboard.ts` L1528–1529) and shows `#export-group` when there is data (L1376). |
| F12 | Minor | `/dashboard/` live empty state: cut at 320, 390 and 768 px (measured); fits at 1440 | **The runs path and the sentence after it are cut off, with no scrollbar.** `:not(pre) > code { white-space: nowrap }` (`global.css` L121) and the flex item's `min-width: auto` widen the `<p>` to the path's length. `#main-content { overflow-x: clip }` then hides the rest. WCAG 1.4.10. My reflow scan said "ok" because the overflow is clipped rather than scrollable. | `out/livepath.txt`: @390, `code 61–1210 (124 chars) … cut off past the viewport: 820 px`; @768, 448 px.<br>Screenshot: `shots/livepath-390.png` ("…Volumes-Pro", "…write its first eve").<br>`out/spacing.txt` @1440 with WCAG text spacing: `main … 1558x991>1440x991`.<br>The snapshot path is 124 characters. A typical absolute path of 40–80 characters still overflows at 320–390 px. | `dashboard.css`: `.empty__live p { min-width: 0; }` and `#live-path { white-space: normal; overflow-wrap: anywhere; }`. |
| F13 | Minor | `/` phones, motion allowed | **The hero's photo credit ("Generated illustration · boxes drawn…", the AI-disclosure label) and the "Office activity monitor" eyebrow print over each other.** This breaks SITE_STANDARDS §4 ("labels must not collide; check at 1440 and 390 px"). **Fixed in source at 23:45**: the credit moved to the photo's top corner on one line. | `out/credit.txt`: overlap **234×36 px** at 320, 375, 390 and 414; 69×25 px at 600.<br>Screenshot: `shots/credit-eyebrow-375.png`. | Done in source (`Hero.astro` ≤ 768 px block). After the build, check that the new one-line credit (`text-overflow: ellipsis`) is not truncated at 320 px. |
| F14 | Minor | `/get-started/` setup check | **(a)** Each question's description already contains the error "Pick one answer to continue." before any mistake: `aria-describedby` lists the hidden error, and referenced hidden text still counts. **(b)** "Copy" → "Copied" is never announced. WCAG 1.3.1 and 3.3.1 for (a); 4.1.3 for (b). | `out/setup.txt` @1440 and @390, before any error: `group name="Question 1 of 4: What will it watch?" description="Where the picture comes from … Pick one answer to continue."`.<br>`Copy (Enter) → label "Copied"; inside a live region: false; #check-announce "Your command is ready…"`. | `SetupCheck.astro` L35: ``aria-describedby={`hint-${q.id}`}``. In the Next handler, add `` err-${id}`` when showing the error and remove it on `err.hidden = true`.<br>After `label.textContent = 'Copied'` (`SetupCheck.astro` ≈ L270 and `get-started/index.astro` L240), add `document.getElementById('check-announce')!.textContent = 'Copied to the clipboard.';`. |
| F15 | Minor (house) | `/dashboard/?sample` | **Chart axis ticks and lane labels are 11 px**, below the house minimum of 12 px. They are exposed text, at 5.6:1. | `out/axisfont.txt`, at 1440 and 390: `axis-text css 11px rendered 11.0px` ×36, `lane-label css 11px` ×2. The same in `out/fonts.txt`. | `dashboard.css` L305 and L306: `font-size: 12px;`. |
| F16 | Minor | `/get-started/` ≤ 900 px, top of page | **The header's focus ring over the photo measures 2.65–2.96 against it** (brand link). The ≤ 900 px scrim drops the desktop's top band. WCAG 1.4.11 for the indicator. The header text and menu icon pass (icon ≥ 4.89). | `out/tab-gs-390.txt` stop 1: `RING<3 (2.65) a.brand "Roomlog, home" … t:2.65 b:2.91 l:2.76 r:2.96`.<br>Other header rings over the hero photos pass, but only just, on their weakest side: menu button on `/get-started/` at 390 **3.06**; "Open the dashboard" on `/get-started/` at 1440 **3.07**; "Get started" on `/` at 1440 **3.26** (`out/tab-*.txt`).<br>`out/header.txt`: menu icon 5.95 (min 4.89). | `PageHero.astro`, ≤ 900 px block (`.phero--photo .phero__scrim`, ≈ L125): prepend `linear-gradient(180deg, rgb(10 22 34 / 0.8), transparent 140px),` to the background.<br>For all header rings over photos, also add `global.css` `.site-header :focus-visible { box-shadow: 0 0 0 8px rgb(var(--ink-rgb) / 0.85); }`, which gives the ring a dark backing (`#9cc9ec` on ink 0.85 over white ≈ 6:1, computed, not measured). Re-measure. |
| N1 | Nit (carry-over) | `/`, JavaScript off | **11 `role="tabpanel"` elements without tabs**: 6 tour cards, plus 5 Results panels that are also Tab stops. | `out/nojs.txt`: `tablists: Six things it tells apart:hidden, Detection problem:hidden; visible role=tabpanel: cap-posture … panel-tuning(tabindex=0)`. The JS-off walk stops on `div#panel-sit[tabpanel]` … `div#panel-tuning[tabpanel]`. | Set `role`, `tabindex` and `aria-labelledby` from the scripts, not the markup: `RoomTour.astro` L240 and `Results.astro` L57. |
| N2 | Nit | `/get-started/` | **The headings jump from h2 to h4** ("Build your command" → "The source first"), because the result's h3 is hidden until the check finishes. | `out/structure.txt`: `heading skips: H2→H4 "The source first"`. | `SetupCheck.astro` L93: `<h4>` → `<h3>`, and L152 `.logic h4` → `.logic h3`. |
| N3 | Nit | `/dashboard/*` event log; `/` "What it keeps" | **The kind glyphs are read aloud** ("black diamond moment"). Kinds are told apart by glyph and word, so 1.4.1 passes. | `out/charts.txt`: `first kind cell AX: cell:"◆ moment"`. `out/dash.txt`: 25 cells such as `"▶arrived" "■posture" "▬activity" "◆moment" "◀left"`. | `dashboard.css` L346–352: `content: '◆' / '';` (and likewise for the others). `DayTimeline.astro` L179: `content: '▸ ' / '';`. |
| N4 | Nit (house) | `/` | **Illustration labels below 12 px.** They are `aria-hidden` text in images, so WCAG is not affected. | `out/fonts.txt`: room tour HUD chip **11.6 px** at 1440; the "What it keeps" photo chip "P3 sitting \| working" **10.3 px** at 390. | `RoomTour.astro`: HudBox `s={0.72}` → `0.75`. Hide the DayTimeline chip below 480 px, as the hero does. |
| N5 | Nit (house) | `/dashboard/?sample` @390 touch | **Controls are 34–41 px tall**, against the house rule of ≥ 44 px. All are ≥ 24 px, so 2.5.8 passes. | `out/targets.txt`: section links 40, "Table view" 40, segmented buttons 36–40, "Show" 59×35, person rows 34; header and footer logo links 29 and 32. | `@media (pointer: coarse) { .dash-nav a, .btn-sm, .seg-tabs button, .insight-item__show { min-height: 44px; } }` |
| N6 | Nit (carry-over N7) | All pages | **The skip link's ring measures 1.81–2.70 against the dark hero.** The white chip is itself the indicator. | `out/tab-*.txt` stop 0: `RING<3 (2.67)` at 1440, 1.81–2.16 at 390. | `global.css`: `.skip-link:focus-visible { outline-color: var(--ink-accent); }`. |

## Round 3 status

**Fixed and verified this round:**
1. Focus kept through a redraw. `out/regress.txt`: resize 1440 → 1180 keeps focus on `svg.trend-svg`, `g.person-row sample-cam-A|1` and the camera toggle.
2. The live badge no longer floods screen readers. `out/dash.txt`: 18 badge text changes in 20 s and 0 `#announce` changes. Pause announces "Live updates paused.".
3. The footer brand link is named "Roomlog, home". axe at 390 reports no `link-name`.
4. The trend chart is a `slider` with `valuetext`, and its tooltip opens on focus (`out/charts.txt`).
5. Person rows have no duplicate description.
6. The heat strip has a twin (`[data-twin="sources"]` with `#heat-table`). The twin was not exercised.
7. The terminal "Copy" ring measures 11.30 (`out/tab-gs-1440.txt`).
8. No new clipping under text spacing on the dashboard (`out/spacing.txt`).
9. The pressed metric button is ink with white text, 16.20 against the track (`out/r3status.txt`).
10. The Pause toggle keeps its label.
11. The live dot stops when paused.
12. A filter change is announced: "Showing sample-cam-A. Busiest 6:34…".
13. Without JavaScript the header is `absolute` at ≤ 1023 px.
14. Without JavaScript there are no inert buttons: 0 visible.
16. Landmark names are distinct ("People" section, "People table" region).
17. The "Table view" toggles are described by their panel title.
18. Breadcrumb separators are no longer read (`out/r3status.txt`).
- N4: the photo alt texts start with "Generated illustration:".
- N5: Escape closes the menu and returns focus (`out/header.txt`).

**Still open:**
- 15, now N1.

**Not re-checked this round:**
- N1, the 100 % bar widths.
- N2, series identity by colour.
- N3, borders of the band controls.
- N6, the stale-state opacity.

## What passed (with the command that showed it)

- **axe-core 4.13.0** (`node axe.js` → `out/axe.txt`): 0 violations on `/get-started/`, `/dashboard/` and `/dashboard/?sample` (also with every twin and disclosure open), at 1440 and 390, both motion modes. On `/` the only violation is F4. The `color-contrast` "incomplete" results (27–764, from gradients and photos) are covered by the pixel method.
- **Structure** (`node structure.js` → `out/structure.txt`):
  - `lang="en"` and exactly one h1 on every URL.
  - No skipped heading levels except N2.
  - Landmarks: banner, main, contentinfo, and the named navs "Main", "Breadcrumb", "Dashboard sections", "On the overview", "Tools", "Code".
  - No duplicate ids. Every `<img>` has alt. No visible SVG is exposed without a name; the dashboard's 3 exposed SVGs are a named slider and groups.
- **Skip link** (`node overlay.js`): it is the first Tab stop on a fresh load on all 4 URLs and in both motion modes, and Enter moves focus to `MAIN#main-content`.
- **Load intro**: it never traps focus and never hides the skip link from assistive technology (first AX node during the intro is `link:"Skip to content"`; `.pl` is `aria-hidden`). It never takes a click (`pointer-events: none`). It ends by 1.34 s (0.74 s on the dashboard), and under reduced motion it is not shown at all. Its only defect is F5.
- **Room tour**:
  - `role=tablist` with label "Six things it tells apart".
  - Roving tabindex with exactly one `tabindex=0`. ArrowLeft/Right/Up/Down, Home and End move both selection and focus, wrapping (G).
  - Tab order runs selected tab → pause → the card's disclosure → the next section (G).
  - The auto-advance (about 7 s per step, 7.1 s measured) never moved focus that was outside the tour (A).
  - Focus inside the tour holds it (B). Hover holds it (C). Clicking a tab or a spot stops it for good (E, F).
  - The SVG is `aria-hidden` and `focusable=false`. The spots (16 px at 390, 29 px at 1440) are pointer-only, but the tabs do the same job, so 2.1.1 and 2.5.8 pass.
  - Reduced motion: no auto-advance in 9 s and 0 running animations (I).
  - The card status badge ("Not tested yet", white on `#3c5265`) measures 8.12.
- **Focus visible** (`node tabwalk.js` for each URL at 1440 and 390, plus backward walks on `/dashboard/?sample` → `out/tab-*.txt`):
  - 543 stops in total. Every one changed visibly when focused (`NOFOCUS: 0`); the only stop with no measured change is the final `<body>` stop, where focus leaves the page.
  - No stop was entirely covered by the fixed header or the sticky bar (`COVERED 100%: 0`); 2.4.11 passes apart from F5.
  - Rings against what they replace, on their weakest side: on-ink rings `#9cc9ec` measure 3.06–11.30 (n = 216); light rings `#1d5f96` measure 3.47–6.71 (n = 190). The weakest passing ones are header rings over the hero photos (3.06–3.70; see F16).
  - Exceptions: F8, F9, F10, F16, N6. The one-sided 2.72 where a ring touches a pressed ink segment has ≥ 5.96 on its other sides.
- **Keyboard**:
  - Mobile menu (`out/header.txt`): Enter opens it with focus on the first link; Escape closes it and returns focus to the button; Tab past the last link closes it.
  - Setup check (`out/setup.txt`): Tab reaches the radio group; arrows move the choice; "Next" with no answer shows the error, announces it and returns focus to the radios; finishing moves focus to the "Your starting command" region and announces the command; "Edit answers" keeps the answers.
  - FAQ (`out/charts.txt`): exposed as disclosure buttons with `expanded`; Enter and Space toggle.
  - Sticky bar (`out/dash.txt`): following any section link puts its heading clear of the bar at 1440 and 390 (heading top ≥ bar bottom + 13 px), and the next Tab lands inside that section.
  - Dashboard toggles keep fixed labels and use `aria-pressed`. Sorting sets `aria-sort` and announces ("People sorted by time in view, descending."), and focus stays on the header.
- **Contrast on composed backgrounds** (`node contrast.js` for 4 URLs × 1440/390 × both motion modes, plus twins → `out/contrast-all.txt`):
  - With motion allowed: 0 non-decorative failures on all 4 URLs at 1440 and 390. With reduced motion: only F1's hero text at 390 (768 px is measured under F1).
  - The 390 px footer result (2.36 / 1.08) is a capture artifact. A viewport screenshot (`shots/footer-390-mobile.png`, `out/footer.txt`) shows the footer base on ink.
  - **Photo credits** on the real photos: hero 11.06–13.15, "What it keeps" 8.23–8.49, Privacy 6.16–11.33, Get started 13.21–16.67.
  - **Ink bands**: footer note 6.57–6.92; "How it works" note 6.20–7.12.
  - **Dashboard**: band origin badge 6.02–7.50; insight 8.20; privacy line 8.38; ribbon text 6.43–8.02 (decorative, `aria-hidden`); key-figure strip 5.60 (labels) to 7.24 (hero tile value); "Show" 6.07.
  - **Header in every state** (`out/header.txt`): transparent at the top of each page, lowest "Get started" over the hero ceiling at 7.03 (min 5.97); scrolled capsule 10.43–16.82; menu open 12.25–13.40; menu icon ≥ 4.89.
  - The setup check's radio dot (unchecked border) measures 3.13 against the option and 3.34 against its fill.
  - The ribbon is `aria-hidden` with 0 focusables, and its figures are repeated in the key figures ("Busiest moment 5 … at 6:34 on sample-cam-A").
- **Reflow** (`node layout.js reflow` → `out/reflow.txt`): no horizontal scroll at 320/375/414/768/1024/1440 on any URL in either motion mode. Exceptions: F11 and F12, which are clipping rather than scrolling.
- **Text spacing** (`out/spacing.txt`): no new clipping except F12. The room tour tabs do not clip.
- **Reduced motion** (`node motion.js` → `out/motion.txt`): 0 running animations and no text below 0.2 opacity on all 4 URLs after a full scroll. Exception: the F1 layout.
- **JavaScript off** (`node nojs.js` → `out/nojs.txt`):
  - No text hidden at opacity 0; all 6 tour cards stack; 0 inert buttons; nav links visible.
  - Notes are present on the setup check and the dashboard.
  - At ≤ 1023 px the header is `absolute` (37 % of a 320 × 640 screen at the top, then it scrolls away).
- **Targets** (`node layout.js targets` @390 touch): every target is ≥ 24 px or meets the spacing exception. The tour spots are 16 px but have equivalent tabs; the "Home" crumb is 38×19 and inline. 2.5.8 passes.
- **Charts** (`out/charts.txt`): the trend chart is a keyboard slider with `valuetext` and a tooltip on focus that Escape hides; person rows show their tooltip on focus; every panel has a table twin; kinds and posture use word plus glyph or legend.

## Prioritised fix list

1. **F3**, `RoomTour.astro` script: split `held` into `hovered` and `focused`.
   - L295: `let visible = false, hovered = false, focused = false, stopped = still;`
   - L337–340: set them on `pointerenter`, `pointerleave`, `focusin` and `focusout` (relatedTarget outside the tour).
   - L345: `if (!stopped && visible && !hovered && !focused)`.
2. **F2**, `RoomTour.astro` styles:
   - Add `.is-auto` to the selectors at L481, L482, L483 and L485 (march, orbit, sway, tap hint).
   - Make the loops finite: L490 `rt-bob 700ms ease-in-out 6 alternate`, L496 `rt-glow 1.6s ease-in-out 3`, L498 `rt-wave 1.4s ease-out 3`, L501 `rt-type 2.4s steps(8, end) 2` with delays of 0.1 s and 0.2 s.
   - `GlyphField.astro` L60: remove the infinite `gf-tilt` loop.
   - `CtaBand.astro` L112: `ring-breathe 5s ease-in-out 1`.
3. **F1, F13**: rebuild with the 23:45 `Hero.astro`. Re-run `node contrast.js / 390 reduce`, `node contrast.js / 768 reduce` and `node credit.js`, and check the one-line credit at 320 px.
4. **F4**, `RoomTour.astro` L220: ``aria-controls={`cap-${c.id}`}``.
5. **F6, F7, F8**, `RoomTour.astro`:
   - `pause.hidden = still;`
   - Drop the two `setAttribute('aria-label', …)` calls (L319, L334).
   - Add a `toggle` listener on each card's `<details>` that calls `stop()`.
   - In the ≤ 700 px block (L538), give `.rt__tabs` `padding: 6px 6px 8px; margin: -6px; scroll-padding-inline: 6px;`.
6. **F5**, `Layout.astro` L104: end the intro on the first `keydown`. Also `global.css` `.skip-link { z-index: calc(var(--z-overlay) + 20); }`.
7. **F11**, `dashboard/index.astro` L54: fill `#export-group` with CSV and Report `btn-band` buttons. In `dashboard.css`, hide `#export-group` at ≥ 561 px.
8. **F12**, `dashboard.css`: `.empty__live p { min-width: 0; } #live-path { white-space: normal; overflow-wrap: anywhere; }`.
9. **F10**, `dashboard.css`: `.dash-nav a:focus-visible { outline-offset: -3px; }`. In `dashboard.ts` `wire()`, add a `focusin` listener on `#dash-nav ul` that calls `scrollIntoView({ block: 'nearest', inline: 'nearest' })`.
10. **F9**, `Faq.astro`: `summary:focus-visible { outline-offset: -4px; border-radius: calc(var(--radius-lg) - 6px); }`.
11. **F14**, `SetupCheck.astro`:
    - L35: ``aria-describedby={`hint-${q.id}`}``; add the error id only while the error shows.
    - Announce "Copied to the clipboard." through `#check-announce` (`SetupCheck.astro` ≈ L270, `get-started/index.astro` L240).
12. **F16**, `PageHero.astro` ≤ 900 px scrim (≈ L125): prepend the 140 px top band.
13. **F15**, `dashboard.css` L305–306: `font-size: 12px`.
14. **Nits**: N1 (`RoomTour.astro` L240, `Results.astro` L57), N2 (`SetupCheck.astro` L93/L152), N3 (`dashboard.css` L346–352, `DayTimeline.astro` L179), N4 (HudBox scale), N5 (coarse-pointer 44 px), N6 (`.skip-link:focus-visible`).

After the fixes, rebuild, re-run `node axe.js`, `node tour.js 1440`, `node tabwalk.js / 390`, `node layout.js reflow` and `node contrast.js / 390 reduce`, and re-read this table.

## Not checked

- **Lighthouse:** not run.
- **Screen readers:** none used (NVDA, JAWS, VoiceOver, TalkBack). In particular, whether a reader browsing the tour card in virtual mode is interrupted by the 7 s auto-advance was not tested. 2.2.2 is met for the auto-update itself by the pause button.
- **Browsers:** only Chromium. Not Firefox, Safari or WebKit; for example, Safari does not focus a clicked `<summary>`, which would make F7 worse.
- **Forced colours / Windows High Contrast.**
- **The live dashboard with events:** the runs folder is empty, so only the live empty state was tested. Redraw on poll was not exercised.
- **Printing.**
- **1.4.4** (200 % text-only resize), beyond the 320 px reflow.
- **1.3.4** (orientation).
- **1.4.13** (hover persistence of the dashboard tooltip); only Escape was tested.
- **Round 3** N1, N2, N3 and N6.
- **Source changed after 23:45 and not built:** the new phone `.hero__labels` list, the one-line hero credit, and the other 23:45–23:47 edits.

## Fixes applied after round 4 (2026-11-15)

Applied from the prioritised list, then re-checked with this round's own scripts on a rebuilt snapshot:

- F1, F13: the hero's unclosed motion block is closed; the phone credit sits in the photo's top corner.
- F2: the room tour's continuous motion (march, orbit, sway, tap hint) runs only while the tour runs;
  acting loops are finite; the background drawings tilt once; the CTA rings breathe once; the dashboard's
  live dot pulses twice. `tour.js` H: after pause only finite animations remain (rt-bob 6×, rt-radar 3×).
- F3: hover and keyboard focus hold the tour separately; `tour.js` D1/D2: focus on a tab or in the card
  holds it after a pointer crosses and leaves.
- F4: tabs' `aria-controls` point at the cards (`cap-<id>`); `axe.js`: 0 violations on every run.
- F5: the load intro ends at the first key press; the skip link sits above it.
- F6, F7, F8: the pause button is hidden under reduced motion, keeps one label with `aria-pressed`;
  opening a card's details stops the tour; the tab row's focus rings are not clipped.
- F9, F10: the FAQ and dashboard section-bar focus rings stay inside their containers; focus in the
  section bar scrolls into view.
- F11: CSV and Report are in the band on phones. F12: the live folder path wraps.
- F14: question hints describe the fieldset; the error is added only while it shows; "Copied to the
  clipboard." is announced. F15: chart labels 12 px. F16: the Get started hero has a top scrim on phones.

Not re-run: `tour.js` section I clicks the pause button under reduced motion, which F6 now hides, so that
step times out by design. The footer contrast line in `contrast.js / 390 reduce` sampled the page bottom
before it painted; a screenshot shows the footer text on the ink background.

---

# Round 5 (2026-12-02)

Review only: nothing under `web/src`, `web/public`, `web/scripts` or `web/tests` was changed. Rounds 1–4 above are kept as they were.

## Score

**7.5 / 10** (WCAG 2.1 AA, with 2.2 notes). The site pages are in good shape. The new dashboard parts are well labelled, but they bring back the focus-management and motion problems.

| Area | Score | In one line |
|---|---|---|
| Structure & names | 9 | One h1 per page, named landmarks, every control named, correct dialog, progressbar, disclosure and toggle semantics; three carried-over nits |
| Keyboard & focus | 6 | Everything can be reached and used, but focus hides under the sticky stack when you go back (M1), is destroyed by live re-renders and some actions (M2, m2), and one ring is invisible (m1) |
| Contrast | 8.5 | 0 text failures on the composed background at 1440 and 390; overlays pass; one invisible focus ring (m1); one struck-through empty-chart sentence (m4) |
| Reflow & mobile | 8 | No horizontal scroll from 320 to 1440 px; 2.5.8 passes; a few lines are clipped or end in an ellipsis (m4, m5) |
| Motion | 6 | Reduced motion stops every CSS animation, but "Right now" never stops and has no pause in sample mode (M3) |
| No-JS | 9.5 | All content visible, nav visible, no inert buttons, notes where JS is needed |

**Totals:** 0 Blocker, 3 Major, 6 Minor, 7 Nit. axe-core reports 0 violations once the page has settled.

## Scope

- **Target.** The owner's server at `http://127.0.0.1:8000/`. It was not started, stopped or POSTed to: GET only.
  - The served `/`, `/get-started/` and `/dashboard/` HTML are byte-identical to `web/dist`, built at 19:04:33. `shasum`: `43de633d37b0…`, `03b6869fde7e…`, `7816ddc6129b…`.
  - No source file is newer than the build. The hashes of all 48 source files were identical at 19:13 and at 19:49.
- **State on :8000.** `/dashboard/` follows the real log: 44 rows in 7 sessions, no live sources, no check-ins, uploads enabled. `/dashboard/?sample` uses the simulated data.
- **Guard.** Every browser context aborted any non-GET `/api/` request. Each script logged `non-GET /api requests: none`. The upload dialog was only opened (`setInputFiles` or the file chooser) and then cancelled.
- **Mock for states :8000 cannot show.** My own Node server on 127.0.0.1:8811 and 8812. It served `web/dist` read-only and faked `/api/*`: a live "Right now" with two cameras and a conversation, door check-ins today, a stopped source, and a video job. Both mocks were stopped afterwards.
- **Evidence folder** (scripts, `out/*.txt`, `shots/*.png`): `/private/tmp/claude-501/-Volumes-Projects-AI-monitoring-system/ff8023e9-b7bf-42f1-85c5-e1eed8c6954d/scratchpad/agents/review/a11y/`, written `<scratch>/` below. It is session scratch space and may be cleared.

## Method

Playwright 1.59.1 with Chromium.
- **axe-core 4.13.0**, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`, plus `best-practice`. 22 runs: 4 URLs × 1440/390 × both motion modes, plus dashboard states (twins, notes and menu open; the Moments tab; the upload dialog open).
- **CDP accessibility tree** dumps of every new component.
- **Keyboard walks.** 518 forward stops and 213 backward stops. At each stop: focused versus blurred screenshot diff, contrast per side, a cover test against the header and section bar, and an overflow-clip test.
- **Contrast on the composed background.** Text made transparent, the page captured, each line box sampled against its computed colour, with alpha and ancestor opacity composited. In mobile emulation, a warm-up capture was taken first, because the capture itself reflows the page.
- **Motion.** `document.getAnimations()` sweeps and canvas pixel diffs.
- **Reflow** at 320/375/414/768/1024/1440, plus 320×256 (400 % zoom).
- **Also:** WCAG text-spacing overrides, JavaScript off, targets at 390 px with a coarse pointer, and a numeric colour-vision simulation of the series palette (Machado 2009).
- **Not run:** Lighthouse, `npm run gate`, and any screen reader. "Announced" below means "written to the polite live region".

## Findings

| # | Severity | Page | Finding | Evidence | Fix |
|---|---|---|---|---|---|
| M1 | **Major** | `/dashboard/*`, all widths | **Going back with Shift+Tab hides the focused element under the sticky stack.** Scrolling up brings the site header back (bottom 84 px), which pushes the section bar to 84–137 px. But `scroll-padding-top` is 96 px, so short targets land completely under the bar. WCAG 2.4.7 (2.4.11 in 2.2). Forward walks: 0 stops covered. At 400 % zoom (320×256) the returning stack covers 133 px, 52 % of the viewport. | `out/obscured.txt`, 1440: **6 of 70** Shift+Tab stops fully hidden, e.g. `g.person-row "P7…" el 96-134; header bottom 84 (away=false); bar 84-137; scroll-padding-top 96px; visible 0/38px`. Also a door bar (109–125) and a highlight "Show" button (96–128). With motion allowed: 5 of 70. At 390: 7 person rows (bar 80–137).<br>`shots/obscured-1440-reduce.png`: only the P7 tooltip shows.<br>`out/reflow.txt`: `320x256 … then up a little: … 133px = 52%`.<br>Cause: `dashboard.css:777` (`scroll-padding-top: 96px`) overrides the 150 px at `dashboard.css:509`, and `dashboard.ts:2259–2267` brings the header back on any upward scroll. | Delete `dashboard.css:777`, so the 150 px from L509 clears the 137 px stack. Also keep the header away while keyboard focus moves: in `wire()`, a `focusin` on `main` sets `header-away` and `holdUntil`, as the section-bar links already do (`dashboard.ts:2268–2270`). |
| M2 | **Major** | `/dashboard/` live (and `?sample` on activation) | **Re-rendering destroys keyboard focus on the key-figure tiles, door bars and highlight "Show" buttons; focus falls to `<body>`.** In live mode every new row calls `render()`. Activating a metric tile or "Show" rebuilds the button that was just pressed. "Visits" and "Typical visit" scroll the page but leave focus behind, so the next Tab scrolls back up. Nothing is announced for any of them. WCAG 2.4.3 (A). The door code intends the opposite (comment at `dashboard.ts:2401–2402`), but its guard sits only in the 5 s timer. | `out/live-8811.txt` (mock, a new row every 2.5 s): `key-figure tile … after 7 s: BODY <-- FOCUS LOST`; `door bar "Ada Lovelace: in 08:50, still in…" … BODY`.<br>`out/live2.txt`: live Highlights "Show" → `BODY` after 7 s.<br>These keep focus: metric and side tabs, trend slider, person rows, Table view toggles, chips, sort buttons, camera tabs.<br>`out/dashkeys-1440-reduce.txt`: tiles 2/4/5 `after Enter=BODY`; "Show" `after Enter: BODY`; `announced=""`.<br>`out/dialog.txt`: "Visits" → focus stays on the tile, People heading at 96 px, next Tab → tile 2 (scrollY back to 879).<br>Cause: `dashboard.ts:397` (tiles), `816` (insights), `1863` via `2072` (door chart, unguarded), `399–402` and `756–759` (scroll without moving focus). | Reuse the person-row pattern (`dashboard.ts:1121–1124`, `1273–1276`): before `render()`, store a key for the focused tile (name), insight (label) or door bar (`name\|from`), and refocus the new node afterwards. In `render()`, skip `renderDoor()` while `#door-chart` contains focus. On tile or "Show" activation, move focus to the target (the trend slider, or the target heading with `tabindex="-1"`) and announce the result, e.g. "Chart shows people in view." |
| M3 | **Major** | `/dashboard/?sample`; live in part | **"Right now" never stops moving and has no pause, stop or hide in sample mode.** The stage glides continuously, and the counts and the list change every 500 ms. Under reduced motion it still steps once a second. `#live-pause` is shown only for live data. In live mode, "Pause updates" freezes the data, but the dot pulses forever and the conversation arc keeps moving. WCAG 2.2.2 (A). | `out/motion.txt`, sample with motion allowed: the canvas changed between **39 of 39** sample pairs in 10 s; 14 text states.<br>Reduced motion: 10 of 39 pairs; 30,663 px changed per 1.2 s; 11 text states.<br>`#live-pause hidden=true; buttons inside #now: none`.<br>`out/live-8811.txt`, paused: 225 px of canvas changed in 1 s and 152 px in the next 2 s (`liveStage.ts:297` dash offset); `live-dot Infinity x 2000ms running` (`dashboard.css:612–614`).<br>Cause: `dashboard.ts:286`, `1502–1513`, `1331–1332`. | Add a "Pause" toggle with a fixed label and `aria-pressed` to the "Right now" header for every data origin. It should stop `stageLoop` and the 500 ms `renderNow`. While paused, set a state that stops the dot and skip the dash offset. Make the dot pulse finite (2 iterations, like the origin dot at `dashboard.css:55`). |
| m1 | Minor | `/dashboard/*` | **The focus ring on the "Visits" hero tile is invisible.** The tile ring is a 3 px `#1D5F96` inset outline, drawn on a tile filled with the same primary gradient. WCAG 2.4.7 and 1.4.11. | Tab walks at 1440: `#8 … "Visits: 12…" T:1.36 B:1.36 L:1.63 R:1.36`. At 390: `T:1.31 … L:1.64`. Live `/dashboard/`: the same. The other four tiles: 6.71 on every side.<br>`shots/tile-focus-visits.png` vs `tile-focus-busiest.png`; `out/tilering.txt`.<br>Cause: `dashboard.css:186` with the background at L195. | `.kpi--hero:has(.kpi__label button:focus-visible) { outline-color: #fff; }`. White on the gradient is 4.4–6.7:1 (computed, not measured). |
| m2 | Minor | `/dashboard/*` | **Focus falls to `<body>` after the dialog closes, after menu actions, and after job Cancel or Dismiss.** The dialog's opener sits inside the Open menu, which is closed by then, so focus cannot return to it. After Escape or Cancel, the next Tab starts again at "Roomlog, home". WCAG 2.4.3. | `out/dialog.txt`, 1440 and 390: `Escape: … focus returned to: BODY … next Tab -> a "Roomlog, home"`.<br>`out/dashkeys-1440-reduce.txt`: "Load sample data" → `BODY`; "Download CSV" → `BODY`. The announcements themselves work.<br>`out/live-8811.txt`: job Cancel → `BODY`, the job then shows Dismiss; Dismiss → `BODY`.<br>Code: `dashboard.ts:2242`, `1607`, `2281–2289`, `1717–1718`, `2291–2295`. | On dialog close, focus `#job-cancel` if started, else `#open-menu > summary`. After a menu item that acts in place, focus the summary. When Cancel hides, focus `#job-dismiss`. After Dismiss, focus the summary. |
| m3 | Minor | `/dashboard/*` charts | **Hover tooltips cannot be hovered** (WCAG 1.4.13). They follow the pointer and have `pointer-events: none`. On a door bar the tooltip disappears as soon as the pointer moves towards it; on a person row it moves away. Escape closes it, and the focus tooltip is fine. | `out/hover.txt`: `door-bar hover: tooltip … x:430,y:514`, then `pointer moved to the tooltip's centre … hidden:true`; person row: the tooltip relocates. Code: `dashboard.css:407–408`, `dashboard.ts:160–166`. | Anchor the hover tooltip beside the mark, as the focus tooltip is. Allow pointer events, and hide it only after the pointer has left both the mark and the tooltip (with a short grace period). |
| m4 | Minor | `/dashboard/` live (the owner's current view) | **The empty "Entries and exits" message is cut off on phones, struck through by the zero line, and hidden from screen readers.** It is SVG text inside an `aria-hidden` SVG. WCAG 1.4.10, 1.4.3 and 1.3.1. | `out/reflow.txt`: `chart-empty "On a live camera, mark the doors…" -38..384 vs svg 33..287` at 320; also at 375 and 414.<br>`out/contrast-dashboard-390-reduce.txt`: **3.53**; 4.49 at 1440.<br>`shots/crop-_dashboard_-390-1871.png`.<br>Code: `dashboard.ts:704` and `710–711`. | Show the empty state as an HTML `<p class="panel__empty">` outside the SVG, so it wraps and is read. |
| m5 | Minor | `/dashboard/?sample`, `/dashboard/` live | **Ellipsis truncation hides text** in the "Who is in view" detail line and in door statuses. WCAG 1.4.10 and 1.4.12. | `out/reflow.txt`: `.np__sub "Working at a computer · 10 min · in view…" (195/270px)` at 320; 250/270 at 375.<br>`out/spacing.txt` (new with text spacing): `.np__sub` at 1440; `.door-status "Left about 17:30"`, `"…16:48"` and `"…15:55"` at 390.<br>Code: `dashboard.css:659` and `696`. | `white-space: normal` for `.np__sub` and `.door-status`. |
| m6 | Minor (carry-over F2) | `/`, `/get-started/` | **The background glyph tilt is now one swing, but it still lasts 14–26 s** with no control. WCAG 2.2.2 (> 5 s). | `out/motion.txt`, motion allowed: `gf-tilt(1x 14000ms … 25700ms)@gf__g`. Code: `GlyphField.astro:68–72`. | Cap `--dur` at 5 s, or make the glyphs static. |
| n1 | Nit (carry-over N1) | `/` | 11 static `role="tabpanel"` with no tabs when JavaScript is off. axe best-practice: `aria-allowed-role #cap-posture`. | `out/nojs.txt`: `visible role=tabpanel: 11 (tablists visible: 0)`. `out/axe.txt`. | Set the roles from script: `RoomTour.astro:240`, `Results.astro:57`. |
| n2 | Nit (carry-over N2) | `/get-started/` | Heading skips H2→H4 ("The source first"). | `out/headings.txt`. | `SetupCheck.astro:93` `<h4>` → `<h3>` (and the rule at L152). |
| n3 | Nit (carry-over N3, grown) | `/dashboard/*` | Glyphs are read aloud: new `●●` and `■`/`○`, as well as `◆▶■▬◀`. | `out/glyphs.txt`: `AX text = ["●●","conversation"]`, `["■","In at the end"]`. | `content: '●●' / ''` and the same for `dashboard.css:385–391`, `596`, `697`, `699`. |
| n4 | Nit | `/dashboard/?sample` | The "Who is in view" row names leave out the durations the rows show. | `out/structure.txt`: `listitem "P1: sitting · at a computer"`; the row shows "Sitting for 21 min … in view 2 min". Code: `dashboard.ts:1494`. | Drop the `aria-label`, or include the durations. |
| n5 | Nit | `/dashboard/*` | The Open menu stays open after Tab leaves it. It did not cover any focus target in these tests. | `out/dashkeys-1440-reduce.txt`: `menu open=true; focus inside menu=false`. Code: `dashboard.ts:2240–2246`. | Close it on `focusout` when the related target is outside the menu. |
| n6 | Nit | `/dashboard/*` | The job progressbar does not carry the readable progress text ("12:03 of 30:00 into the video"). | `out/live-8811.txt`: `progressbar "Processing clip.mp4" valuenow=undefined valuetext=`. | Add `aria-describedby="job-state"` to `#job-bar` (`dashboard/index.astro:88`). |
| n7 | Nit (house) | `/dashboard/?sample` @390 touch | Door bars (16 px), unknown-visitor marks (18 px) and person rows (38 px) are under the house minimum of 44 px. 2.5.8 passes on spacing, and each has a table twin. | `out/targets.txt`. | Optional: `min-height: 24px` on `.door-track` for a coarse pointer. |

## What passed (with the output that shows it)

- **axe-core 4.13.0** (`out/axe.txt`): 0 violations on `/get-started/`, `/dashboard/` and `/dashboard/?sample` in every state, including the upload dialog. On `/`, the only hits were four rows caught mid-fade by my forced reveal; 3 s later there are 0 (`out/axe-home-settled.txt`, accent cells `rgb(180,83,9)` at opacity 1).
- **Structure** (`out/structure.txt`, `out/headings.txt`):
  - `lang="en"`, one h1 per page, named landmarks.
  - No duplicate ids, no broken idrefs, every `<img>` has alt, no named control missing a name.
  - **Right now:** the canvas is `aria-hidden`. Its twin is the named region "Right now" with counts, a `dl` and the list "Who is in view". Live updates are not in a live region, so there is no flood.
  - **Door check-in:** a valid `dl`; the ring's `dd` is `aria-hidden`; focusable bars use `role="img"` with full names; the table twin is named.
  - **Upload dialog:** `dialog "Process this video?" modal=true`, with `group "Speed"` and two named radios.
  - **Open menu:** `DisclosureTriangle "Open" expanded=true`.
  - **Value tabs:** pressed buttons in named groups ("Count over time", "Show").
  - **Notes:** the summary exposes `expanded`, and the h2 inside it is exposed in Chromium.
  - **Tile buttons:** the name contains the visible label (2.5.3).
- **Keyboard** (`out/tab-*.txt`, `out/dashkeys-*.txt`, `out/dialog.txt`):
  - The skip link is the first stop in all 8 forward walks, and Enter focuses `main`.
  - Every stop matches `:focus-visible`. In the forward walks, no stop is off-screen or covered.
  - Apart from m1, every one of the 514 measured stops has a ring side ≥ 3:1 (p05 5.83, median 6.71). The lowest single sides, 1.34–1.56, are where a ring meets a pressed segment or the edge of the scrolling bar; the other sides are ≥ 6.65.
  - **Dialog:** focus starts on the checked radio, arrow keys change the speed, the page behind is inert, and Escape or Cancel closes it without a request.
  - **Menu:** Escape closes it and returns focus to the summary.
  - **Other controls:** sorting sets `aria-sort` and announces it. Door bars show their tooltip on focus with `aria-describedby="tip"`, and Escape hides it. Camera tabs keep focus.
  - **Announcements:** metric changes, sorting, loading, downloads, and every job state (upload, processing, done, cancelled).
- **Contrast** (`out/contrast-*-reduce.txt`, `out/contrast-states.txt`):
  - 0 text failures on all four URLs at 1440 and at 390. The two exceptions are m4 and three hero `tspan` chips at 390 that are not painted (`shots/crop-_-390-141.png`).
  - Overlay states, lowest values: dialog 5.07, open menu 5.60, section bar 6.54, job bar 7.77, header over the band 8.24, tooltip 9.35, stopped-stage text 5.60.
- **Reflow** (`out/reflow.txt`): no horizontal scroll at any width on any URL. The dialog scrolls inside a 320×256 viewport, and "Start processing" scrolls into view when focused.
- **Targets** (`out/targets.txt`): 2.5.8 passes everywhere. The 16 px tile buttons are stretched over tiles at least 142 px tall.
- **Reduced motion** (`out/motion.txt`): 0 running CSS animations and no text below 0.2 opacity on all four URLs. M3 is canvas drawing, not CSS.
- **JavaScript off** (`out/nojs.txt`): all content visible, 0 inert buttons, nav links visible, and a note on `/get-started/` and the dashboard.
- **Colour** (`out/cvd.txt`): the closest series pair under simulated deficiency is still ΔE 13.8 ("Using a phone" vs no activity, deuteranopia). The conversation series also has a dotted pattern. Every chart has a table twin.
- **Round 4 fixes verified:**
  - F1: hero text at 390 with reduced motion has 0 failures.
  - F4: 0 axe violations on `/`.
  - F8: tour tab ring at 390 is 6.07–6.36 on all four sides.
  - F9: FAQ rings are 6.30–6.71 on all four sides.
  - F10: the section-bar ring is inset, 6.65–6.71.
  - F11: CSV and the report are reachable on phones through the Open menu.

## Not checked

- Lighthouse; `npm run gate`; any screen reader (VoiceOver, NVDA, JAWS, TalkBack).
- Browsers other than Chromium. In particular:
  - whether Safari exposes the h2 inside the Notes `<summary>`;
  - `<dialog>` focus return in WebKit and Firefox.
- Forced colours, printing, 1.4.4 (text-only resize), 1.3.4 (orientation).
- A real upload: only the mocked API was used. Upload progress values and the failed-job log disclosure were not exercised.
- Real live "Right now" data, the door day picker, and drag-and-drop opening.
- The canvas-to-list linked hover is pointer-only. It was checked by reading the code only (`dashboard.ts:1459–1460`, `1519–1525`); no information is lost, because the list carries everything.
- Round 4 not re-run: F2 (tour loops), F3, F5, F6, F7, F12–F14, F16, and N4–N6.

## Prioritised fixes

1. **M1:** delete `dashboard.css:777`.
2. **M2:** keep focus by key across `render()` for tiles, insights and door bars; move focus to the target on tile or "Show" activation.
3. **M3:** add a Pause toggle to "Right now" for every origin; while paused, stop the stage loop, the dot and the arc.
4. **m1:** white focus ring on the hero tile.
5. **m2:** focus targets after the dialog, menu actions and the job buttons.
6. **m4, m5:** HTML empty state; let `.np__sub` and `.door-status` wrap.
7. **m3:** hoverable tooltips.
8. **m6:** cap the glyph tilt at 5 s.
9. **Nits n1–n7.**

Re-run `node obscured.cjs`, `node live.cjs`, `node motion.cjs` and `node tabwalk.cjs "/dashboard/?sample" 1440 back` from `<scratch>/` after the next build.
