# Design craft review, round 2 (design-craft-agent, impeccable critique + polish)

> **Latest:** "Critique (2026-12-02)" at the end of this file. The round 2 report below is kept as it was.

> Previous round (phase 5.7, the 15-page light/dark build) is replaced by this one; its
> evidence is in `<session scratchpad>/craft/`.

Date: 2026-11-13. **Mode: report only.** Nothing under `web/src` was edited and `web/dist` was not
rebuilt, because other reviewers were measuring the same build. The orchestrator applies the
fixes. Tokens in `meta/DESIGN.md` are frozen, and every fix below uses existing tokens or
spacing, position, and copy only.

**Gate (read-only run on the served build):** `gate: 3 pages, 0 blocker(s), 1 warning(s) → PASS`.
The warning is `/ photo-band: no photo band`, which is expected until `privacy-room` is generated.

**Status: NEEDS-FIXES.** There is one P0 (the home CTA cards overflow at 390 px) and six P1s. It
becomes PASS-WITH-NOTES once fixes 1–7 land. None of them needs a new token.

Evidence (all under `<session scratchpad>/agents/design-craft/`):
- `shots/` has full-page shots of the 3 pages at 1440 and 390 px, and `slices/` has them cut into readable strips.
- `verify/` has before/after shots of fixes injected into the live build (with `!important`,
  because Astro's scoped `[data-astro-cid]` selectors outrank injected CSS. In the component's
  own `<style>` the rule needs no `!important`).
- `states/` has the dashboard empty, error, live, table-view and focus states.
- `detect-*.txt` holds the detector output, `scrim.mjs` the photo-scrim contrast math, and `gate.txt` the gate output.

---

## 1. Detector

Commands:
`node .claude/skills/impeccable/scripts/detect.mjs web/src` → 2 findings.
`… detect.mjs web/dist` → 8 findings.
URL mode needs puppeteer, which is not installed. Instead I scanned rendered-DOM snapshots of the
three served pages (Playwright, CSS inlined, `rendered/*.html`) → 9 findings.

| Finding | Where | Verdict | Fix |
|---|---|---|---|
| `border-accent-on-rounded` `border-top/bottom: 5px solid` | `styles/dashboard.css:284-285` (+ dist and dashboard snapshot) | **False positive.** It is the CSS-triangle sort caret on `th[data-sort] button::after`. | none |
| `side-tab` `border-right: 2px solid` | `.chev` in `Faq.astro`, `Privacy.astro`, `Results.astro` (dist `index.*.css`, `schema.*.css`) | **False positive.** A rotated two-border chevron, not a coloured card edge. | none |
| `em-dash-overuse` 33 (home), 20 (get-started) | page text | **False positive.** The visible text has **0** U+2014 on every page (counted in `innerText`). The hits are CLI flags (`--show`, `--hands`, `--save-video`, `--no-deps`, ...). | none |
| `numbered-section-markers` 08–12 (home) | Day timeline times `08:58 … 10:13`, "316 → 10", "10 s" | **False positive.** These are data values. | none |
| `numbered-section-markers` 01–04, 11, 12 (get-started) | "01 of 04" wizard step, "Python 3.11 / 3.12" | **Legitimate.** A real four-step sequence plus version numbers. | none |
| `numbered-section-markers` 01–08 (dashboard) | feed and log times (`13:03`, `12:04`, …) | **False positive.** These are data values. | none |

Not caught by the detector, but measured with the same intent:
- Text under 12 px: home has 5 runs at **11.7 px**. They are the `code` inside `.option__code` and `.hero__note` (0.9em of 13 px). See fixes 14 and 19.
- Mono for non-code: the step titles, card `h4`s, KPI dataset tags and the kicker use Fira Code (fix 15).

## 2. Against the reference sites (mechanics only)

| Reference mechanic | Here | Verdict |
|---|---|---|
| Full-bleed photo hero: text left, subject right, scrim, trust row (both sites) | Hero: the SVG camera scene until the photo exists | Right mechanic. Between 769 and 1360 px the copy sits on the P3 figure, and at 390 px the P3 label is cut (fix 2). |
| Signature day-timeline card, dark half against a light half ("Ab der Haustür", kinder home) | "A morning, as the log sees it" | Same mechanic, and it works. The dark half had 116 px of dead space under the track (fix 9). |
| Sticky dark selector + stacked detail cards with a photo header and two columns, "Was er leistet / Wo er endet" (kinder /versicherungen) | "Six things it tells apart" | Same mechanic, as tabs. Our card carries an intro, a uses list, a stops list and a score note, about twice the reference's text. The card is 1,144 px tall at 1440 and 1,672 px at 390 (fixes 12–13). |
| Dark product-showcase band with app mockups (rathje "Schluss mit dem Papierchaos") | "Your runs, on one screen", a real screenshot in a window frame | The strongest section on the page. At 390 px the screenshot shrinks to an unreadable thumbnail (suggestion S3). |
| Stat bar overlapping the hero bottom (rathje) | The KPI cards sit in section 5 | Not adopted. It would duplicate the KPIs (suggestion S2). |
| Full-bleed photo band (kinder home, beratung) | None yet | Arrives with the privacy photo split. The gate warns until then. |
| Rhythm: a dark band or photo band every 2–3 sections (both sites) | Four light sections in a row between the hero and the dashboard band (≈ 4,300 px at 1440) | The dark panels inside Morning and Capabilities soften it, but it still reads long (suggestion S1). |
| Closing two-option CTA band → FAQ (both sites) | Home: light band. Get started: dark band | Right. The dark band's decorative rings cut through a card (fix 16). The light band's cards overflow on phones (fix 1). |

## 3. Does the home page still have unnecessary parts?

**No whole section is unnecessary.** All nine answer a different question. "From frame to row" is the
most developer-facing, but it is short (653 px) and it is the nav's "How it works" target. Privacy
overlaps the right column of the morning board, but it is where a facilities reader looks for
specifics. **Four things inside sections are unnecessary for a client:**

1. **"What it uses" in every capability card.** It restates the pipeline from "From frame to row" (YOLO11n-pose, ByteTrack, thresholds) and is about a third of each card's height. Move it into a closed disclosure (fix 12).
2. **Duplicate "not measured" lines.** Posture and Computer work each say it twice: once as a "Where it stops" bullet and again in the score footer (fix 13).
3. **The shell commands in the "Two ways in" cards.** A git URL at the decision point is developer detail. It is also the root of the 390 px overflow and the 11.7 px text (fixes 1 and 14).
4. **The open FAQ item "Does it recognise who someone is?"** is the third time the page answers that question (after the morning board and Privacy). Swap it for a question no section answers (fix 25).

Lean-page rule respected: no new page is proposed.

## 4. Dashboard (product register)

Hierarchy is right and matches the research brief: the answer comes first (the summary sentence),
then five key figures overlapping the band, the big chart with its feed, the splits, and the detail.
The states hold up:
- **Empty:** three ways in, with a clear primary action.
- **Error:** a red alert in the band names the expected columns.
- **Live:** "Live from events.db · checked just now", plus Pause updates.
- **Stale:** opacity 0.6.
- **Table views:** they work, and the toggle label stays fixed while `aria-pressed` changes.
- **Focus:** the ring on the band is `--ink-accent`.

Defects:
- **People table at 1440:** 1,230 px of columns in a 1,178 px wrap, so "Moments" is hidden behind an overlay scrollbar (fix 4).
- **Event log at 390:** the table is 677 px wide in 356 px, and the **Event column starts off-screen**. The search placeholder is clipped (fix 5).
- **Event log length:** it renders 100 rows (≈ 4,600 px). The page is 9,054 px at 1440 (fix 10).
- **Key figures at 390:** "Working at a computer" wraps and drops its value 18 px below its neighbour. Elsewhere on the page the same metric is "At a computer" (fix 11).
- **Twin table:** "From"/"To" headers are left-aligned over right-aligned times (fix 20).
- **Sample data notice:** the band says "simulated, not a recording" twice, once in the chip and once in the banner (fix 21).
- **Motion:** the feed flash and the live dot animate `background` and `box-shadow`, and the live dot loops forever (fix 22).
- **Known and accepted:** in the per-person timelines, moment markers a few seconds apart overlap (▶▼ at an entry followed by a sit-down). The table view carries the exact times.

## 5. Photo code paths (read from the code; no photo exists yet)

- **Hero** (`Hero.astro`):
  - The crop and the HUD agree. `object-position: 100% 50%` matches `xMaxYMid slice`, and the 300 px mobile band does too.
  - The photo branch shows a `camera0 · 1280×720 · every 2nd frame` HUD chip. That presents a generated photo as a camera frame, which CLAUDE.md §3 and the user's standing lesson in FEEDBACK.md forbid.
  - Its note says "The boxes and labels show what `--show` draws", but `SLOTS.hero.boxes` is `[]` (fix 6).
  - The desktop scrim is too weak for a daylight photo. With a white pixel under it, the lead (`#c3cedc`) sits at **2.38:1** at the copy's right edge at 1440 and **1.19:1** at 1024 (fix 7).
- **Get started hero** (`PageHero.astro`):
  - The scrim gives the lead **2.76:1** at 1440 and **1.82:1** at 1024.
  - The "Generated illustration" credit (`#c3cedc` with only a text-shadow) gets **2.97:1** (fix 7).
  - `min-height: min(78svh, 680px)` is fine. It matches the reference subpage heroes.
- **Capability cards** (`CapabilitySelector.astro`):
  - Crop, tag and caption are right: one monitor-style tag per card on a solid series colour, plus the "generated illustrations" note.
  - The top title gradient fades to about 0.37 by the bottom of the `h3`. That is **2.4:1** for white text over a white pixel (fix 18).
- **Privacy** (`Privacy.astro`):
  - This is the only slot with no SVG fallback. Without the photo the section switches to a 2×2 list, which is fine.
  - With the photo, the pills are solid, but the `.privacy__credit` is white text with a shadow over the photo: **1.0:1** worst case (fix 7).
  - The 4/5 crop and the 0.85fr/1.15fr split are right.

## 6. Prioritised fixes

Line numbers are for the current sources. "Verified" means injected into the served build and
re-measured or re-shot (`verify/`).

**P0**
1. `src/components/CtaBand.astro:82`: change `@media (max-width: 760px) { .options { grid-template-columns: 1fr; } }` to `grid-template-columns: minmax(0, 1fr)`. In `:60` add `min-width: 0;` to `.option`. At 390 the cards are 680 px wide (right edge 696) and their text is cut. Verified: right edge 374.

**P1**

2. `src/components/Hero.astro` (the copy collides with the scene):
   - `:122` change `.hero .lead { … max-width: 56ch; }` to `max-width: 34rem;`.
   - Add these blocks in this order, after the base rules:
     - `@media (min-width: 769px) and (max-width: 1360px) { .hero__scene { top: auto; bottom: 56px; height: 560px; width: 60%; } .hero__copy { max-width: 520px; } }`
     - `@media (min-width: 769px) and (max-width: 1023px) { .hero__scene { height: 440px; width: 50%; bottom: 120px; } .hero__copy { max-width: 440px; } }`
   - `:161` change `width: 210%; right: -4%` to `width: 165%; right: -2%`.
   - Before: the lead runs over the tv box at 1440 (x 750 vs 736) and over the P3 box at 1280. At 1024 the headline and lead sit on the whole P3 figure. At 390, "P3 sitting | working" and SIT DOWN are cut at x < 0.
   - Verified at 1440, 1280, 1024, 900 and 390.
3. `src/styles/global.css:202` and `:285`: change `@media (max-width: 860px)` to `@media (max-width: 1023px)`. From 861 to 995 px every nav label wraps onto two lines ("ai-/monitoring", "How it/works", "Get/started", "Open the/dashboard") and the nav grows to 69 px. The nav fits from 1000 px up.
4. `src/styles/dashboard.css`, after `:275`: add `#people th, #people td { padding-inline: 0.6rem; }`. The People table is 1,230 px in a 1,178 px wrap at 1440, so "Moments" is hidden. Verified: 1,178/1,178 at 1280 and 1440.
5. `src/styles/dashboard.css`, in the final `@media (max-width: 560px)` block, add:
   ```css
   #log th:nth-child(4), #log td:nth-child(4), #log th:nth-child(6), #log td:nth-child(6) { display: none; }
   #log th, #log td { padding-inline: 0.45rem; }
   #log td:nth-child(5) { white-space: normal; }
   .field--search, .field--search input { width: 100%; min-width: 0; }
   ```
   The hidden columns are Kind (its glyph or swatch is already in Event) and Length. Verified: 356/356 at 390, with Event visible.
6. `src/components/Hero.astro` (photo branch):
   - Delete `:44` `<p class="hero__cam">…</p>`. A camera HUD on a generated photo presents it as a camera frame.
   - Change `:70` to `<p class="hero__note">Generated illustration, not a camera frame.{slot.boxes.length > 0 && <> The boxes and labels show what <code>--show</code> draws.</>}</p>`. As written, the note claims boxes that `SLOTS.hero.boxes = []` does not draw.
7. Photo scrims and credits (these bite the moment the photos land):
   - `Hero.astro:109-112`: change the first layer of `.hero--photo .hero__scrim` to `linear-gradient(90deg, rgb(10 22 34 / 0.95) 0%, rgb(10 22 34 / 0.92) 40%, rgb(10 22 34 / 0.82) 56%, rgb(10 22 34 / 0.35) 70%, rgb(10 22 34 / 0.08) 100%)`. Keep the `0deg` layer.
   - `PageHero.astro:90`: change `.phero__scrim` to `linear-gradient(90deg, rgb(10 22 34 / 0.95) 0%, rgb(10 22 34 / 0.9) 50%, rgb(10 22 34 / 0.8) 66%, rgb(10 22 34 / 0.3) 85%, rgb(10 22 34 / 0.15) 100%), linear-gradient(0deg, rgb(10 22 34 / 0.5), transparent 40%)`.
   - `PageHero.astro:93` `.phero__credit` and `Privacy.astro:102` `.privacy__credit`: replace `text-shadow: …` with `padding: 0.2rem 0.6rem; border-radius: 999px; background: rgb(7 12 22 / 0.72);`. In `.privacy__credit` also change `width: 100%` to `width: auto`.
   - Worst-case lead contrast after the fix: 7.24 (hero 1440), 8.14 (Get started 1440), 6.30 (Get started 1024). The credits reach 5.07.

**P2**

8. `src/data/evidence.ts:78`: change `dataset: 'MM-Office · 66 held-out recordings'` to `'MM-Office · 66 test recordings'`. The fact-verifier should confirm the wording. The tag wraps, so this card's value sits 20 px below the other three from 1024 to 1440. Verified aligned.
9. `src/components/DayTimeline.astro:95`: add `grid-template-rows: auto 1fr;` to `.day__kept`. In `:105` add `align-self: center;` to `.day__track`. The track ends 116 px above the dark panel's bottom. Verified.
10. `src/scripts/dashboard.ts:33`: add `const LOG_PAGE = 25;` and use it in place of `PAGE` for the log at `:46`, `:1018`, `:1075`, `:1217`, `:1221` and `:1231`. People keep `PAGE = 100`.
11. `src/scripts/dashboard.ts:327`: change `tile('Working at a computer', …` to `tile('At a computer', …`. That matches the seg tab and the cameras table, and fixes the 18 px value drop at 390.
12. `src/components/CapabilitySelector.astro:77-88`: replace the two-column `.cap__cols` with `.cap__stops` on its own, followed by `<details class="cap__more"><summary>What it uses</summary><ul>…the same uses list…</ul></details>`. Delete the `.cap__cols` rules at `:137` and `:160`, and style `.cap__more summary` like `.method summary` in `Results.astro`.
13. `src/content/capabilities/posture.json`: delete `stops[2]` ("Durations are not measured: …"). `computer-work.json`: delete `stops[0]` ("Never scored: …"). Each card's score footer already says the same thing.
14. `src/pages/index.astro:41-42`: remove the `code: '…'` property from both CtaBand options. This also clears the 11.7 px text. If you keep the commands instead, set `.option__code { font-size: 0.875rem; }` and give it the scroll-shadow background from `.term pre` in `global.css` (verified).
15. Fira Code on labels that are not code. DESIGN.md says Fira Code is for code only:
    - `global.css:245` `.kicker`: change to `font-family: var(--font-sans); font-weight: 700;`.
    - `HowItWorks.astro:58` `.step h3`: change to `font-family: var(--font-sans); font-weight: 700;`.
    - `CapabilitySelector.astro:141` `.cap h4`: change to `font-family: var(--font-sans); font-weight: 700;`.
    - `Results.astro:102` `.kpi__tag`: change to `font-family: var(--font-sans); font-weight: 700;`.
    - Delete `Results.astro:25` `<p class="kicker">…</p>`. It is the only eyebrow on the home page.
16. `src/components/CtaBand.astro:75-76`:
    - `.ring { right: 3%; bottom: auto; top: 12%; }`
    - `.ring-b { right: calc(3% - 40px); top: calc(12% - 40px); bottom: auto; }`
    - Add `@media (max-width: 1279px) { .ring { display: none; } }`.
    - The rings cut through the "Read the code" card and its button at 390, and through its edge at 1440. Verified.
17. `src/pages/get-started/index.astro:97`: change `<h2 id="stages-title">Get the code and its environment</h2>` to `Install it`. The card `h3` at `:105` repeats the same five words directly below.
18. `src/components/CapabilitySelector.astro:133` `.cap__label`: change to `padding: 1rem 1.25rem 2.5rem; background: linear-gradient(180deg, rgb(7 12 22 / 0.92) 0%, rgb(7 12 22 / 0.75) 55%, rgb(7 12 22 / 0) 100%);`. On a photo, the bottom of the white title sits at about 2.4:1 today.
19. `src/components/Hero.astro:124-125`: in `.hero__note`, remove `order: 9;` so the trust line is last (CLAUDE.md §3). In `.hero__note code`, add `font-size: 0.75rem;` (11.7 px → 12 px).

**P3**

20. `src/pages/dashboard/index.astro:157`: change `<th scope="col">From</th><th scope="col">To</th>` so both carry `class="num"`.
21. `src/scripts/dashboard.ts:205`: change `'Sample data · simulated, not a recording'` to `'Sample data'`. The banner below the filters keeps the full sentence.
22. `src/styles/dashboard.css` (keep motion on transform and opacity):
    - `:184/186`: replace the `background` keyframe with `.feed-item { position: relative; } .feed-item.is-new::before { content: ''; position: absolute; inset: 0; border-radius: 6px; background: rgb(var(--primary-rgb) / 0.14); pointer-events: none; animation: fade-out 1.6s var(--ease-out-expo) forwards; } @keyframes fade-out { to { opacity: 0; } }`.
    - `:47/49`: replace the infinite `box-shadow` loop with `.origin__dot { position: relative; } .origin[data-origin='live']:not([data-quiet]) .origin__dot::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: #22c55e; animation: live-ring 2s ease-out infinite; } @keyframes live-ring { from { transform: scale(1); opacity: 0.5; } to { transform: scale(2.6); opacity: 0; } }`.
23. Replace hand-picked text colours on ink with the ink tokens (SITE_STANDARDS §4) in `Hero.astro`, `PageHero.astro`, `DayTimeline.astro`, `CapabilitySelector.astro` and the `global.css` footer:

    | Hand-picked | Token |
    |---|---|
    | `#f1f5f9`, `#e6f1fa`, `#dbe4ee`, `#cbd5e1`, `#e2e8f0` | `var(--on-ink)` |
    | `#c3cedc`, `#a9b6c7`, `#a9c3d9`, `#cfe3f3` | `var(--on-ink-2)` |
    | `#8fa1b6`, `#94a3b8`, `#64768c` | `var(--on-ink-muted)` |
    | `#bfdbfe`, `rgb(147 197 253 / .55)` | `var(--ink-accent)` |

    Every pair is ≥ 6.1:1 per the DESIGN.md table. The SVG illustration fills in `Motif`, `HeroScene` and `Figure` are exempt.
24. `src/components/PageHero.astro:109`: in `.phero__art`, change to `border: 0; box-shadow: none;`. In `src/components/Motif.astro:22-23`, wrap the wall `<rect>` and the floor `<g>` in `{name !== 'terminal' && …}`. As it stands, the terminal is drawn as a box inside a box. This is temporary until `getstarted-desk` exists.
25. `src/data/faqs.ts`: in `home`, replace item 0 ("Does it recognise who someone is?") with `capabilities[1]` ("Can a person be sitting and on a call at once?"). The morning board and Privacy already answer the first; no section answers the second.

## 7. Composition and token suggestions NOT applied (for the design-director)

- **S1.** Make "From frame to row" an ink band (five steps on ink, `--ink-accent` numbers). It breaks the four-light-section run. The house rule still holds: two dark bands besides the hero, never adjacent (Results sits between them).
- **S2.** A slim stat strip overlapping the hero bottom, as on rathjegruppe (for example "6 detectors · 4 scored · 0 frames kept"). It needs fact-checked numbers from `facts.ts` and would partly duplicate the KPI cards, so only adopt it if the KPI band is trimmed.
- **S3.** Dashboard band below 640 px: show a crop of the key figures (`object-fit: cover; object-position: 0 0; aspect-ratio: 4 / 3`) instead of the whole screenshot at 27 % scale.
- **S4.** The empty-state "Open events.csv" uses `btn-primary` (blue). The site's primary action is green (`--cta`). Decide whether the dashboard keeps blue for in-tool actions.
- No token change is needed. A shared scrim value could become a token later, but it is not required.

## 8. NOT CHECKED

- The photos themselves (none generated). Crops, scrims and labels were reviewed in code, and contrast was computed for the worst case of a white pixel.
- Safari and Firefox. Every shot is Chromium.
- Widths between 769 and 860 px for the nav (it is a menu there already). Hero fix 2 was checked at 900 and 800.
- The keyboard flow beyond the band focus ring, and screen-reader output. That belongs to the accessibility-reviewer.
- `prefers-reduced-motion` rendering. The rules exist; I did not re-shoot under emulation.
- The build after the fixes. The gate was run read-only on the current `web/dist` only.

---

## Critique (2026-12-02)

design-craft-agent, impeccable `critique`: brand register for `/` and `/get-started/`, product register for
`/dashboard/`, inside the frozen tokens of `meta/DESIGN.md`.

**Critique only.** Nothing under `web/src`, the tests or the config was edited, and `web/dist` (built at 19:04)
was not rebuilt. The server on :8000 was only read: every request other than GET or HEAD was blocked in the
browser, and none was attempted. Three steps of the impeccable flow were skipped:
- the `.impeccable/critique/` snapshot, because only this file may be written;
- "Ask the user", because this is a sub-agent;
- the live-server overlay, because no server was started. The browser detector was injected with Playwright instead.

**Gate** (read-only, current dist): `gate: 3 pages, 0 blocker(s), 0 warning(s) → PASS`.

**Status: NEEDS-FIXES.** There are three P1s (fixes 1–3). It becomes PASS-WITH-NOTES once they land. None of
the fixes needs a token.

Evidence is in the session scratchpad, `agents/review/craft/`:
- full-page shots and strips at 1440 and 390, and viewport shots;
- states: Right now in three frames 0.7 s apart, Door check-in, the Open menu, and the empty dashboard;
- the Process-a-video dialog, opened with a fake `meeting-room.mp4` and then cancelled. After Cancel the dialog
  was closed, the job bar hidden, and no request had been sent;
- `metrics-*.json`, `motion.json`, `detect.json`, `browser-detect.json`;
- `assessment-A.md`, written before the detector ran.

Playwright's full-page captures draw the fixed header capsule in mid-page and add a light strip under the footer
on phones. Both are capture artefacts: viewport shots don't show them, and the footer's bottom equals the
document height.

### Scores (1–10)

| Page | Hierarchy | Spacing | Typography | Colour | Imagery | Motion | Consistency | **Overall** |
|---|---|---|---|---|---|---|---|---|
| Landing | 8.5 | 7.5 | 8 | 7.5 | 9 | 8.5 | 8 | **8.1** |
| Get started | 8.5 | 7 | 8 | 8.5 | 7.5 | 8 | 8.5 | **8.0** |
| Dashboard | 8.5 | 7.5 | 7.5 | 8.5 | 7.5 | 8.5 | 7 | **7.8** (about 8.5 after fixes 1–3, 7, 9, 10) |

Nielsen heuristics (0–4 each, out of 40), all in the "good" band:

| Page | Total | Weakest |
|---|---|---|
| Landing | 29 | flexibility (2) |
| Get started | 32 | — |
| Dashboard | 31 | consistency: the menu, the counts, alignment |

**Measured:**
- **Page size:**
  - Landing: 9,139 px and 1,146 words at 1440; 12,368 px at 390.
  - Get started: 5,696 px.
  - Dashboard with sample data: 7,784 px.
- **Distinct font sizes:** landing 22, Get started 16, dashboard 19.
- **HTML text under 12 px:** none on any page. SVG text under 12 px is covered in fix 6.
- **Long paragraphs:** none on the landing runs over 75 characters per line (0 of 18).
- **Overflow and errors:**
  - No horizontal overflow on any page at 390 or 1440, or on the landing and dashboard at 1024 and 1280.
  - No console errors.
- **Reduced motion:**
  - No loader, every reveal is visible, and no animation runs.
  - The stage jumps between snapshots instead of gliding.

### AI-slop verdict

**PASS on all three pages.** The site does not read as generated, because its pictures and objects belong to the
product:
- the monitor's own boxes and labels drawn on the generated photos;
- the printed receipt;
- the drawn room tour;
- the stick-figure stage;
- honest scores with "The catch" beside them.

Leftover tells:
- **Hero stat tiles.** The three boxed numbers in the hero follow the hero-metric template. PRODUCT.md names
  "AI-powered hero metrics" as an anti-reference.
- **Repeated icon lists.** Two lists in a row use icon tiles with a bold lead (the dashboard teaser, then
  Privacy).
- **Empty dashboard.** It shows three identical icon cards.
- **Fraunces.** It is on impeccable's reflex-reject list, but the font is a frozen token.

### What is genuinely strong

- **"What it keeps".** A camera card sits next to a printed receipt, with amber on exactly the four moments.
- **Right now:**
  - Stick figures stand on a drawn floor, with plain chips such as "P1 Sitting · at a computer · 21 min".
  - People the monitor has not confirmed are drawn dashed and are not counted.
  - It is the space-intelligence register, not the surveillance one.
- **Honesty as design:**
  - Sample data is labelled on every panel that shows it.
  - "The catch" sits beside every score.
  - The door says "Left about 17:30", because check-out is inferred.
- **The video dialog:**
  - It names the file and explains what each speed means.
  - It says where the copy goes.
  - Cancel sits beside one green action, and focus lands on the first choice.
- **Band rhythm.** There are two dark bands besides the hero, never adjacent, and one green action per screen.
- **Reduced motion** is handled completely.

### Detector

`node .claude/skills/impeccable/scripts/detect.mjs --json web/src web/dist` exited with code 2 and 15 findings:

| Finding | Where | Verdict | Fix |
|---|---|---|---|
| border-accent-on-rounded, `border-top/bottom: 5px`, ×4 | `dashboard.css:374–375`, plus dist | False positive. It is the CSS-triangle sort caret (`th[data-sort] button::after`, width 0). | none |
| side-tab, `border-right: 2px`, ×2 | dist `index.*.css` | False positive. These are the rotated two-border `.chev` chevrons (Privacy, Results, RoomTour, SetupCheck). | none |
| side-tab, `border-right: 1px #ffffff14` and `border-left: 1px #ffffff2e` | `.rail__art` (`HowItWorks.astro:137`), `.dash-top__sep` (`dashboard.css:38`) | False positive. These are 1 px hairline dividers; the rule bans borders over 1 px. | none |
| layout-transition, `transition: width`, ×2 | `dashboard.css:804`, `.job__bar > span`, plus dist | Real and minor. The progress fill animates `width`. | Use `transform: scaleX()` with `transform-origin: left` (P3). |
| overused-font, Fraunces | dist `schema.*.css` | True positive, but a frozen token (DESIGN.md, 2026-11-14). | None here; for the design-director. |
| em-dash-overuse: 7 on `/`, 19 on `/get-started/` | page text | False positive. Neither page contains a U+2014 em dash. The hits are CLI flags (`--show`, `--no-deps`, `--save-video`, …). | none |
| numbered-section-markers: 01–05 and 08 on `/`; 01–04, 11, 12 on `/get-started/` | How it works steps; receipt time 08:58; "01 of 04"; Python 3.11 / 3.12 | Legitimate. Two real sequences, plus data. | none |

**Browser detector.** `detect-antipatterns-browser.js` was injected with Playwright into each page at 1440 and
390. The mutation preflight passed.

| Rule (count at 1440) | Verdict |
|---|---|
| low-contrast (landing 15, dashboard 3–4, Get started 1) | False positives, from three misreadings: (1) the first stop of a gradient taken as the background (the amber glow in `.how`, the tint on `.kpi--hero`, the glass on `.way--second`, the translucent `.rail__card`); (2) SVG `fill` read as CSS `color` on the HUD chips; (3) the rail line taken as the background of `.feed-meta`. The real pairs are in DESIGN.md's contrast table. The `.how` hits do confirm the amber glow (fix 4). |
| gradient-text, theater-slop-phrase (every page, on body) | False positives. No element computes `background-clip: text`, and no page text says "theater". The detector matched its own injected source. |
| ai-color-palette (landing) | True and accepted. Violet means "standing" on photos (user, 2026-11-14). |
| clipped-overflow-container (`#main-content`, the Results tabs) | By design: `overflow-x: clip` and a scrolling tab row. The real clipping bug, the Open menu, comes from a stacking context (fix 1). |
| nested-cards (`.now__screen`) | False positive. It is a media frame inside a card. |
| cramped-padding (hero eyebrow, CTA, FAQ list, flush tables) | False positives: an icon pill, buttons sized by min-height, hairline rows, and tables that are flush by design. |
| line-length: `#door-note` 112, `#live-note` 85, the `#sources` sub 85, `.method__sources` 87 | Real, P3. Cap at 75ch. The footer line (169) is a false positive: one short sentence. |
| dark-glow (`.pl__tile`) | Real and minor. Remove the coloured glow on the loader tile. |
| gpt-thin-border-wide-shadow (teaser window, menu) | Advisory. This is normal elevation for a device frame and a popover. |

### Ten most valuable fixes (ranked)

1. **P1 · The Open menu hides under Right now and the key figures (900 px and wider).**
   - Cause: `src/styles/dashboard.css:10` sets `.dash-band { isolation: isolate }`, which keeps `.dmenu__panel`
     (z 60) under `.now` and `.kpis` (z 2, `:601`, `:169`).
   - Measured at 1440: the panel spans y 202–541 and the card starts at 528. A hit test 6 px above the panel's
     bottom lands on `.now__card`, and the "Print report" row loses its lower edge.
   - Fix: remove `isolation: isolate` (`:10`), set `.dash-band__bg { z-index: 0 }` (`:16`) and
     `.dash-band__inner { position: relative; z-index: 3 }` (`:21`).
   - Verified by injecting that CSS: the hit test lands inside the panel and the band's drawing is intact.
2. **P1 · Labels collide on the Right now stage** (`src/scripts/liveStage.ts`).
   - `thing()` (`:252–268`) writes object names under each dashed box, outside the label-collision pass. Bones and
     person chips cross them ("lap|top" on P1 and P2), "cell phone" lies over P2's arm and is cut off at the stage
     edge at 390, and the "•••" conversation tag sits under P4's chip.
   - Fix: draw object names in the label pass (`:188–190`, `placed`) as small ink chips, or drop the text (the
     side list already says "At a computer" and "On the phone").
   - Wording: say "phone", not COCO's "cell phone".
   - The "N in view" tag (`:248`) counts a different snapshot from the side panel ("5 in view" beside "4 people
     in view") and repeats it. Hide the tag when the side panel sits beside the stage.
   - Then regenerate `src/assets/dashboard-sample*.webp`, because the landing teaser shows the same collisions.
3. **P1 · Door check-in axis labels overlap at 390** (08:00 / 10:00 and 16:00 / 18:00).
   - Cause: `src/scripts/dashboard.ts:1811` picks the tick step from the number of hours only, so six labels share
     a 165 px plot.
   - Fix: pick the step from the plot width (at least 56 px per label), as the timelines already do (`niceTicks`,
     `:1175`).
4. **P2 · Amber appears outside moments on the landing** (the owner's rule).
   - `src/components/HowItWorks.astro:21`: remove `warm: true` from the List step (the amber 05 node and rail
     segment).
   - `HowItWorks.astro:111`: remove the amber radial glow.
   - `src/components/DashboardTeaser.astro:88`: `.sample-tag` is a filled `#f59e0b` with a hand-picked `#1f1300`.
     Give it the dashboard's neutral sample chip instead: `--on-ink` text, an 8 % white fill and a 22 % white
     ring.
5. **P2 · The hero stat tiles** (`src/components/Hero.astro:64`, `:116–119` `.hero__trust`).
   - Three boxed serif numbers under the CTAs follow the hero-metric template, and "research video sets" is
     jargon.
   - Fix: one quiet trust line in `--on-ink-2`, with no boxes and no serif numerals. Take the wording from
     facts.ts and have it fact-checked.
6. **P2 · Text under 12 px in the drawings** (the owner's rule).
   - **Room tour** (`src/components/RoomTour.astro:177, 178, 198`, HudBox `s={0.72}`):
     - The chips render at 9.5 px at 1024 and 11.6 px at 1280–1440.
     - Raise `s` to about 0.92, or hide `.hud-chip` below 1200 px; the card types the same line.
   - **Hero** (`Hero.astro:31`): the chips render at 11.3 px at 1024. Scale `s` up between 769 and 1280 px.
   - **Camera card** (`DayTimeline.astro:72`): the chip renders at 10.3 px at 390. Hide `.hud-chip` at 560 px and
     below.
7. **P2 · The dashboard header is misaligned with the page.**
   - At 1440 the logo sits at x 147 and the title at x 80: the header uses the 1180 px container, the dashboard
     1280 px.
   - Fix: add `body:has(.dash) .site-header { --container: 1280px; }` to `dashboard.css`.
   - Verified: this leaves the same 17 px capsule inset as on the landing.
8. **P2 · Get started has a 228 px hole** between "How the check decides" and "Stages 3 and 4" (the other stage
   seams are about 140 px).
   - Cause: SetupCheck's `<script>` renders between `#check` and `#run`, so the light-to-light seam rules
     (`global.css:255–256`, `+ .section`) never match there. Measured padding: `#check` bottom 104 px and `#run`
     top 104 px, against 62.4 px on the other seams.
   - Fix: move the `<script>` inside the `<section>` in `src/components/SetupCheck.astro`, or allow `+ script +`
     in both selectors.
9. **P2 · People table headers break one word per line at 1440** ("USING / A / PHONE", "TIME / IN / VIEW").
   - Cause: uppercase mono headers with `white-space: normal` (`dashboard.css:558–559`).
   - Fix: cap the headers at two lines with `text-wrap: balance` and a minimum column width. Keep the words.
10. **P2 · Phones.**
    - **Right now starts below the first screen.** The band is about 750 px tall, so the stage starts at y ≈ 825
      of an 844 px screen.
      - Cause: the decorative ribbon (`aria-hidden`) takes about 400 px of the band.
      - Fix: hide `.ribbon` at 560 px and below (`dashboard.css:63`). The summary and the trend chart carry the
        same numbers.
    - **The door figure is squeezed.** "Still in at the end" wraps to one or two words per line at 390.
      - Where: `.door__stats`, `:679–683`.
      - Fix: below 560 px, stack the ring above its text or use one column.

### Further notes (P3)

- **Spacing.** The room tour has 160 px of empty space under it at 1440, against 84 px under Results.
- **Motion** (house rule: transform and opacity only):
  - `.dash-nav` animates `top`.
  - The header capsule transitions background, border and box-shadow.
  - The job bar animates `width`.
- **Ink tokens.** `.dash h1 { color: #f8fafc }` (`dashboard.css:25`) should use `var(--on-ink)`.
- **Line length.** Cap `#door-note` (112 characters per line), `#live-note` and the `#sources` sub at 75ch.
- **Phone dialog.** Cancel and Start stack ragged and right-aligned. Use a full-width stack with the primary
  action first.
- **Live band.** The white "Clock time / Time into run" pill is the loudest control in the band, for a secondary
  setting. Use the quiet segmented style on ink.
- **Type scale.**
  - The landing uses 22 sizes at 1440, with near-duplicates (15 / 15.5 / 15.9 / 16, 13 / 13.5, 44 / 45.6).
  - "Stage n" labels are set in Fira Code, though they are labels, not code. Use Manrope 700, as round 1's
    fix 15 did.
- **Copy:**
  - "Busiest on sample-cam-A 6:34 into the run" → "Busiest on sample-cam-A, 6:34 into the run".
  - "3 of 6 of those who checked in that day" → "3 of the 6 who checked in that day".
  - "4 of the 6 have been tested" → "Four of the six".
  - The live note can lose its first clause.
- **Empty dashboard.** It shows three identical icon cards over a half-empty canvas. That is acceptable for a
  state that teaches the three ways in.
- **Timelines.** Moment glyphs at an entry still stack, as known since round 1.

### Suggestions NOT applied (for the design-director)

- **Fraunces:**
  - It is on impeccable's reflex-reject list.
  - The product register bans display faces in data, which covers the key figures, the Right now count and the
    door figures.
  - Both come from the owner's frozen 2026-11-14 decision. If typography reopens, Manrope 800 with tabular
    numerals is the in-token alternative for the dashboard's numbers.
- **One sample chip.** The landing teaser and the dashboard should share one sample-chip style (fix 4 does this
  by hand).
- **Violet** (standing on photos, working in charts) was accepted in round 2.

### NOT CHECKED

- Safari, Firefox and real phones. Every shot is Chromium emulation.
- Right now with a real monitor running. There is no `live/<camera>.json` on this machine, so Right now was seen
  in sample mode only.
- Keyboard focus visuals beyond the dialog's first focus, and hover states.
- The setup check past question 1, Print report, and the upload job bar (no upload was started, as instructed).
- Screen-reader output, which belongs to the accessibility-reviewer.
- The fixes after a rebuild. Fixes 1 and 7 were checked only by injecting CSS.
