# Legal – web/ and the repository (legal-compliance-agent, 2026-12-02)

Checklist: .claude/skills/legal-compliance/SKILL.md. Best-effort review, not legal advice.

No earlier `LEGAL.md` existed (`git log --all -- web/meta/LEGAL.md` → no history), so this
round starts the file. There are no earlier user decisions to carry over.

## Round (2026-12-02)

- **Mode:** review only, on the caller's instruction. Nothing in `web/src`, `web/dist`,
  `.claude/`, the Python code or the configuration was edited, nothing was built, and nothing
  was POSTed. Every status below is `open` unless evidence says otherwise.
- **Build measured:** `web/dist`, built 2026-12-02 19:04:33. The newest file in `web/src` is
  18:58:45 (`src/pages/dashboard/index.astro`), so the build is current.
- **New since the skill was written:** face check-in (`checkin.py`, `office/faces.py`,
  InsightFace models via onnxruntime), video upload in `serve_dashboard.py`
  (`POST /api/videos`), the default live file (`office/live.py`), the Fraunces font, and nine
  generated photos in `web/src/assets/photos/`.
- **compliance-agent ran a round on the same day** (`COMPLIANCE.md`, "Round (2026-12-02)",
  R2-1 to R2-11). Every finding about words on a page points there (L-18); this file writes
  no second rule for those sentences.

### 0. Publication context
- Where: not given
- Who publishes: not given
- Operator's country: not given
- Commercial: not given

context: not given. Every context is filled in below. Pointers, not a decision:
`FEEDBACK.md` (2026-11-13) records the aims to "impress clients" and to research what to
"sell to clients"; no host is configured (`web/astro.config.mjs:10-11` take `site` and `base`
from environment variables; no `CNAME`, no `.github/workflows`).

### Decisions for the user
Before publishing (any public context):
1. Where will the site be published (GitHub Pages, an own domain, or local use only), who
   publishes it (individual, research group or company: category only), from which country,
   and is the site or the monitor offered to clients? (L-1)
2. Once (1) is answered: will the site carry an imprint whose details you supply, or will you
   get a lawyer's view that this site needs none? (L-2)
3. Will the site carry a short privacy notice for the website itself (the host and its IP
   logging, plus contact details you supply)? (L-3)
4. On which basis does the public repository keep `yolo11n.pt` and the three YOLO-trained
   checkpoints: AGPL-3.0 for the project, an Ultralytics Enterprise licence, or removing them?
   (L-5)
5. Do `metadata.mat`, `pipeline_demo.jpg`, `checkpoints/hand_detector.pth` and
   `checkpoints/hand_yolo.pt` stay in the public repository after you check the terms of
   EgoHands and COCO-Hand, or do you remove them? (L-6)
6. Will the HaGRID-trained weights carry HaGRID's attribution and licence notice (after a
   lawyer's view on share-alike), or will you remove them? (L-7)
7. Will the README credit MEVA and its CC BY-4.0 licence where the committed skeleton model is
   described? (L-8)

Only if the context is commercial (before offering the site or the monitor to clients):
8. Which licence, if any, will the project carry (L-9)?
9. Will you obtain InsightFace's licence for its face models, or replace them (L-10)?
10. Will a lawyer review the commercial use of the MM-Office-tuned rules (L-11), the hosting
    and contract terms (L-12), and the AI Act provider role (L-13)?
11. Will you run a trademark search for "Roomlog" (L-14)?

### Summary
before-publish: 7 open, 0 decided · before-commercial-use: 6 open · notes: 8

Readiness score requested by the caller (best-effort, not a legal opinion):
**6/10 for a public project site, 3/10 for a commercial offer.**

| Area | Score | Why |
|---|---|---|
| L1 Measured site | 10/10 | 0 third-party requests, 0 cookies, 0 storage use, fonts self-hosted, both forms send nothing |
| L2 Notices | 4/10 | No imprint, no privacy notice for the website, context not recorded; cookie consent correctly not needed |
| L3 Licence | 4/10 | No LICENSE; the site says so plainly; strong constraints (AGPL, non-commercial models and data) |
| L4 Inventory | 6/10 | 14 of 17 components verified this round; EgoHands, COCO-Hand and the vendored skills' upstreams UNVERIFIED; README credits name no MEVA, MM-Office, Ultralytics or InsightFace |
| L5 Committed files | 4/10 | Eight third-party-derived binaries without a settled basis; face models and face data correctly kept out of git |
| L6 Deployer signposts | 5/10 | No compliance promise anywhere; transparency note present; nothing signposts the biometric check-in |
| L7 Generated images | 9/10 | Every rendered photo labelled, OG crop labelled, footer note on every page |
| L8 Third-party names | 8/10 | Nominative use only; one third-party mark (GitHub icon) |

### Findings
| # | Area | Finding | Evidence | Applies when | Recommendation | Severity | Status |
|---|---|---|---|---|---|---|---|
| L-1 | Publication context | Nobody has recorded where, by whom, from which country and whether the site is commercial, so the notice matrix (L-2, L-3, L-12) cannot be narrowed | No earlier `LEGAL.md`; `web/astro.config.mjs:10-11`; `ls CNAME .github/workflows` → none | any public context | Answer question 1 (categories and country only) | before-publish | open |
| L-2 | Site notices | No imprint and no legal page | `grep -c -i -E 'imprint\|impressum'` on the 3 pages → 0, 0, 0 | Germany-based operator: §5 DDG (business-like services, usually for payment) and §18(1) MStV (sites that are not purely personal or family). Whether a non-commercial project site counts is a question for a lawyer. Commercial offer: an imprint is expected (elsewhere in the EU, e-Commerce Directive Art. 5; outside the EU, local law) | The user decides once L-1 is answered. If one is added: a footer-linked page whose content the user supplies, built by website-builder | before-publish | open |
| L-3 | Site notices | No privacy notice for the website itself. The landing page's `#privacy` section describes what the monitor keeps, not what the website does with visitor data. The host processes visitor IP addresses | `grep -c -i -E 'privacy (notice\|policy)'` → 0 on all pages. GitHub Pages docs (docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages, fetched 2026-12-02): "When a GitHub Pages site is visited, the visitor's IP address is logged and stored for security purposes, regardless of whether the visitor has signed into GitHub or not." | Public on any host (GDPR Art. 13). Own domain or VPS: the operator's server logs IPs, so the notice also needs the retention period and an Art. 28 agreement with the host | The user decides; the content comes from the user. A short notice naming the host is common practice | before-publish | open |
| L-4 | Cookies | Nothing to consent to: no cookies, no web storage, no third-party requests | Playwright, 2026-12-02, both scenarios (see Measured): 0 cookies, 0 storage calls, 0 third-party requests | any | No consent banner. Re-measure whenever analytics, embeds or forms are added | note | n/a (any context while L1 stays at zero) |
| L-5 | Committed weights: Ultralytics | `yolo11n.pt` (Ultralytics' stock weights, commit debf238) and three checkpoints trained with Ultralytics YOLO are in the public repository: `checkpoints/hand_yolo.pt` (README:72), and `checkpoints/hand_gestures.pt` and `hand_gestures_unfinished.pt` (commits 9e7173a, 3f0fded). The repository states no licence and carries no AGPL text | `.venv` METADATA: ultralytics 8.4.212 `License: AGPL-3.0`. ultralytics.com/license (fetched 2026-12-02): "All Ultralytics YOLO trained models fall under the AGPL-3.0 License by default"; "The AGPL-3.0 License covers the training code and the models produced by that training code"; users must either "Open-source your entire project under AGPL-3.0" or obtain an Enterprise License | public repository (now); any client offer | The user decides the basis with a lawyer: AGPL-3.0 for the project, an Enterprise licence, or removal. This agent does not choose. Linked to L-9 | before-publish | open |
| L-6 | Committed data and weights: EgoHands, COCO-Hand | `metadata.mat` (EgoHands annotations, commit ee4580d, README:531), `pipeline_demo.jpg` (EgoHands frames, README:17-19), `checkpoints/hand_detector.pth` (SSDlite trained on EgoHands, README:74) and `checkpoints/hand_yolo.pt` (EgoHands + COCO-Hand + HaGRID, README:72). Licence: **UNVERIFIED (repository states none)** for EgoHands and COCO-Hand | README Credits (README:593-605) give a citation and no licence; README:613-615 say "under their own respective licences"; `.gitignore:5-6`: the original download was removed. The Internet Archive copy of the project page could not be fetched; COCO-Hand's official page failed its TLS check | public repository (now) | The user checks both datasets' terms (the archived EgoHands project page; the COCO-Hand authors) or removes the files. "Unknown" stays unknown until then | before-publish | open |
| L-7 | Committed weights: HaGRID | `checkpoints/hand_gestures.pt` and `hand_gestures_unfinished.pt` (HaGRID gestures, commit 9e7173a) and `hand_yolo.pt` (partly HaGRID) | HaGRID's official GitHub README (fetched 2026-12-02): "This work is licensed under a variant of Creative Commons Attribution-ShareAlike 4.0 International License" ("Please see the specific license", not fetched). The 30k mirror used (URL at README:367-368) declares `cc-by-sa-4.0` (dataset card, fetched 2026-12-02). README:613-615 give no attribution beyond "their own respective licences" | public repository (now); any client offer | The user decides on attribution and a licence notice for these weights, or removal. Whether share-alike reaches trained weights is a question for a lawyer | before-publish | open |
| L-8 | Committed weights: MEVA | `models/skeleton_tcn.pt` was trained on MEVA (commit 1dda21d). README Credits do not mention MEVA; the site names MEVA as the training source but not its licence | mevadata.org (fetched 2026-12-02): "All MEVA data is available for use under a CC BY-4.0 license" (its linked licence file not fetched). `grep -n -i meva README.md` → 0 lines | public repository (now) | The user decides whether to add a MEVA credit with its licence where the model is described | before-publish | open |
| L-9 | Repository licence | No LICENSE, so no licence is granted: others may read the code, and GitHub's terms let other GitHub users view and fork it there. The site says this plainly ("The project itself states no licence yet, so ask its author before using it commercially") and never says "open source". Facts that constrain the choice: Ultralytics AGPL-3.0 (L-5); InsightFace models non-commercial (L-10); MM-Office non-commercial (L-11); HaGRID share-alike variant (L-7); the EgoHands accessors are a port from an upstream repository that shows no licence (README:608-611; upstream fetched 2026-12-02: no LICENSE file, no licence entry); 5 author identities in the history (one person may use several); EU AI Act Art. 2(12) and the research exclusions in Art. 2(6) and 2(8) depend on how the system is released and used | `git ls-files \| grep -i -E '(^\|/)(licen[cs]e\|copying\|notice)[^/]*$'` → only `.claude/skills/ui-styling/LICENSE.txt` (a vendored skill's); `git ls-tree -r main` → none; `git shortlog -sn HEAD \| wc -l` → 5; dist: "open source" 0×, "non-commercial" 3× on `/` | commercial offer; also any reuse by others | The user chooses, with a lawyer for the AGPL question. This agent never chooses a licence or adds the file | before-commercial-use | open |
| L-10 | Face models: InsightFace | `checkin.py` downloads InsightFace `buffalo_l` (default) or `buffalo_s` from InsightFace's GitHub releases on first use (`office/faces.py:28-34`, `:47-61`) into `models/face/`, which git ignores. They are not redistributed. The terms are stated here and not resolved | InsightFace README (github.com/deepinsight/insightface, fetched 2026-12-02): code "released under the MIT License"; pretrained models "are available for non-commercial research purposes only"; "Both manual-downloading models from our github repo and auto-downloading models with our python-library follow the above license policy"; a licensing contact is named for "open-sourced face recognition models (e.g., buffalo_l)". buffalo_s is not named. `git check-ignore -v models/face/buffalo_l/det_10g.onnx` → `.gitignore:49 models/*`. README and `checkin.py` name no terms. The site names them only in the dashboard's door note (`dashboard.ts:1880`), and the landing FAQ leaves them out (COMPLIANCE R2-4) | every deployer is bound by the stated terms; commercial offer or client deployment | The user decides how deployers learn the terms (README or `checkin.py`; site wording belongs to compliance-agent, R2-4). Commercial use needs InsightFace's licence, a question for a lawyer | before-commercial-use | open |
| L-11 | Rules tuned on MM-Office | The activity rules were tuned and scored on MM-Office. No MM-Office file is tracked | Zenodo record 6088572 (fetched 2026-12-02): License "Other (Non-Commercial)", "see the file named LICENSE.pdf" (not fetched); `fetch_mm_office.py:17` | commercial offer | Whether the non-commercial terms reach the tuned thresholds in a client offer is a question for a lawyer | before-commercial-use | open |
| L-12 | Commercial offer: hosting and terms | GitHub Pages docs (docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits, fetched 2026-12-02): GitHub Pages "is not intended for or allowed to be used as a free web-hosting service to run your online business". Terms, warranty and liability are a contract matter. A hosted demo of `serve_dashboard.py` with uploads (`--host` with `--allow-uploads`, `serve_dashboard.py:485-492`) would make the operator process clients' videos | quoted page; `serve_dashboard.py:87-92`, `:485-492` | commercial offer | Choose the host for a commercial offer with that page in mind; contract terms and any hosted processing (GDPR Art. 28) need a lawyer | before-commercial-use | open |
| L-13 | AI Act: provider role | Offering the monitor or the check-in to clients raises provider questions: Annex III point 1(a) (remote biometric identification systems; biometric verification is excluded) for the door check-in, which matches one face against a gallery of many; Annex III point 4(b) (monitoring and evaluating workers) for both tools; and provider duties for high-risk systems | `office/faces.py:180-187` (one-to-many match); README:22-34 | commercial offer | A lawyer classifies before any offer. Check the current application dates: `research_notes/AI office monitoring feature roadmap/legal_limits.md:70` records an amendment, which this review did not verify | before-commercial-use | open |
| L-14 | Name | The site is named "Roomlog" (FEEDBACK 2026-11-14). No trademark search is recorded | `FEEDBACK.md` 2026-11-14 entry | commercial offer | A trademark search before a commercial launch is the user's decision | before-commercial-use | open |
| L-15 | Deployers: face check-in | `checkin.py` makes a face fingerprint of every face at least 24 px wide at the door and compares it with the gallery, enrolled or not. It names enrolled people in `checkins.csv`, keeps a full camera frame of each unknown visitor, and keeps enrolment photos and fingerprints in `../faces/` (outside the repository). Nothing in the README, in `checkin.py` or on the site points deployers to the rules for biometric data. The site promises no compliance | `checkin.py:236-242`, `:246-248`, `:191-196`, `:13-19`; `office/faces.py:44`, `:146`; dist: "biometric" 0×, "compliant", "GDPR", "lawful", "approved", "certified" 0×; generic transparency note `Privacy.astro:68` | anyone who runs the check-in | Signposts only: GDPR Art. 9(1) (biometric data used to identify someone needs an Art. 9(2) condition; consent is rarely freely given at work, Art. 88 and national employee-data law); Art. 35 (impact assessment); Art. 13 (information at the door); Germany §87(1) no. 6 BetrVG (works council); EU AI Act Annex III 1(a) and 4(b), Art. 26(7) (inform workers' representatives), Art. 5(1)(e) (no untargeted scraping of CCTV footage into face databases; today enrolment is on purpose only, `checkin.py:149-170`). The user decides whether the README and `checkin.py` carry such a signpost. Any workplace deployment: lawyer and data protection officer | note | open |
| L-16 | Deployers: retention and erasure | The code sets no retention limit: `checkins.csv` is appended to and unknown-visitor snapshots accumulate. `checkin.py remove` deletes photos and fingerprints but not that person's rows in `checkins.csv`. An uploaded copy is deleted when processing ends unless `--keep-uploads`; there is no start-up clean-up | `checkin.py:217-228`, `:246-248`, `:301-313`; `serve_dashboard.py:91-92`, `:346-349`; the page wording is COMPLIANCE R2-6 and R2-11 | anyone who runs the check-in or the upload | Signposts: GDPR Art. 5(1)(c) and (e) (minimisation, storage limitation), Art. 17 (erasure). Any code change is the user's decision | note | open |
| L-17 | Deployers: who can read the data | `serve_dashboard.py` has no login. It binds 127.0.0.1 by default. Its read endpoints neither authenticate nor check the Host header; `/api/checkins` serves enrolled names and `/api/live` serves current body positions. With `--host` they reach the network, while uploads stay off unless `--allow-uploads`. The default live file holds body points, boxes and labels, overwritten up to four times a second, with no frames | `serve_dashboard.py:39-40`, `:99`, `:176-204`, `:373-397`, `:485-492`; `office/live.py:12-15`, `:76-90`; `office_monitor.py:98-99` (`--no-live`); the page wording is COMPLIANCE R2-7 | anyone who runs the server, above all with `--host` | Signpost: GDPR Art. 32 (security of processing). A security review is outside this checklist (see NOT CHECKED) | note | open |
| L-18 | Words on pages (routed) | The page sentences about check-in data, uploads and licences lag behind the code. compliance-agent owns them: R2-1 (check-in data missing from the privacy promises), R2-2 ("nothing uploaded" against Process a video), R2-4 and R2-8 (licence answer), R2-5, R2-6, R2-7, R2-9 and R2-11 | `COMPLIANCE.md`, Round (2026-12-02) | public site | No second rule here. This file supplies the licence facts for R2-4 and R2-8 (rows L-5 to L-11 and the licence table) | note | open |
| L-19 | Generated photos (AI Act Art. 50) | All 9 photos in `web/src/assets/photos/` are generated. All 8 rendered instances (7 on `/`, 1 on `/get-started/`) have an alt starting "Generated illustration" and a "Generated illustration" label in their container. A footer note is on all 3 pages, and `og.jpg` shows the label. No C2PA, JUMBF or XMP marker is in the source or served WebPs, so the visible label is the only disclosure. Two photos (`cap-enter-exit`, `cap-on-call`) are emitted to `dist/_astro/` but referenced by no page | Playwright 2026-12-02 (see Measured); `Layout.astro:185`; `og.jpg` viewed; `grep -c -a -i c2pa` → 0 for all 9 source and all served photo files; generator terms per COMPLIANCE 16 | public site (Art. 50(4) applies from 2 Aug 2026; check for amendments) | Keep the labels. Their wording and placement belong to compliance-agent. The generator's terms on the user's account are the user's responsibility | note | resolved (Playwright 2026-12-02: 8/8 rendered photos labelled; og.jpg label visible) |
| L-20 | Third-party marks | No endorsement wording. Third-party names are used to say what the code uses or was scored on (Ultralytics and MediaPipe in install steps; MEVA and MM-Office as test sets; Apple Silicon). One third-party brand mark is used: the `github` icon, an outline of GitHub's mark, on 3 repository links | L8 grep `(official\|partner\|certified\|endorsed\|approved by\|powered by)` → 0; `Icon.astro:7`; `Hero.astro:61`; `get-started/index.astro:163`, `:177`; dist: `/` 1, `/get-started/` 2, `/dashboard/` 0 | public site; commercial offer | The user decides whether to keep the mark under GitHub's own logo guidelines (not fetched) or use a neutral icon | note | open |
| L-21 | Vendored skills | The public repository carries vendored skills under `.claude/skills/`. Their frontmatter says MIT (banner-design, design, design-system, ui-styling) or Apache 2.0 (impeccable). Only ui-styling ships a licence file, and that file is Apache-2.0 while its frontmatter says MIT. ui-ux-pro-max states none. No upstream source is recorded: **UNVERIFIED** | `git ls-files .claude/skills \| grep -i licen` → 1 file; frontmatter `license:` lines; `web/CLAUDE.md` §2 ("copied from alpha.web unchanged") | public repository | The user records each skill's upstream and keeps its licence text, or removes the skill from the public repository | note | open |

### Third-party licences
| Component | Used for / shipped as | Licence | Evidence | Public project site | Commercial offer |
|---|---|---|---|---|---|
| Quaternius low-poly people (5 models) | the simulated live view in 3D; shipped in `public/models/people/` | CC0 1.0 | quaternius.com pack pages and Poly Pizza pages, read 2026-12-05, copies in `demo/licences/quaternius/`; `public/models/people/LICENSE.txt` | fine (credit given as a courtesy) | fine |
| three.js 0.180.0 | the 3D view (`src/scripts/stage3d.ts`), bundled into the site | MIT | `node_modules/three/LICENSE`, shipped as `public/licenses/three.js-LICENSE.txt` (the minified bundle drops comments) | fine with the notice shipped | fine with the notice shipped |
| MM-Office | tuning and scoring the rules (`evaluate_office.py`, `tune_office.py`); not redistributed | Other (Non-Commercial); full terms in LICENSE.pdf | zenodo.org/records/6088572, fetched 2026-12-02; `fetch_mm_office.py:17`, `:28` | not shipped; the site states non-commercial (3× on `/`) | lawyer (L-11) |
| MEVA | trained `models/skeleton_tcn.pt` (committed); scoring (`evaluate_meva.py`) | CC BY-4.0 | mevadata.org, fetched 2026-12-02 (licence file not fetched); commit 1dda21d | credit missing in README (L-8) | credit; terms via lawyer |
| EgoHands | hand detectors; `metadata.mat` and `pipeline_demo.jpg` committed | UNVERIFIED (repository states none) | README:593-605 (citation only); `.gitignore:5-6`; archived page not fetchable | L-6 | L-6 and lawyer |
| COCO-Hand(-S) | `hand_yolo.pt` training mix | UNVERIFIED (repository states none) | README:366, README:613-615 ("their own respective licences"); official page: TLS failure | L-6 | L-6 and lawyer |
| HaGRID (30k mirror) | `hand_yolo.pt`, `hand_gestures*.pt` training | variant of CC BY-SA 4.0 (official); mirror tag `cc-by-sa-4.0` | HaGRID's official GitHub README and the mirror card (README:367-368), both fetched 2026-12-02 | attribution and share-alike question (L-7) | lawyer |
| Ultralytics library, YOLO11 weights | `office/perception.py`, `office/objects.py`, `office/hands.py`; `yolo11n.pt` committed; pose weights fetched by name | AGPL-3.0 (library); models AGPL-3.0 by default per Ultralytics; Enterprise licence offered | `.venv` METADATA (8.4.212); ultralytics.com/license, fetched 2026-12-02 | basis for the committed weights (L-5) | AGPL-3.0 for the project or an Enterprise licence (lawyer) |
| InsightFace buffalo_l / buffalo_s (SCRFD + ArcFace ONNX) | `checkin.py`; downloaded on first use into `models/face/` (git-ignored); not shipped | code MIT; pretrained models "non-commercial research purposes only" | github.com/deepinsight/insightface README, fetched 2026-12-02; `office/faces.py:28-34`; `.gitignore:49` | not redistributed; deployers bound by the stated terms (L-10) | InsightFace's licence needed (L-10) |
| onnxruntime 1.32.0 | runs the face models | MIT | pypi.org/project/onnxruntime, fetched 2026-12-02 (latest release metadata); `requirements.txt:56`; not installed in this `.venv`, so the pinned version's METADATA was not read | permissive, notice travels with the package | same |
| MediaPipe 0.10.21 | the hand pipeline | Apache 2.0 | `.venv` METADATA; README:614 | permissive | same |
| torchvision 0.28.0 (SSDlite) | `checkpoints/hand_detector.pth` architecture | BSD (METADATA); README:613 says BSD-3-Clause | `.venv` METADATA; README:613 | permissive (training data: L-6) | same |
| PyTorch 2.13.0 | runtime | Apache-2.0 AND Apache-2.0 WITH LLVM-exception AND BSD-2-Clause AND BSD-3-Clause AND BSL-1.0 AND MIT | `.venv` METADATA `License-Expression` | permissive | same |
| OpenCV contrib 4.11.0.86 | runtime | Apache 2.0 | `.venv` METADATA | permissive | same |
| numpy 1.26.4 | runtime | BSD License (classifier) | `.venv` METADATA | permissive | same |
| Astro 7.4.4 | site build | MIT | `web/node_modules/astro/package.json` | permissive | same |
| Manrope, Fira Code, Fraunces (Fontsource variable 5.3.0) | self-hosted fonts: 18 woff2 files in `dist/_astro/` (Fraunces is new since the skill's inventory) | OFL-1.1 | each `package.json` under `web/node_modules/@fontsource-variable/` | web embedding as shipped; the licence travels in the package | same |
| EgoHands toolkit port | dataset accessors, the project's own Python port (README:608-611) | upstream shows no licence | upstream repository named at README:610, fetched 2026-12-02: no LICENSE file, no licence entry | constraint on L-9 | lawyer |
| Generated photos (9) | `web/src/assets/photos/` | the generator's terms on the user's account | COMPLIANCE 16; `meta/ASSETS.md` | labelled (L-19) | the user's responsibility |
| Vendored skills | `.claude/skills/` | MIT or Apache 2.0 per frontmatter; one none | L-21 | L-21 | L-21 |

### Measured (web/dist, built 2026-12-02 19:04:33)
The skill's L1 commands, run this round from `web/dist`:
1. `grep -r -o -h -E '(src|srcset|action|poster|data)="https?://[^"]+"' --include='*.html' .` → **0** resources loaded from other hosts.
2. `grep -r -o -h -E '<link[^>]+href="https?://[^"]+"' --include='*.html' .` → **0** (no external stylesheets, preconnects or prefetches).
3. `grep -o -h -E 'url\(.?https?://[^)]+\)' _astro/*.css` → **0** (fonts and images in CSS are same-origin).
4. `grep -o -h -E 'https?://[A-Za-z0-9._/-]+' _astro/*.js | grep -v 'www.w3.org'` → **0**.
5. `grep -l -r -E 'document\.cookie|localStorage|sessionStorage|indexedDB' .` → **0** files.
6. `grep -l -r -i -E 'googletagmanager|google-analytics|gtag\(|plausible|umami|matomo|hotjar|fonts\.googleapis|fonts\.gstatic|unpkg|jsdelivr|cdnjs' .` → **0** files.
7. `grep -r -o -h -E '<form[^>]*>|<iframe[^>]*>' --include='*.html' .` → **2 forms, 0 iframes**:
   - `#check-form` on `/get-started/`: no `action`; `SetupCheck.astro:261` cancels submit; its bundle contains 0 `fetch(` and 0 `XMLHttpRequest`. It sends nothing.
   - `<form method="dialog">` in the dashboard's upload dialog: it closes the dialog. The upload itself is an XHR POST to same-origin `/api/videos` (`dashboard.ts:1614-1616`). The option is shown only when `serve_dashboard.py` answers `/api/status` (`dashboard.ts:1567`); on a static host `/api/status` returns 404 and the option stays hidden, so the published site cannot receive files.
8. `grep -r -o -h -E 'href="https?://[^"]+"' --include='*.html' .` → **12** outbound links, all to the public repository (4 to its issues, 8 to the office-monitor branch).

Network code in the bundles: `fetch(` 2× and `XMLHttpRequest` 1×, all in the dashboard bundle, all to same-origin `/api/...` paths (`/api/status`, `/api/events`, `/api/live`, `/api/checkins`, `/api/jobs`, `/api/videos`, `/api/jobs/<id>/cancel`).

Playwright 1.59.1 (Chromium, 1280×900). Each page was loaded, scrolled to the bottom and watched for about 5 s. Calls to `localStorage`, `sessionStorage`, `indexedDB`, `caches`, `document.cookie`, `cookieStore`, `sendBeacon`, `serviceWorker.register`, `WebSocket` and `EventSource` were counted, reads included:
- **Static host** (`web/dist` served through route interception with no server started; missing files and `/api/*` return 404): `/` 16 requests, `/get-started/` 10, `/dashboard/` 9, `/dashboard/?sample` 9. All are same-origin: documents, stylesheets, scripts, fonts (3 per page), images, and on the dashboard one `/api/status`. The run found 0 cookies, 0 `Set-Cookie` headers, 0 storage or beacon or socket calls, 0 IndexedDB databases, 0 Cache Storage entries, 0 service workers and 0 requests to other hosts.
- **Local server** (the running `serve_dashboard.py` on 127.0.0.1:8000; GET only, with every non-GET or off-host request set to be aborted and logged; 0 were attempted): the same results. In about 5 s, `/dashboard/` also polled same-origin `/api/status` 1×, `/api/jobs` 1×, `/api/live` 12×, `/api/events` 2× and `/api/checkins` 2×. No response bodies and no screenshots were kept.
- **Generated photos:** 7 on `/` (hero-office, cap-computer-work, getstarted-desk, cap-posture, cap-phone-use, cap-sit-stand, privacy-room) and 1 on `/get-started/`. All 8 have an alt starting "Generated illustration" and a "Generated illustration" label within 6 ancestor levels.
- **Fonts:** 18 woff2 files in `dist/_astro/` (Manrope 5, Fira Code 7, Fraunces 6), all same-origin.

### NOT CHECKED
- **EgoHands terms:** the original page is gone and web.archive.org could not be fetched. **COCO-Hand terms:** the official page failed its TLS certificate check. Both stay UNVERIFIED.
- **Full licence texts that were not fetched:** MEVA's licence file, MM-Office's LICENSE.pdf, HaGRID's "specific license", and the AGPL-3.0 and OFL texts.
- **onnxruntime 1.32.0 METADATA:** the package is not installed in this `.venv`; the licence is from PyPI's project page.
- **The InsightFace packs themselves:** `models/face/` does not exist on this machine. No `checkin.py` run was observed, and `../faces/`, `../results/checkins/` and `../results/uploads/` do not exist here. The check-in was reviewed from the code only.
- **Security of `serve_dashboard.py` (GDPR Art. 32)** beyond the observations in L-17, for example DNS rebinding against a localhost server whose reads do not check the Host header. This belongs in a security review.
- **GitHub's logo guidelines** (L-20).
- **AI Act application dates** after the amendments mentioned in the research note (L-13).
- **Files deleted from git history:** only the current tree was traced (`git ls-files`). Files removed earlier (for example in commit 29fc40e) remain in the public repository's history.
- **The photos on narrow screens, and the legibility of their labels:** this belongs to compliance-agent and accessibility (COMPLIANCE round-1 #8).
- **`npm run gate`:** not run in this round, because nothing here is a gate check. compliance-agent reports `0 blocker(s) → PASS` for the same build.

> Best-effort review against a checklist. Not legal advice. Before a commercial launch,
> or before deploying the monitor where people work, have a lawyer (and, at work, the
> data protection officer) review it.
