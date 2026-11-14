---
name: static-deploy
description: Deploying web/ - a static host (GitHub Pages or any) with SITE_URL and BASE_PATH, the pre-deploy gate, and running the live dashboard locally with serve_dashboard.py. Replaces alpha.web's strato-deploy and vserver-ops for this project.
---

# static-deploy – web/

alpha.web deploys to Strato web hosting and operates a vServer. This site needs neither:
it is static, and the live dashboard runs next to the monitor on the user's machine.

## Static site
```bash
cd web
SITE_URL=https://<host> BASE_PATH=/ npm run build      # or BASE_PATH=/AI-monitoring-system/ on GitHub Pages
npm run gate && npm test                                 # must pass
# upload dist/ (GitHub Pages: an Actions workflow publishing web/dist)
```
`SITE_URL` turns on canonical, `og:url`, `og:image` and breadcrumb URLs. Without it they
are omitted rather than guessed. On a static host the dashboard offers "Open events.csv"
and sample data; its `/api/status` probe 404s by design.

## Live dashboard (local)
```bash
cd web && npm install && npm run build && cd ..
python serve_dashboard.py [--runs ../results/runs] [--port 8000] [--host 127.0.0.1]
```
Binds to 127.0.0.1 unless `--host` says otherwise; opens `events.db` read-only; polls
with `?after=<rowid>`. Standard library only.

## Before publishing
`serve_dashboard.py` and `web/` must be committed and pushed to `office-monitor`, or the
site's own get-started instructions won't work from a fresh clone.
