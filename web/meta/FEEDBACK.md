# Feedback log

Dated entries of what the user asked for or corrected. Lessons that apply to every page
are distilled into SITE_STANDARDS.md.

## 2026-11-13
- "make a dashboard for it also landing page properly use skills and agents for
  reference from alpha.web … make website in english do all research wrt to my repo"
  → landing page + dashboard built; research done against the repository.
- "use skill, agents pipeline like used in alpha web but wrt to my website properly i
  want best results" + nine reference URLs (rathjegruppe home / versicherungen /
  ueber-uns / unsere-leistungen; meine-kinderversicherungen home / versicherungen /
  schutz-check / beratung / kontakt) → the alpha.web agents and skills set up in
  `.claude/`, and the site restructured to the reference sites' architecture: home with a
  day-timeline signature, a hub with a sticky selector and detail cards, six detail
  pages, a four-question setup check, and dark two-option CTA bands with a FAQ on every
  page. **Standing lesson:** the reference sites are the structural model for this site.
- "dont add uncesessary pages i want landing page and dashboard and if other pages that
  make sense" → cut from 15 pages to three: landing, get-started (install + setup check),
  dashboard. **Standing lesson:** a new page needs a job no existing page can do; prefer a
  landing-page section.
- impeccable context answers: brand register; "honest, technical, calm"; avoid generic AI
  SaaS, academic paper, insurance-site look, surveillance marketing; WCAG 2.1 AA.
- "dont add light dark theme use contrast of dark and white like used in [the nine
  reference URLs] … best suited fonts … what things to show like modern day dashboard to
  impress clients research properly make my website polished like modern day" → theme
  toggle and every dark-theme value removed: one theme, ink bands against white and ice
  sections (hero, dashboard band, photo band, footer, the dashboard's command band).
  Fira Code + Fira Sans → Manrope + Fira Code (code only). Dashboard rebuilt from a
  research pass over occupancy and analytics products: summary sentence, key figures,
  people over time with entries and exits, moments feed, time split, time in view,
  cameras compared. The landing page shows a real screenshot of it. **Standing lesson:**
  one theme; contrast comes from dark bands against white, not from a mode switch.
- "refine pages remove unnecessary part from home page also use images (images prompt i
  will generate with open ai) use in homepage proper prompts for it make a full refined
  version of this website use all agents and skills … ref websites wrt to my content" →
  home trimmed (hands band, models table, cache callout, per-capability step lists out;
  scoring method and file table into disclosures); nine generated-photo slots with SVG
  fallbacks, prompts in `meta/ASSETS.md` (alpha.web format); review agents run.
  **Standing lesson:** generated photos are allowed, labelled as illustrations, with no
  identifiable faces, and never shown as a detection or a camera frame.
- "replace this with something better also make sure the visuals of website are top class
  refine all things in website flaws are removed" (about the "A morning, as the log sees it"
  section) → replaced with "It writes down what happened, not what it saw": the generated desk
  photo with the monitor's box beside the morning as a plain list and a day strip; "Never kept"
  inside the camera card.
- "don't use complex words in website home page or complex technical" → home page rewritten in
  plain English (no model names, flags, file formats or metric jargon; detail stays on Get started
  and in disclosures). **Standing lesson:** the home page speaks to clients in everyday words;
  technical detail belongs on Get started, in the README or behind a "technical detail" disclosure.
- "when scroll it should move to sit down/stand up, I don't have to click" → the capability list
  follows the scroll (stacked cards, sticky list marks the card in view, click jumps), as on the
  reference sites.
- "do research what should be placed in dashboard … compare with other companies … sell to clients … refine dashboard visuals" → research over Density, Butlr, VergeSense, Verkada, Envoy, Basking, Occuspace, Cisco Spaces, RetailNext, Stripe, Vercel, PostHog; built: Download CSV, a printable client report, clock time for live runs, readable run names, a Highlights panel (room-level, template-built), a "How this was counted" card with a privacy line, a sticky section bar, plain wording ("visits", "busiest moment", "typical visit"), "not seen yet" instead of 0%. Not built yet (next): compare runs, hour-of-day pattern, time-range brushing, click-to-filter by person.
- "improve the icon / favicon … animation when refresh … use agents to decide the best unique logo" → logo agent explored 24 concepts; "Frame → log" chosen (frame edge + two log rows + amber moment dot); new favicon set; 900 ms CSS draw-in on the landing and Get started headers, off on the dashboard and under reduced motion.
- 2026-11-14: "make bg colour dark … use contrast … improve visuals … and cards … inspect each [alpha-platform
  reference] link deeply, how cards, visuals, animation, logo are made … improve logo unique and also website
  name and also animation not appearing when refresh the page fix it" → "How it works" became a dark ink
  band with five illustrated step cards; the logo intro now starts after the first paint (`.brand-go`, set by
  Layout.astro after DOMContentLoaded + two frames, 1.5 s safety timer, bfcache replay) on every page, so it
  is seen on every refresh; the site is renamed **Roomlog** (repository stays AI-monitoring-system) with a new
  mark: an R drawn as a wall, a room in plan and an amber door swing (the enter / exit moment), integrated
  into the word as one lockup; favicon set redrawn. Name options and rejected marks: `meta/brand-source/`.
  **Standing lesson:** when the user reports a missing animation, check that it starts after first paint and
  under which motion setting they are looking (macOS Reduce motion turns the drawing into a fade).
- 2026-11-14 (same session, implemented): the reference patterns above across home and Get
  started, a load intro on every page, the dark header, photos in the How it works rows.
- 2026-11-14: "improve these boxes on images … not looking good" → HudBox (corner brackets, faint
  tint, dark label chips that stay inside the picture). "use bg svgs … when there is a light
  section so the bg doesn't feel empty" → GlyphField in every light section. "don't use green
  colour on box, it is light … don't use on_call, don't use underscore" → standing boxes violet,
  labels in plain words ("on a call", "using a phone"). "at hero section gradient should flow
  from left to right" → one smooth horizontal scrim. "use images inside these" (How it works
  rows) → generated photos and the dashboard screenshot with label chips.
  **Standing lessons:** labels on pictures are plain words, never code identifiers; colours on
  photos must stand out from a bright office (no light green); light sections carry a quiet
  drawn background, never a bare canvas.
- 2026-11-14: "refine dashboard properly and also landing page, it is feeling AI generated, give it
  unique visual touch everything" + "refer zahnspange-versichert and ukv-zahnzusatzversicherung"
  → serif display headings with an italic hand-drawn underline, a drawn room diagram for the six
  capabilities, the saved list as a printed receipt, numbered markers removed where not a
  sequence; dashboard: run ribbon, key-figure strip, printed event log, refreshed home preview.
  **Standing lesson:** uniqueness comes from pictures and objects drawn for this product (its room,
  its list, its run) and from type with a voice, not from more generic cards, pills and glows.
- 2026-11-14: "i said there should be unique visuals, refer website, see these are unique
  animations visuals in it, fix this" → the UKV teeth diagram's mechanics (auto tour with progress,
  ring, radar pings, halo, tap hint, pause) rebuilt as an animated room tour where each capability
  acts itself out, plus the tariff panel's slow reflection on three surfaces.
  **Standing lesson:** "unique visuals" means motion that tells this product's story (people doing
  what the monitor logs), not decoration; take the references' mechanics, never their pictures.
- 2026-11-14: screenshots of the tilted receipt strip and the thin room drawing with a smeared
  "P7 walking" chip: "fix this, refine this, visit reference sites how to create best visuals" →
  receipt levelled; chip text no longer inherits the person's outline; the room redrawn with
  fills, light, depth and shadows like the UKV diagram; markers moved off people; turning halo on
  the active marker. **Standing lesson:** never tilt anything that carries data; illustrations need
  fills, light and shadow, not outlines alone.
- 2026-11-14: screenshot of the receipt still tilted and the camera card with an empty band: "fix
  this" → the tilt was a stale copy in the browser (the build has no rotation; measured level), so
  serve_dashboard.py now sends `Cache-Control: no-cache` for pages and `immutable` for hashed
  /_astro/ files (test added); the camera photo now grows to the receipt's height (its box crops
  with it), so the card has no gap.
- 2026-11-14: "improve this section, refine visuals, go through the website again and rate its design
  visuals and compare it with competitors … the best UI/UX … all pages modern, polished, three rules:
  clean, minimal and attractive … visit the reference websites" → two report-only reviews (competitor
  benchmark; impeccable critique) and the changes in meta/DESIGN_REVIEW.md: the six capabilities once
  (room tour), the landing from 16,264 to 9,376 px and 4,142 to 1,168 words, plain wording, one label pill,
  two highlighted phrases, amber for moments only, one green, photo chips, a clean FAQ, Get started and
  dashboard polish. **Standing lesson:** clean and minimal is measured, not felt: one idea per section, each
  message once, one presentation per thing, ≤ 45 words per card, no text under 12 px, nothing repeated
  from the section above.

- 2026-11-15: "make my website 10/10 in terms of everything" → round 2 of independent review (design
  re-score: landing 7.5, Get started 7.9, dashboard 8.3; accessibility audit: 3 major, 13 minor) and every
  fix that holds up applied (meta/DESIGN_REVIEW.md, meta/A11Y_REPORT.md). Performance measured: landing
  591 KB, main content in 1.3 s on a slow phone network, layout shift 0.013. **Standing lesson:** "10/10"
  is measured per category; trust is capped without real proof (no invented logos or ratings) and a LICENSE,
  which only the owner can choose.

- 2026-12-02: "integrate all features which are working fully into the dashboard so it shows real
  time results; improve the design visuals of the dashboard; search how dashboards look; rich in
  design visuals but clean, minimal and attractive for clients" → the monitor now writes
  `live/<camera>.json` (office/live.py) and serve_dashboard.py serves it as /api/live, with
  checkin.py's log as /api/checkins; the dashboard gained **Right now** (stick figures from body
  points, live counts, who is in view), **Door check-in** (visits per person over the day) and
  conversations in every view; a design research pass over leading dashboards guided the visual
  changes (see meta/DESIGN_REVIEW.md). **Standing lesson:** "real time" here means the present
  tense the monitor already knows, shown as it changes, never a speed claim; and the one feature
  that names people (the door) says so wherever it appears.
- 2026-12-02: "add an option where we upload a video and, based on the video, it shows results on the
  dashboard like live activity" → Open → Process a video: the file goes to serve_dashboard.py on this
  computer, office_monitor.py processes it (at the video's own speed by default, `--pace`) into the
  same log, and the dashboard follows it as a live run, with a job bar for progress, cancel and errors;
  the copy is deleted once processed. Uploads only from the dashboard's own page, only on this
  computer unless `--allow-uploads`. The site's privacy table and FAQ now list the live file and the
  processed copy, and say the optional door check-in does recognise enrolled faces (the room monitor
  still never identifies anyone). **Standing lesson:** a feature that writes or names something
  updates the privacy table and the FAQ in the same change.

- 2026-12-02: "we are taking part in a design competition that's happening at global level, right now
  they gave the design a 2/10, we need to make it 10/10 … improve the design of landing page and
  dashboard substantially" → a full redesign of both pages to a new art direction, "Rows, not
  recordings" (meta/COMPETITION.md): an ink camera world and a paper log world, a scroll story in
  which the frame becomes a row (built from the pose model's real output for the hero photo), the live
  stage on the landing page, a detection cursor, a printed totals sheet, and a rebuilt dashboard. The
  main cause of the 2/10 was measured first: 36 blocks rested invisible until scrolled into view, so
  captures showed empty sections.
- 2026-12-02: "don't use the skills because those skills can only get us to 3/10, not 10/10" → the
  vendored design skills (`.claude/skills/*`: impeccable, ui-ux-pro-max, section-catalog,
  design-system and the rest) were not loaded for the redesign, and every agent was told the same;
  meta/COMPETITION.md replaces them for this work. §1 of web/CLAUDE.md (truth: facts.ts, nothing
  invented, generated photos labelled) still holds. **Standing lesson:** content is visible at rest;
  motion may move it or reveal it but never gates it.
- 2026-12-03: "yes run round 3" → the dashboard below Right now as a printed log (an answer sentence
  per section, secondary charts folded), the landing shortened (14,023 → 10,525 px at 1440), and
  smoother scrolling on a slow machine.
- 2026-12-03 (screenshot of the footer): "what is this, fix these; also no button to move to the
  dashboard on the landing" → the giant wordmark and "End of log" are gone (a compact footer);
  "Dashboard" is in the header and the footer; the closing band is "Three ways in" (sample data,
  your own dashboard, get started), each with a small picture from the product.
- 2026-12-03: "when choosing process video, ask to upload reference images of the person to detect,
  at least 3 or 4; also ask which to detect, like check-in, check-out and the other features; he
  can choose several; only the models he selects run" → the Process-a-video dialog: checkboxes
  for posture, sit down / stand up, coming in and leaving, computer, phone, calls, conversations
  and check-in by name; check-in asks for each person's name and at least 3 photos (4 is better).
  Only what is ticked runs (no object model without computer/phone/calls, no pose model for a
  check-in alone). The photos and the faces folder made for the video are deleted once it is
  processed. **Standing lesson:** a feature that touches faces says where they go and when they
  are deleted, on the same screen.
- 2026-12-03 (screenshot of "Two ways in"): "also fix these sections; if you want to change images
  or add images that suit the website best, write prompts; I will add the OpenAI key; tell me the
  command" → five "one office" prompts in ASSETS.md, each sent with the hero photo as a reference
  so every picture shows the same room and people; `generate_photos.py` gained reference-image
  support; the command is in ASSETS.md.
- 2026-12-03: "i am not satisfied with the animations used in the landing page and the transitions;
  come up with better ideas, what illustrations and animations can be used; write prompts, I can
  output images with my key; make the landing page production ready, 10/10" → round 6, "camera
  and paper": every page change is a camera shutter (one bright line cuts across the old page, the
  ink opens out of it while the logo draws, then folds back into the line over the new page; the
  load intro and the transition are one motion), the hero racks into focus as it arrives and pulls
  focus to the stick figures in act 2, the morning on the landing becomes a time-lapse from one
  fixed camera (seven DAY-* prompts with the desk photo as a reference, in ASSETS.md), and each
  section got an entrance built from what it shows instead of one fade. **Standing lesson:**
  anything that moves while a page starts is a transform or opacity; clip-path and SVG stroke
  animations freeze while the page's scripts run (measured, Chromium 147).
