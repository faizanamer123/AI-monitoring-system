---
name: gate
description: Pre-publish quality gate for web/ - build, unit tests, type check, the deterministic gate, and the server tests
---

Run, in `web/`, and quote each result:

1. `npx astro build`
2. `npm test` (data layer, sample invariants, setup check vs office_monitor.py flags)
3. `npm run check` (types)
4. `npm run gate` (headings, SEO, JSON-LD, images, links and anchors, button icons,
   numbers vs facts.ts, page composition) – exit 0 required
5. From the repository root, if a Python env exists: `python -m pytest tests/test_serve_dashboard.py -q`

Then run the `verifier-agent` (read-only). Not done until all five pass and the verifier
says VERIFIED or VERIFIED-WITH-GAPS.
