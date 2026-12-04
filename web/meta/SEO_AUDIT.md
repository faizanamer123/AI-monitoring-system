# SEO and AI-discovery audit – 2026-12-02

Audit only (seo-auditor brief, plus the llm-seo-agent scope: `llms.txt`, `llms-full.txt`).
Skills applied: `astro-seo-patterns`, `llm-agent-seo`. This file is the only change under `web/`.

## What was checked, and on which build

| Build | How | Gate (`node scripts/gate.mjs`) |
| --- | --- | --- |
| `web/dist`, 19:04:33, no `SITE_URL` | The build `serve_dashboard.py` serves. It is newer than every source edit (the last one was 18:58:45). `/`, `/get-started/`, `/dashboard/`, `/llms.txt` and `/llms-full.txt` fetched from 127.0.0.1:8000 are byte-identical to it | `gate: 3 pages, 0 blocker(s), 0 warning(s) → PASS` |
| `SITE_URL=https://example.org` | Scratch `--outDir`, with the working directory outside `web/` | `gate: 3 pages, 0 blocker(s), 0 warning(s) → PASS` |
| `SITE_URL=https://example.github.io BASE_PATH=/AI-monitoring-system/` | Scratch build of the README's GitHub Pages example | `gate: 3 pages, 0 blocker(s), 0 warning(s) → PASS` |

- **No `npm run build`.** It would have written `web/dist`, so it was not run. The gate ran read-only, using `GATE_DIST` for the scratch builds.
- **`web/dist` untouched.** It was fingerprinted before and after the scratch builds, and nothing changed.
- **Caches refreshed.** The scratch builds rewrote Astro's gitignored caches (`web/.astro/`, `web/node_modules/.astro/`). The content store was cleared because the config differed. The next normal build re-syncs them.
- **Read-only server use.** The server on port 8000 only received GET requests.

## Score: 7.0 / 10

The technical plumbing is close to 9. Most of the lost points come from content that no longer matches the code, and the AI files repeat that content.

| Area | Score | In one line |
| --- | --- | --- |
| Meta tags | 8.5 | Lengths, uniqueness, canonical, OG and Twitter all correct. The dashboard's title and description predate today's features. |
| Structured data | 8 | Valid connected graph. FAQPage matches the visible FAQ word for word. Some answers carry superseded or incomplete facts. |
| Crawlability | 8.5 | `SITE_URL` gating, sitemap, robots, trailing slashes and `BASE_PATH` are right. On GitHub Pages, robots and the sitemap are not discoverable. No 404 page. |
| Content and headings | 5.5 | One h1 per page and a clean outline. Four claims are contradicted, or left incomplete, by the code. |
| llms.txt / llms-full.txt | 6 | Generated, linked and sourced, and covers Right now, the door and processing a video. No conversations. Stale scores. llms-full.txt is not all the page copy. |

## Per page

| Page | Title (chars) | Description (chars) | h1 | JSON-LD (no `SITE_URL`) |
| --- | --- | --- | --- | --- |
| `/` | Office activity as an event log · Roomlog (41) | 155 | See how a room is used without keeping a single frame | WebSite, WebPage, SoftwareSourceCode, FAQPage (7) |
| `/get-started/` | Install and run the office monitor · Roomlog (44) | 154 | From clone to dashboard | the same three, plus BreadcrumbList and FAQPage (7) |
| `/dashboard/` | Event dashboard · Roomlog (25) | 158 | Event dashboard | the same three, plus BreadcrumbList |

**What the `SITE_URL` build adds:**
- `<link rel="canonical">`, `og:url`, and an absolute `og:image` (1200×630 JPEG, with `og:image:alt`).
- `twitter:card summary_large_image` and `twitter:image`.
- Absolute JSON-LD `@id`s, plus `url` and `primaryImageOfPage` on WebPage.
- Breadcrumb `item` URLs.
- `sitemap.xml` (3 URLs) and a `Sitemap:` line in robots.txt.
- Absolute links in llms.txt.

**Without `SITE_URL`:**
- All of the above is left out, as `web/README.md` ("Deploying the static site") says.
- The BreadcrumbList has no `item`s, and the `@id`s are bare fragments.
- This is by design and does no harm, because that build is only served on 127.0.0.1.

**Today's dashboard features, by surface:**

| Feature | `/dashboard/` HTML | Home page | llms.txt | llms-full.txt | Dashboard meta description |
| --- | --- | --- | --- | --- | --- |
| Right now (live view) | yes | yes (dashboard teaser) | yes | yes (inherited) | no |
| Door check-in | yes | FAQ answer only | yes | yes (inherited) | no |
| Conversations | yes | no | no | no | no |
| Processing a video | yes | privacy-table row only | yes | yes (inherited) | no |

## What is strong

- **Head tags.**
  - Titles and descriptions are unique and within limits, with the brand last.
  - `lang="en"` on every page.
  - Canonical, `og:url` and `og:image` appear only with `SITE_URL`, so nothing points at a guessed domain.
  - The OG image is honest: it is labelled "Generated illustration", and its alt text matches the picture.
- **`BASE_PATH` is honoured everywhere.**
  - The GitHub Pages build has 0 root-relative references outside the base.
  - Canonical, breadcrumbs, the sitemap, robots and llms.txt all follow it.
  - `trailingSlash: 'always'` holds: `/get-started` returns 301 to `/get-started/`.
  - `/dashboard/?sample` canonicalises to `/dashboard/`.
- **JSON-LD.**
  - One connected `@graph` (WebSite → WebPage → SoftwareSourceCode by `@id`) that parses on every page.
  - BreadcrumbList on both subpages.
  - FAQPage on `/` and `/get-started/` equals the visible FAQ, questions and answers, 7 of 7 each. That includes today's rewritten "Does it recognise who someone is?". Both are rendered from `src/data/faqs.ts`.
- **Headings, links and images.**
  - Exactly one h1 per page.
  - Internal anchor text describes its target.
  - Every `<img>` has alt text and width/height.
  - Every internal link and anchor resolves (gate).
- **llms.txt.**
  - Built from the same data as the pages.
  - Linked from every page (`rel="alternate"` and the footer) and served as `text/plain; charset=utf-8`.
  - Every number carries its commit.
  - It now describes Right now, the door's `checkins.csv` and processing a video.

## Findings

### Blockers

None, by the house definition: `web/CLAUDE.md` §1 counts as BLOCKER only what the gate checks, and the gate passes on all three builds. Majors 1 and 2 are still truth problems to fix before any public deploy.

### Major

1. **The published scores describe settings the monitor no longer runs with by default.**
   - **Where they appear:** the home Results section and capability cards, the FAQ "How accurate is it?" (and so FAQPage), llms.txt "Measured results" and llms-full.txt "Scored runs".
   - **Where they come from:** `src/data/facts.ts` holds the numbers from commits 603d175, cb8f991, 0e49942 and fc3359d.
   - **What changed since:**
     - `8ca3846`: a 2 s activity minimum. Phone use with hands went from F1 0.524 to 0.488.
     - `ee56a40`: `--imgsz 960` became the default. Sit/stand rose from 0.29 to 0.36 and enter/exit from 0.39 to 0.50, at 191 ms instead of 109 ms per 1080p frame on a laptop CPU.
     - `1b3f2ab`: the call rule was re-tuned.
     - `d86f4b5` (today): sit/stand 0.356, enter/exit 0.490, phone 0.511, calls 5 found / 19 false.
   - **What the site says instead:** calls "7 of 40 … 10 false alarms". The FAQ calls 0.269 "the default rules".
   - **Why it matters:** answer engines quoting llms.txt will repeat numbers the current code does not produce, in both directions (some too low, the call figures too high). The speed figures, such as "about 85 s per clip", are likely affected too.
   - **To do:** a fact-verifier pass, and `facts.ts` should state the setting each score was measured at.
2. **Get started says "Node.js 18 or newer"** (`src/pages/get-started/index.astro:50`, stage 4).
   - The pinned Astro 7.4.4 declares `engines.node >=22.23.4`, and Vite 8.3.8 declares `^20.19.0 || >=22.12.0`.
   - Following the page on Node 18 or 20 fails at `npm run build`.
3. **Conversation logging is invisible to search and AI.**
   - **The feature:** on by default since b7640e8 (no flag turns it off), and scored (`TALKING` in `facts.ts`: precision 0.62, recall 0.32). The dashboard shows it throughout.
   - **But the site says six things everywhere:**
     - Hero stat "6 things it tells apart" (`src/components/Hero.astro:66`).
     - h2 "Six things it tells apart" and "4 of the 6 have been tested" (`src/components/CapabilitySelector.astro:30-32`).
     - llms.txt "the six capabilities" (`src/pages/llms.txt.ts:26`), with no Measured results line for conversations.
     - llms-full.txt lists six capabilities.
   - **Also missing from:** the SoftwareSourceCode description (`src/layouts/Layout.astro:58`) and the dashboard's meta description.
   - **Where the score lives:** only in dashboard JS (`src/scripts/dashboard.ts:854`), which crawlers and llms.txt never see.
   - **Count:** "conversation" appears 0 times in llms.txt, llms-full.txt, `/` and `/get-started/`.
4. **"What it stores" is incomplete everywhere it is stated, since today's features.**
   - **The statements:**
     - llms.txt summary: "It stores a table of events (SQLite + CSV), not video".
     - Home FAQ "Where does the data go?" (`src/data/faqs.ts:40`, also in FAQPage and llms.txt): "a database and two spreadsheet files … No video is kept unless you ask".
     - The privacy table "Every file it writes, and when" (`src/components/Privacy.astro:24-32`).
   - **What none of them lists:** the door check-in's files, although the site now features the door (home FAQ, dashboard panel, llms.txt):
     - `checkins.csv`, which holds names.
     - A full-frame JPEG of every unknown visitor, written by default (`checkin.py:248`, `cv2.imwrite(..., frame)`).
     - Enrolled people's photos and face fingerprints under `../faces/`.
   - **What the FAQ also leaves out:** the default-on `live/<name>.json` and the processed upload copy.
   - **Where today's FAQ edit went:** the processed-copy text landed in `FAQS.privacy` (`src/data/faqs.ts:167`), which no page renders. Only `FAQS.home` and `GET_STARTED_FAQ` are used.
   - **The hero stat:** "0 frames kept, unless you ask" holds for the room monitor only.
   - This breaks the 2026-12-02 standing lesson in FEEDBACK.md.
5. **llms-full.txt is not "all page copy".**
   - **What it is:** llms.txt, plus the six capabilities, the scored runs and the Get started FAQ (3,545 words).
   - **What it lacks:**
     - The privacy cards and the file table, and the note "It still watches people".
     - How it works and the dashboard teaser.
     - The Get started stages and commands (no `pip install`), troubleshooting, and the setup check's questions.
     - Any description of the dashboard's panels.
   - **Door check-in:** nothing tells an agent how to run it (`checkin.py` enroll/run), although the root README documents it.

### Minor

6. `/dashboard/`: the title "Event dashboard · Roomlog" (25 chars) is generic. The description (158 chars) lists the November panels and none of today's.
7. The home title and description use words the home page avoids ("event log", "scored on MM-Office and MEVA"), against the plain-language rule. The Get started h1 "From clone to dashboard" shares no term with its title.
8. On `/get-started/`, the visible outline skips a level: h2 "Build your command" is followed by h4 "The source first", "Then what you need" and "Then your trade-off" (`SetupCheck.astro:93`). The h3 between them (`:67`) is `hidden` until the check is done. The gate counts hidden headings, so it passes.
9. Home FAQ answers run 77, 81, 72, 53, 60, 75 and 74 words, against `faqs.ts`'s own "under 70 words" rule. The first one grew today.
10. `/dashboard/` emits a BreadcrumbList but shows no breadcrumb on the page.
11. On the GitHub Pages project path, `robots.txt` lands under `/AI-monitoring-system/`. Crawlers read it only at the host root, so its `Sitemap:` line is never found.
12. In llms.txt, "## Measured results" and "## Questions" (which uses H3s) are not link lists, so llmstxt.org parsers skip them.
13. There is no `src/pages/404.astro`.
14. The privacy card "only reads the list" (`Privacy.astro:20`) is no longer true: the dashboard can now send a video to the local server.
15. The walking copy names hip movement only. `d86f4b5` added a size-change rule for people walking towards the camera.
16. The `/get-started/` hero image is eager-loaded but has no `fetchpriority="high"` (`PageHero.astro:39`).

## Not checked

- Google Rich Results Test or the schema.org validator. The JSON-LD was checked offline only: it parses, and the types and fields were reviewed. Note that Google shows FAQ rich results only for government and health sites, so FAQPage helps answer engines here, not search results.
- Indexing and Search Console: there is no public deployment.
- Core Web Vitals and Lighthouse.
- Social card previews on real platforms.
- The dashboard's DOM after JavaScript renders data. Only the static HTML was audited.
- A full re-verification of every number. Only the commit messages since 2026-11-15 were read; the rest is the fact-verifier's job.
