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

---

## Round (2026-12-02): live view, video processing, door check-in

compliance-agent, review only. Checklist: `.claude/skills/compliance/SKILL.md` §1–3, applied to what is new since the 2026-11-13 round:
- `office/live.py` and `office_monitor.py`: `live/<name>.json`, `--no-live`, `--pace`.
- `serve_dashboard.py`: `/api/live`, `/api/checkins`, `/api/jobs`, `POST /api/videos`.
- `checkin.py` and `office/faces.py`: the door check-in.

- **Build checked:** `web/dist`, built 19:04. No file under `web/src/`, `office/` or the three Python scripts is newer than the build.
  - The server at http://127.0.0.1:8000/ serves the same bytes (GET only): sha1 `43de633d…` for `/`, `7816ddc6…` for `/dashboard/`, `25c2c18f…` for `/llms.txt`.
  - Text built by JavaScript (`#privacy-text`, `#door-note`, `#counted-list`) was read in `src/scripts/dashboard.ts`, and the same strings were found in `dist/_astro/*.js`.
- **Mode:** review only, on the caller's instruction. Nothing was edited, rebuilt or POSTed, so every status below is **open** or carries over.
- **Gate (`node scripts/gate.mjs`, read-only):** `gate: 3 pages, 0 blocker(s), 0 warning(s) → PASS`. Its compliance checks (`gate.mjs:140-150`: the transparency note, "non-commercial", no "open source", generated-photo labels) all pass. None of them covers the findings below.

### Overall: **FAIL** · score 6.5/10

| Area | Score | Why |
|---|---|---|
| Licences | 7/10 | No "open source" claim, no LICENSE glossed over, MM-Office non-commercial stated twice and gate-checked. The landing page's commercial answer misses the face models (R2-4) and names no hand dataset or Ultralytics (R2-8). |
| Monitoring wording | 7/10 | The transparency note is on `/` and `/get-started/`, and the room monitor never claims to identify anyone. The upload dialog implies real-time speed (R2-3), and room and door wording blur on the dashboard (R2-9, R2-10). |
| Privacy vs code | 5/10 | The new table rows for `live/<name>.json` and uploads match the code exactly. The door check-in's stored data is missing from every privacy statement (R2-1), and three sentences deny the upload that "Process a video" performs (R2-2). |
| Personal data | 10/10 | Only the owner's public repository URL. The sample door log uses "Person A" to "Person F". |

One blocker is open. With R2-1 to R2-4 fixed the site would be **PASS-WITH-WARNINGS**; with the minor findings fixed too, **PASS**.

### Findings

| # | Severity | Page text (route · selector · source) | Code it contradicts | Fix | Status |
|---|---|---|---|---|---|
| R2-1 | blocker (not gate-checked) | **The door check-in's stored data is missing wherever the site makes privacy promises.**<br>– `/` `#faq` "Does it recognise who someone is?" ends: "…it recognises the faces of people who were enrolled for it on purpose, and no one else." (`faqs.ts:21`).<br>– `/` `#privacy` `details.stored` "Every file it writes, and when" has no check-in row (`Privacy.astro:24-32`).<br>– The same page promises "Numbers, not names" (`Privacy.astro:18`) and "0 frames kept, unless you ask" (`Hero.astro:67`).<br>– `/llms.txt` has the same gap (`llms.txt.ts:19-22`).<br>– Only the dashboard's `#door-note` mentions snapshots (`dashboard.ts:1878`). | – `checkin.py:246-248` saves the whole camera picture each time an unknown visitor is logged. No flag turns this off.<br>– `checkin.py:236-242` and `office/faces.py:144-155` fingerprint every face at least 24 px wide (`faces.py:44`), enrolled or not.<br>– Enrolled people's photos and face fingerprints are kept in `../faces/photos/<name>/` and `gallery_<model>.npz` (`checkin.py:13-19,133-134,157-158`; `faces.py:176-178`).<br>– Names and times go to `checkins.csv` (`checkin.py:191-196,219-228`).<br>– `serve_dashboard.py:176-204` serves those names to the dashboard. | (a) Add three rows to the `stored` table in `Privacy.astro`:<br>– `checkins.csv` · "Only while the door check-in runs (checkin.py run); appends" · No · "Each enrolled person's name, or unknown, with check-in and check-out times, face-match score and camera".<br>– `../faces/` · "When someone is enrolled (checkin.py enroll); checkin.py remove deletes it" · Yes · "Their photos and face fingerprints, outside the repository".<br>– `checkins/unknown/<time>.jpg` · "Always: each time the door check-in logs an unknown visitor" · Yes · "The whole camera picture at that moment; the dashboard counts these, never shows them".<br>(b) Add a home FAQ entry after the first one: `{ q: 'What does the door check-in keep?', a: 'It is optional and separate from the room monitor. It keeps photos and face fingerprints of the people enrolled for it in ../faces/, outside the project, and logs their names and times. It still looks at every face that passes the door camera, and saves a picture of each one it cannot match. The dashboard counts those pictures but never shows them.' }` (62 words).<br>(c) `Privacy.astro:18`, append: "Only the optional door check-in names anyone, and only people enrolled for it."<br>(d) `llms.txt.ts:22`, after "on purpose", insert: ", keeps their photos in ../faces/ and saves a snapshot of each unknown visitor". | open |
| R2-2 | major | **Three privacy sentences say the dashboard uploads nothing, but it now sends videos for processing.**<br>– `/` `#privacy` item "Stays on your computer": "The dashboard runs on your own computer and only reads the list. A file you open in it never leaves your browser." (`Privacy.astro:20`).<br>– `/dashboard/` `#counted-list` "Privacy": "…Everything here is worked out in your browser; nothing is uploaded." (`dashboard.ts:857`).<br>– The landing screenshot shows "· nothing uploaded" (`src/assets/dashboard-sample.webp`, top right), while the code now says "nothing leaves this computer" (`dashboard.ts:2067`). | – **Open → Process a video** (`dashboard/index.astro:67-69`) sends the file by XHR POST (`dashboard.ts:1611-1634`).<br>– `serve_dashboard.py:421-460` writes it to `../results/uploads/<id>/`, and `:292-316` runs `office_monitor.py` on it. | – `Privacy.astro:20` → "The dashboard runs on your own computer. A file you open in it is read in your browser; a video you choose to process goes only to the monitor on this computer, and its copy is deleted once processed (unless you started the dashboard with --keep-uploads)."<br>– `dashboard.ts:857`, last sentence → "Everything here is worked out in your browser. A video you process goes only to the monitor on this computer."<br>– Then regenerate `dashboard-sample.webp` (brand-assets). | open |
| R2-3 | major | **The upload dialog implies the monitor keeps up in real time.** `/dashboard/` `#upload-dialog .updlg__speed`: "**Like a live camera** Plays at the video's own speed, so Right now follows it as it happens." (`dashboard/index.astro:530`) | – `--pace` only stops the monitor running ahead: "never run ahead of the video's own clock … (a slower computer simply falls behind)" (`office_monitor.py:101-104,245-249`).<br>– On a laptop CPU the pose model takes 191 ms per frame at the default `--imgsz` (`:88-91`), about 5 frames a second. A 30 fps video at `--every 2` needs 15.<br>– The site itself says keeping up live "has not been measured" (`faqs.ts:37`).<br>– Skill §2 allows no real-time claim. | `:530` → "**Like a live camera** Never runs ahead of the video's own speed, so Right now follows it like a live camera. A slower computer falls behind." | open |
| R2-4 | major | **The landing page's licence answer leaves out the face models.** `/` `#faq` "Can I use it commercially?" names MM-Office, MEVA, the hand datasets and "the models that find people and objects", but not the door check-in's face models (`faqs.ts:45`).<br>– `/llms.txt` repeats the same answer (`llms.txt.ts:42`).<br>– Only `#door-note` names them, and only once check-in rows are loaded (`dashboard.ts:1879`). | – `office/faces.py:28-34` downloads InsightFace's `buffalo_l` pack by default.<br>– The repository records no licence for it: README:613-615, `checkin.py` and `faces.py` say nothing.<br>– Outside the repository, InsightFace's README (read 2026-12-02) says its models "are available for non-commercial research purposes only" and asks users to contact InsightFace about licensing `buffalo_l`. | Replace `faqs.ts:45` (also fixes R2-8, 68 words): "Check each part first. MM-Office, used to tune and test the rules, is licensed for non-commercial research use. The optional trained model learned from MEVA; the hand detector from EgoHands (Bambach et al., ICCV 2015), COCO-Hand-S and HaGRID, each under its own terms. Ultralytics and its YOLO11 models, and the door check-in's InsightFace face models, have their own licences. The project states no licence yet: ask its author." The owner should also record InsightFace's terms in the README Credits; only then may the site state them. | open |
| R2-5 | minor | **Some sentences about what is saved leave out the default live file.**<br>– `/` `#privacy` "No video on disk": "Only the list of events is saved." (`Privacy.astro:17`).<br>– `/` `#faq` "Where does the data go?": "a database and two spreadsheet files" (`faqs.ts:41`).<br>– `/llms.txt`: "It stores a table of events (SQLite + CSV), not video" (`llms.txt.ts:19-20`). | `live/<name>.json` is written by default (`office_monitor.py:98-100,226-229`; `live.py:4,28`). The table row (`Privacy.astro:29`) already says so correctly. | – `:17` → "Only the list of events is saved, plus who is in view right now as body points, overwritten as it runs. Video is kept only if you switch on video saving."<br>– In `faqs.ts:41`, after "two spreadsheet files", add: ", plus a small file of who is in view right now, overwritten as it runs". | open |
| R2-6 | minor | **The promise that the copy is deleted skips the opt-out.** `/dashboard/` `#upload-dialog .updlg__note`: "Its copy is deleted once processed" (`dashboard/index.astro:537`). The same promise is in `faqs.ts:168` (not rendered). | `--keep-uploads` keeps the copy (`serve_dashboard.py:91-92,346-349`). `/api/status` does not report the setting (`:255-256`), so the page cannot know. | `:537` → "…Its copy is deleted once processed, unless the server was started with --keep-uploads; the log keeps rows, never frames." | open |
| R2-7 | minor | **Today's privacy answers render nowhere.**<br>– `FAQS.privacy` (`faqs.ts:153-178`) is used by no route. Only `FAQS.home` (`index.astro:26,45`; `llms.txt.ts:42`) and `GET_STARTED_FAQ` (`get-started/index.astro:19`; `llms-full.txt.ts:24`) render.<br>– "Who can open the dashboard?" and "../faces/" appear 0 times in dist.<br>– So nothing tells readers that `--host 0.0.0.0` offers the events, live positions and door names to the network. `#privacy-text` "nothing leaves this computer" then shows on other computers.<br>– Latent: "no re-identification" (`faqs.ts:160`). | – `serve_dashboard.py:99,211-212,489-492` (host, loopback check, `--allow-uploads`).<br>– `--tracker botsort` has `with_reid: True` (`office/tracker_botsort.yaml:15`; `office_monitor.py:86-87`). | – Add `FAQS.privacy[3]` ("Who can open the dashboard?") to `GET_STARTED_FAQ` (`faqs.ts:232`). This keeps the technical text off the plain-language home page and reaches `llms-full.txt`.<br>– In `faqs.ts:160`, "no face recognition and no re-identification" → "no face recognition, and nothing links a person across videos". | open |
| R2-8 | minor | **The licence answer names none of its parts.** `/` `#faq` (`faqs.ts:45`): "the hand detector from three hand datasets … The models that find people and objects, and the software they run on". EgoHands, Bambach, COCO-Hand, HaGRID and Ultralytics appear 0 times on `/`. | Skill §1; README:598-615. | The new text in R2-4 covers it. | open |
| R2-9 | minor | **On the dashboard, statements about the room and the door blur together.**<br>– `#counted-list` "Visits": "…Nobody is identified." (`dashboard.ts:846`) appears beside the named Door check-in panel.<br>– `#door-note`: "Snapshots of unknown visitors stay on the monitor's disk" (`dashboard.ts:1878`). | The snapshots are whole camera pictures that `checkin.py`, not the monitor, writes to `../results/checkins/unknown/` (`checkin.py:217-218,246-248`). | – `:846` → "…The room cameras identify nobody."<br>– `:1878` → "Snapshots of unknown visitors (the whole camera picture) stay in ../results/checkins/unknown/ and are never shown here." | open |
| R2-10 | minor (round-1 #12) | `/dashboard/` `#cams-title` "Who was in view" (`dashboard/index.astro:430`); "Time in view per person" (`:382`). | Ids are tracks (`office_monitor.py:208`: a new tracker for each source). | As in round 1: "Tracks over time" and "Time in view per track". | open |
| R2-11 | note | `Privacy.astro:30` says the copy exists "Only while it is being processed". This holds on the normal path. | `_clean` runs on a daemon thread after the monitor exits (`serve_dashboard.py:290,316,346-349`), but `main()` returns right after `jobs.shutdown()` (`:514-520`). If the server stops mid-job, the copy may stay in `../results/uploads/<id>/`. | Clean `../results/uploads/` at startup, or join the job thread in `shutdown()`. This is a code change for the owner to decide. | NOT CHECKED at runtime |

### Matches the code (no action)

- **`live/<name>.json` row** (`Privacy.astro:29`):
  - Written by default, at most four times a second (`live.py:28`).
  - `--no-live` turns it off (`office_monitor.py:98-100`).
  - Holds positions and labels, never a frame (`live.py:12-15,37-44,76-90`).
  - Holds one moment, overwritten each time (`live.py:96-106`).
- **Upload row** (`Privacy.astro:30`):
  - The copy goes to `../results/uploads/` (`serve_dashboard.py:87-88`).
  - It is deleted once processed unless `--keep-uploads` (`:91-92,346-349`).
  - The monitor runs on it without `--save-video` (`:293-295`).
- **Upload access**: "goes only to the monitor on this computer" (`dashboard/index.astro:537`) holds by default.
  - Uploads are on only when the server listens on loopback, unless `--allow-uploads` (`serve_dashboard.py:211-212,489-492`).
  - A POST must carry `X-Roomlog: 1` and, if the browser names its origin, this server's own origin (`:413-419`). The page sends the header (`dashboard.ts:1615,1729`).
- **Dashboard row and Get started stage 4**: "listens on 127.0.0.1 and opens events.db read-only" and "on 127.0.0.1 only" match `serve_dashboard.py:99,113-115`.
- **Right now**: `#now-caption` "Stick figures drawn from body points. No image leaves the monitor." matches `live.py`.
- **Door panel**:
  - `#door-sub` (`dashboard.ts:1768-1770`) and `#door-note` match `facts.ts` `CHECKIN` and the code: `faces.py:40` MATCH 0.40; `:231` confirm 3, unknown_s 2.0; `checkin.py:70-71` `--away-s` 60.
  - The note states the InsightFace licence and does not resolve it.
  - "never shown here" matches `serve_dashboard.py:188-190`, which counts `.jpg` files and never serves them.
  - With door rows loaded, `#privacy-text` switches to "door: names of enrolled people" (`dashboard.ts:2066-2068`).
- **Opened CSVs** are read with `file.text()` (`dashboard.ts:2136`). No third-party host is in the build: only github.com, w3.org, schema.org and the text "127.0.0.1".
- **Identification (room monitor)**:
  - "Not in the room … P3 is not a named employee" (`faqs.ts:21`).
  - "Numbers are never linked between videos" (`Privacy.astro:18`): a new tracker for each source (`office_monitor.py:208`).

### Checklist results

1. **Licences.**
   - No LICENSE file on `main` or `office-monitor`; the only one is the vendored `.claude/skills/ui-styling/LICENSE.txt`.
   - "open source" appears 0 times in dist, and the gate checks it.
   - "non-commercial" appears 3 times on `/` (FAQ, JSON-LD, Results), matching `fetch_mm_office.py:17`.
   - "The project itself states no licence yet, so ask its author" points the reader to the author and decides nothing for them.
   - Gaps: R2-4, R2-8.
2. **Monitoring people.**
   - The transparency note is on `/` (`Privacy.astro:68`) and `/get-started/` (`get-started/index.astro:37`), and the gate checks it.
   - The room monitor never implies identification. The door check-in is described as recognising enrolled people only; that is accurate but incomplete (R2-1).
   - "real-time" appears 0 times.
   - No accuracy claim goes beyond `facts.ts`. The door check-in makes no accuracy claim, and `CHECKIN` holds only thresholds.
   - Gaps: R2-3, R2-9, R2-10.
3. **Privacy vs code.** The new table rows are right. The summary sentences are not, and the door check-in is missing everywhere: R2-1, R2-2, R2-5, R2-6, R2-7, R2-11.
4. **Personal data.** PASS.
   - The only identifier is `github.com/faizanamer123/AI-monitoring-system` (19 times across the build).
   - No e-mail addresses or phone numbers.
   - The sample door log uses "Person A" to "Person F" (`checkins.ts:138-152`), labelled "placeholder names, not a record of anyone" (`dashboard.ts:1769`).
   - README authors and maintainers appear 0 times in dist. The unrendered `faqs.ts:199` still names four authors; if the `about` group is ever rendered, use "Bambach et al.".
5. **Skill drift.** `SKILL.md` §1–2 were written before `checkin.py`, the live file and uploads.
   - §1 should add the InsightFace face models.
   - §2 "Never imply identification" needs the door check-in exception and a rule to disclose its snapshots.
   - §2's list of what is written should add `live/<name>.json` and `--no-live`, `--keep-uploads` and `--allow-uploads`, `checkins.csv`, `../faces/` and `checkins/unknown/`.
   - Round-1 #13 (generated images) is still open.
   - Suggested gate BLOCKER: if dist mentions "check-in", `/` must contain "unknown visitor".

### Status of the 2026-11-13 findings

- **Fixed:**
  - 1: `faqs.ts:44-45`, the Results line and `gate.mjs:144`. The rest is R2-8.
  - 2 and 3: `Hero.astro:38`.
  - 4: the log card is gone.
  - 5: `ASSETS.md:94`.
  - 6: the selector no longer shows photos, and the alts begin "Generated illustration:".
  - 7: `ASSETS.md:130`.
  - 9: `brand-assets/SKILL.md:19`.
  - 10: `index.astro:23` and the setup-check options.
  - 11: the summary sentence, including in the screenshot.
  - 14: `gate.mjs:140-150`.
  - 15: `get-started/index.astro:37`.
  - 17: "real-time" appears 0 times.
  - 18: `photos.ts:49`.
  - 19: `photos.ts:23`.
- **Covered by the fixes above:** 16.
- **Open:** 12 (now R2-10) and 13.
- **NOT CHECKED:** 8.

### NOT CHECKED

- How `serve_dashboard.py` behaves at runtime (uploads, cancel, clean-up after the server stops, the `--host` and `--allow-uploads` paths): no POST, restart or second server was allowed.
- A `checkin.py` run, and what an unknown-visitor snapshot actually shows.
- The dashboard in a browser with live data or `?sample`. Text built by JavaScript was read in the source and the bundle.
- `web/README.md` and the root README against the site; neither is site copy.
- InsightFace's licence beyond its two READMEs, read once, outside the repository.
- Round-1 #8 (contrast of the photo labels).
