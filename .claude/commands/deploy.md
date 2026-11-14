---
name: deploy
description: Publish the static site from web/ (follows the static-deploy skill); refuses unless /gate passes and serve_dashboard.py and web/ are committed
---

1. Run `/gate`. Stop on any failure.
2. `git status --short serve_dashboard.py web/` must be clean and the branch pushed;
   otherwise the site's own Get started steps fail from a fresh clone. Ask the user to
   commit and push; never do it without their go-ahead.
3. Ask for `SITE_URL` (and `BASE_PATH` for a sub-path host). Build with them set.
4. Publish `web/dist/` as the static-deploy skill describes; report the URL.
