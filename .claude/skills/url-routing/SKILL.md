---
name: url-routing
description: Internal links in web/ that work everywhere - local dev, astro preview, serve_dashboard.py at the root, and a static host under a sub-path (BASE_PATH). Always url() from src/lib/url.ts, trailing slashes, the dashboard's /api/ exception. Adapted from alpha.web's url-routing.
---

# url-routing – web/

The same build runs in three places: `npm run dev` / `astro preview` (root), 
`python serve_dashboard.py` (root, plus `/api/*`), and a static host, possibly under a
sub-path (`BASE_PATH=/AI-monitoring-system/`).

- Every internal link: `url('get-started/')`, `url('dashboard/?sample')`, `url()` for
  home. Never a bare `/...` in markup.
- `trailingSlash: 'always'`, `build.format: 'directory'`: page links end in `/`.
- In-page anchors on the current page: `#id`. Cross-page anchors: `url('page/#id')`.
- Assets in `public/` also go through `url()` (`url('og.jpg')`).
- Exception: the dashboard calls `/api/status` and `/api/events` absolutely. They exist
  only under `serve_dashboard.py`, which always serves at the root; on a static host the
  404 makes the dashboard fall back to file and sample modes.
- `npm run gate` fails on any internal link or anchor that does not resolve in `dist/`.
