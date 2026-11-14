# Compliance – web/ (compliance-agent, 2026-11-13, round: generated photos)

Checklist: `.claude/skills/compliance/SKILL.md`, plus the generated-photo rules in
`meta/ASSETS.md`, `.claude/skills/image-pipeline/SKILL.md`, `web/CLAUDE.md` §3 and the
user's standing lesson (`meta/FEEDBACK.md`, 2026-11-13).

- **Build checked:** `web/dist` (built 19:49). The copy served at http://127.0.0.1:8000/ is the same file (same sha1 for `/`).
  No photo exists yet, so the build renders the SVG fallbacks. The photo branches were
  reviewed in source: `Hero.astro`, `CapabilitySelector.astro`, `Privacy.astro`, `PageHero.astro`, `photos.ts`.
- **Mode:** report only, on the caller's instruction. Nothing in `src/` was edited and
  nothing was rebuilt, so every status below is **open**.
- **Gate (`node scripts/gate.mjs`, read-only):** `WARN / photo-band no photo band` → `gate: 3 pages, 0 blocker(s), 1 warning(s) → PASS`.
  The gate has no compliance checks (finding 14).

## Overall: **FAIL**

There are 2 must-fix findings. Finding 1 is live in the current build. Finding 2 goes live
as soon as `hero-office.*` is added. With both fixed, the site would be **PASS-WITH-WARNINGS**.

## Findings

| # | Severity | Finding | File:line | Fix | Status |
|---|---|---|---|---|---|
| 1 | must-fix | No licence or dataset credit is on any rendered page. The FAQ group `about` holds "Can I use it commercially?", the datasets FAQ and the EgoHands credit, but no page renders it. The landing page uses `FAQS.home` and Get started uses `get-started` and `setup-check`. The built pages and `llms.txt` contain "non-commercial", "Apache", "BSD-3", "HaGRID" and "COCO-Hand" 0 times. EgoHands appears only in one score line in `llms.txt`. The about page and the hands band carried these statements and both are gone. | `src/data/faqs.ts:175-196` (unused), `src/pages/index.astro:26,45`, `src/pages/get-started/index.astro:18` | (a) Add to `FAQS.home` after "Where does the data go?" (`faqs.ts:41`). This one change covers the landing FAQ, its JSON-LD and `llms.txt`: `{ q: 'Can I use it commercially?', a: 'Check each piece first. MM-Office, used to tune and test the rules, is licensed for non-commercial research use. MEVA trained the committed skeleton model; the hand detector was trained on EgoHands (Bambach et al., ICCV 2015), COCO-Hand-S and HaGRID, each under its own terms. The README names Apache-2.0 for MediaPipe and BSD-3-Clause for SSDlite; Ultralytics and its YOLO11 weights have their own licence.' }` (63 words). (b) `src/components/Results.astro:82`: "MM-Office is a set of office recordings." → "MM-Office is a set of office recordings, licensed for non-commercial research use." | open |
| 2 | must-fix (latent) | In the photo branch the hero keeps a camera overlay over the generated photo: a green live dot and the text `camera0 · 1280×720 · every 2nd frame`. This presents the photo as camera0's frame. It breaks the user's standing lesson ("never shown as a detection or a camera frame") and CLAUDE.md §3, and it contradicts the hero note. | `src/components/Hero.astro:44` | Replace the line with `<p class="hero__cam">Generated illustration · not a camera frame</p>` and drop the dot `<span>`. This also puts the label on the image, as ASSETS.md:352 requires. | open |
| 3 | should-fix | The hero note "The boxes and labels show what `--show` draws" reads as though the monitor drew them on this image. The note is also the last item in the copy column (`order: 9`, after the trust line). On phones it sits far below the 300 px photo band. | `src/components/Hero.astro:70`, `:124` | Change the text to: `Generated illustration, not a camera frame. The boxes and labels are drawn here in the style of <code>--show</code>; the monitor did not run on this picture.` | open |
| 4 | note | The hero log card (`P3 sit down`, `P7 enter`, `P5 on_call`) sits next to boxes with the same ids, so it reads as a log produced from the photo. The word "Example" exists only in the `aria-label`. | `src/components/Hero.astro:80-89` | Add a visible caption "Example rows" to the card. | open |
| 5 | should-fix | The hero prompt asks for a monitoring-camera viewpoint ("as a small camera on a high shelf would see it"). With tracker boxes on top, this is PRODUCT.md's "surveillance marketing" anti-reference. It also contradicts the STYLE block ("not a security or surveillance image"). | `meta/ASSETS.md:87-88` | Replace with "seen from a slightly raised viewpoint across the room, composed and lit like an architecture-magazine photograph". | open |
| 6 | should-fix | The capability-card note is inaccurate and sits in the wrong place. "The label on each shows the row the monitor would write" is wrong: `P5 standing \| on_call` is the on-screen label that `draw()` writes (`office_monitor.py:150`), not an events row. The note is a single line under the whole selector. A card seen alone, or read with a screen reader (which gets only the alt), has no disclosure. | `src/components/CapabilitySelector.astro:96`; `src/data/photos.ts:37-42`; `meta/ASSETS.md:355-356`; `.claude/skills/image-pipeline/SKILL.md:22-23` | Change the note to: "Photos are generated illustrations, not camera frames. The label on each is drawn here in the style of `--show`; the monitor did not run on these pictures." Prefix the six capability alts with "Generated illustration: ". In ASSETS.md and image-pipeline, change "the kind of row the monitor writes" to "the kind of label `--show` draws". | open |
| 7 | note | The posture card's label `P3 sitting` sits bottom right. The prompt puts the seated person on the left and the walking person on the right, so the label would land on the wrong person. | `src/data/photos.ts:37`; `meta/ASSETS.md:122-125` | Change the prompt to "on the right, one person seated upright at a desk; in the middle, one person standing at a standing desk; on the left, one person walking past carrying a notebook". | open |
| 8 | should-fix | The disclosure labels may be hard to read (NOT CHECKED: no image yet). `.privacy__credit` is white 12 px text with only a text shadow, over a "plain floor" in #F5F8FB/#EDF2F7. `.phero__credit` (#c3cedc) sits bottom right, where the scrim is lightest. | `src/components/Privacy.astro:44,102`; `src/components/PageHero.astro:78,93` | Give both a chip, `background: rgb(7 12 22 / 0.65); padding: 0.15rem 0.55rem; border-radius: 999px; width: fit-content;`, and drop the text shadow. Run `contrast.mjs` once the photos exist. | open |
| 9 | should-fix (latent) | The OG image is a 1200×630 screenshot of the live hero. Once the hero has a photo, the shared card will show generated people with tracker labels. The note, last in the copy column, falls outside the crop. | `.claude/skills/brand-assets/SKILL.md:13,16-18` | Finding 2 puts the label inside the image area. Also add to brand-assets: "If the hero shows a generated photo, the OG image must show the 'Generated illustration' label." | open |
| 10 | should-fix | "Who …" wording suggests identification. This includes the meta, OG and Twitter description that search and social cards show. | `src/pages/index.astro:23`; `src/lib/setupCheck.ts:30-31` | `index.astro:23` → "Logs when people sit, stand, walk, take calls, come and go on camera: anonymous ids, rows instead of video. Python code, scored on MM-Office and MEVA." `setupCheck.ts:30` → `'Sitting, standing and walking'`; `:31` → `'People coming in and going out'`. | open |
| 11 | should-fix | The dashboard's summary sentence counts tracks as people and states an unscored label as fact. It is also visible in `dashboard-sample.webp`. "Half the people were in view for 7 min or longer" counts tracks (the People seen tile at `:311` says so). "55% of the time in view was spent working at a computer" presents an unscored label as what people did. | `src/scripts/dashboard.ts:245`, `:250` | `:245` → `add('Half the tracks lasted '); strong(...); add(' or longer')`; `:250` → `` ` of the time in view was labelled ${label(top).toLowerCase()}.` ``. Then regenerate `src/assets/dashboard-sample.webp` (brand-assets). | open |
| 12 | note | The dashboard uses "per person" where it means tracks. | `src/scripts/dashboard.ts:325`; `src/pages/dashboard/index.astro:212,263,265` | `:325` "per person, from appearing…" → "per track, from appearing…". `:212` "Time in view, per person" → "Time in view, per track". `:263` "Who was in view" → "Tracks over time". `:265` "Each row is one person:" → "Each row is one anonymous id, valid in one video only (one person can have several):". | open |
| 13 | should-fix | The compliance skill has no rules for generated images, although `photos.ts:6-7` cites it as the source of the labelling rule. | `.claude/skills/compliance/SKILL.md` | Add a "§4 Generated images" with these rules:<br>– Each photo is labelled "Generated illustration" on or beside the image. The label also reaches screen readers (alt prefix or figcaption) and appears in OG and social crops.<br>– Overlays are the site's drawing in the `--show` style. They are never presented as a detection. No camera overlay, camera id or live dot over a photo.<br>– Adults only. No real or public persons, no identifiable faces, no logos.<br>– No CCTV or monitoring-camera viewpoint in prompts. | open |
| 14 | should-fix | The gate checks nothing on this checklist, so finding 1 regressed with 0 blockers. | `scripts/gate.mjs` | Add BLOCKER checks:<br>– `dist/index.html` contains "It still watches people" and "non-commercial".<br>– No `/open[- ]source/i` anywhere in dist.<br>– If `src/assets/photos/` holds an image, every page that renders one contains "Generated illustration". | open |
| 15 | note | Get started has no transparency line. It is the page where the camera gets switched on, and its new photo shows a webcam pointed into a room. | `src/pages/get-started/index.astro:36` | Add to the "Run it" text: "It still watches people: tell the people in the room, and check the rules where you run it." | open |
| 16 | note | OpenAI use and disclosure. The prompts are policy-safe: adults only, no real or public persons, no brands, logos or text.<br>– OpenAI's terms let the user use outputs, commercially too. Its usage policies bar presenting generated content misleadingly, and the labels address that.<br>– OpenAI embeds C2PA provenance in its images, but `astro:assets` (sharp → WebP) strips metadata. The visible label is therefore the only disclosure on the served file.<br>– For EU readers, AI Act Art. 50(4) (deep-fake disclosure) applies from 2 Aug 2026. A visible label per image is the safe reading (not a legal opinion). | `src/data/photos.ts`, `meta/ASSETS.md:11-36` | Covered by findings 2, 6 and 8. | open |
| 17 | note | "real-time" in the JSON-LD describes the hand pipeline, which is allowed (README; `facts.ts` SPEED.handM1). Readers and LLMs may still take it as a claim about the monitor. | `src/layouts/Layout.astro:47` | Change to "Office activity monitor, plus the repository's earlier real-time hand pipeline: …". | open |
| 18 | note | An alt text does not match its prompt. The getStarted alt says "a small webcam clipped to the screen"; the prompt asks for "a small external webcam on a mini tripod beside it, pointed into the room". | `src/data/photos.ts:44`; `meta/ASSETS.md:319-320` | Make the alt match the image. Add to ASSETS.md step 2: "check the slot's alt in `photos.ts` against the rendered image". | open |
| 19 | note (fact-verifier) | The docs call `SIT DOWN` "the amber of the monitor's flash", but `draw()` draws that flash in red (BGR 0,0,255). No site copy claims the colour. | `meta/ASSETS.md:147-148`; `src/data/photos.ts:24`; `office_monitor.py:152-153` | Change the docs to "amber, the site's moment colour". | open |

## Checklist results

1. **Licences.**
   - The wording in `faqs.ts:190` still matches README:607-609 and `fetch_mm_office.py:17`.
   - No "open source" anywhere in `src/` or `dist/`, which is correct: the repository has no LICENSE file on either branch.
   - **FAIL:** no rendered page states the licences (finding 1).
   - Removing the real EgoHands photo along with the hands band was fine.
2. **Monitoring people.**
   - No identification claims. The home FAQ says "It never identifies anyone"; the day timeline says "Faces … never recognised"; the privacy section has "Anonymous ids".
   - "Ids are never linked across videos or runs" holds: `office_monitor.py:172` creates a new tracker for each source.
   - The transparency note is present: `Privacy.astro:69` → `dist/index.html` (1×).
   - No real-time or fps claim is made for the monitor.
   - Warnings: findings 10, 11, 12, 15.
3. **Privacy.**
   - The privacy items and the "What is written, and when" table match the code. Spot-checked: `office_monitor.py:70-86,216,383`; `serve_dashboard.py:44,59-60` (127.0.0.1, `mode=ro`); `office/cache.py:49`; `office/events.py:241-247`.
4. **Personal data.**
   - dist contains only the public repository URL (`facts.ts:8`). No e-mails or phone numbers.
   - The unused `faqs.ts:194` names four authors. The fix in finding 1 uses "Bambach et al." as the skill specifies.
5. **Dashboard screenshot.** PASS. It is labelled as sample data in five places:
   - the figcaption "Sample data · Simulated, never a recording" (`DashboardTeaser.astro:47-49`)
   - the window bar "dashboard · sample data" (`:35`)
   - the alt "on simulated sample data" (`:44`)
   - the badge in the image, "Sample data · simulated, not a recording"
   - the camera names `sample-cam-A/B`

   Regenerate it after finding 11.
6. **Prompts.** PASS: anonymous adults, nobody looking at the camera, no CCTV, fisheye or night-vision look, no text or logos, and the two scenes without people stay calm. The one exception is the hero viewpoint (finding 5).

## NOT CHECKED

- The rendered photos themselves (faces, hands, label contrast, box placement), because they do not exist yet.
- The hero photo-variant layout at 390 px.
- Ultralytics' own network behaviour.
- The dashboard's live-mode copy against a running `serve_dashboard.py`.
