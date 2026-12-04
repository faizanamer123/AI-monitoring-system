# Website and dashboard

An Astro site, built with the alpha.web agent pipeline (see below):

| Route | What |
| --- | --- |
| `/` | the landing page: what one morning leaves in the log, the six capabilities, how it works, every scored result, the dashboard, privacy, the hand pipeline |
| `/get-started/` | install → the four-question setup check that builds your command → run → watch; troubleshooting |
| `/dashboard/` | reads the event log: per-camera timelines, time split, people, event log |

Three pages on purpose: a page exists only if it does a job the others can't.

Every number lives in [`src/data/facts.ts`](src/data/facts.ts) with its source; the gate
fails if a page shows a score that is not there. Design decisions are in
[`meta/DESIGN.md`](meta/DESIGN.md).

## The pipeline

Conventions: [`CLAUDE.md`](CLAUDE.md). Agents: [`../.claude/agents/`](../.claude/agents/)
(`website-builder` orchestrates research → design → content → fact check → build → design
craft → tests, SEO, accessibility → verification → quality gate). Skills:
[`../.claude/skills/`](../.claude/skills/) (`ui-ux-pro-max`, `impeccable` and
`design-system` vendored from alpha.web; `section-catalog`, `astro-seo-patterns`,
`astro-mobile-first`, `llm-agent-seo` adapted). Phase artefacts and reports live in
[`meta/`](meta/).

## Run it

```bash
cd web
npm install
npm run dev        # http://localhost:4321  (live reload while editing)
npm run build      # static site in web/dist/
npm test           # data-layer tests (Node 22.6+)
npm run check      # TypeScript and Astro type check
npm run gate       # quality gate on dist/: exit 1 = a blocker failed
```

## Getting data into the dashboard

| Way | How | Where the data goes |
| --- | --- | --- |
| **Live** | `python serve_dashboard.py` from the repository root (after `npm run build`), then open http://127.0.0.1:8000/dashboard/ | The page polls `/api/events?after=<rowid>` every 3 s (the server opens `events.db` read-only), `/api/live` twice a second for **Right now**, and `/api/checkins` with the events |
| **A finished run** | Open or drop `events.csv` from `../results/runs/`, and the door's `checkins.csv` too if you use `checkin.py` (one or both; they are told apart by their header) | Parsed in the browser tab; nothing is uploaded |
| **Process a video** | Open → Process a video (or drop a video on the page) while `serve_dashboard.py` runs with the monitor's Python (`.venv/bin/python serve_dashboard.py`) | The file is sent to the server on this computer (`POST /api/videos`), saved under `../results/uploads/`, processed by `office_monitor.py --video` (with `--pace`: at the video's own speed, so Right now follows it like a live camera) into the same log, and deleted once processed. One video at a time; the page shows upload and processing progress and can cancel |
| **Sample data** | The "Sample data" button, or `/dashboard/?sample` | Simulated in the tab by `src/lib/sample.ts` (the log, with conversations), `src/lib/live.ts` (the moving Right now view) and `src/lib/checkins.ts` (a door day with placeholder names), labelled as simulated wherever it shows |

**Right now.** The event log only gains a row when a stretch ends ("sat from 09:02 to 09:40"),
so while it runs `office_monitor.py` also rewrites `<out>/live/<camera>.json` up to four times a second:
who is in view, their posture and activity and for how long, who is in conversation with whom,
the objects the activity rules use, and the 17 body points per person, as fractions of the
frame (`office/live.py`; `--no-live` turns it off). The dashboard draws these as stick figures;
no image is written or sent. A file that stops updating shows as stale after 5 s and is dropped
after 5 minutes.

**Door check-in.** `checkin.py run` appends to `../results/checkins/checkins.csv`; the dashboard
shows each person's visits over the day, who is still in, and how many unknown visitors were
seen. The snapshots of unknown visitors are counted, never served. This is the one part of the
system that names people, so the band's privacy line says so whenever check-ins are shown.

**Processing a video** is the one thing the server writes: the uploaded copy, deleted once the
monitor is done. It takes uploads only from the dashboard's own page (the request must carry an
`X-Roomlog` header, which another site cannot send without asking first, and the browser's
origin must be this server's), only while it listens on this computer unless `--allow-uploads`,
and up to `--max-upload-mb` (4096). `--keep-uploads` keeps the copy.

`serve_dashboard.py` uses only the Python standard library, so it serves the log without the
model's environment; processing a video runs `office_monitor.py` with the same Python. It binds to `127.0.0.1` unless you pass `--host`. Use `--runs` if the
monitor wrote somewhere other than `../results/runs`, `--checkins` if `checkin.py` wrote
somewhere other than `../results/checkins`, and `--port` to change the port.

## Deploying the static site

`npm run build` produces plain files. Set two environment variables when building for a
public address:

```bash
SITE_URL=https://example.org BASE_PATH=/ npm run build
# GitHub Pages project site:
SITE_URL=https://<user>.github.io BASE_PATH=/AI-monitoring-system/ npm run build
```

Without `SITE_URL` the canonical, `og:url`, `og:image` and breadcrumb URLs are left out
rather than pointing at a guessed domain. On static hosting the dashboard has no live
server; it offers the file and sample options, and its `/api/status` probe returns 404.

## Layout

```
CLAUDE.md                 conventions: rule precedence, skill ownership, house system
meta/                     BRIEF, RESEARCH, DESIGN, SITE_STANDARDS, FEEDBACK, phase reports
src/
  content/capabilities/   six capability pages as JSON (schema: content.config.ts)
  data/facts.ts           every measured number, with its source
  data/evidence.ts        scored runs as chart panels (results, capability pages, llms.txt)
  data/faqs.ts            the FAQ of every page (also FAQPage JSON-LD)
  components/             one component per section type (Hero, PageHero, Motif, BarChart, CtaBand, ...)
  pages/                  three routes: index, get-started, dashboard (+ llms.txt)
  scripts/dashboard.ts    dashboard logic: data in, filters, charts, tables, live polling
  lib/events.ts           the event log as the dashboard reads it (mirrors office/events.py)
  lib/sample.ts           simulated sample log (follows the monitor's rules)
  lib/live.ts             /api/live parsed and counted; the simulated Right now view
  lib/checkins.ts         checkins.csv parsed; visits per person per day; a simulated door day
  scripts/liveStage.ts    the Right now canvas: stick figures, boxes, labels, conversations
  lib/setupCheck.ts       the setup check: answers -> command, reasons, caveats
  lib/poses.ts            COCO-17 stick figures for every illustration
scripts/gate.mjs          quality gate      scripts/contrast.mjs   WCAG contrast
tests/                    events, sample invariants, live view, check-ins, setup check vs office_monitor.py flags
```

The server's tests are in `../tests/test_serve_dashboard.py`; they write `events.db`
with the monitor's own `EventStore`, so a change to the log format breaks them first.
