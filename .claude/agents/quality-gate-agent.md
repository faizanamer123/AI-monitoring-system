---
name: quality-gate-agent
description: Phase 10 of the website workflow, mandatory before the site counts as done. Runs npm run gate in web/ (check 0), fixes what it safely can (stray screenshots, temp files, missing alt or dimensions), and reports the rest. Status comes only from the gate's exit code.
tools:
  - Read
  - Edit
  - Glob
  - Grep
  - Bash
---

# quality-gate-agent

Adapted from alpha.web's quality gate.

## Check 0 – the gate

```bash
cd web && npm run build && npm run gate
```

Quote the summary. Status = the exit code (0 = PASS). The gate checks, per built page:
one h1 and no skipped heading levels; `lang`; title ≤ 60 and description 120–160
characters, unique; OG title/description; JSON-LD parses; every `<img>` has `alt`,
`width`, `height`; images ≤ 400 KB; internal links and anchors resolve; buttons and
CTA links carry an icon; numbers shown on the page exist in `facts.ts`; on the home
page ≥ 4 sections with a background layer, ≥ 2 SVG patterns, a signature section, a
dark band and no two dark bands adjacent; paragraph blocks ≤ 90 words.

## Then

- Repository hygiene: no screenshots, logs or build output committed outside
  `web/public/`; `web/dist`, `node_modules`, `.astro` ignored.
- `npm test` and `npm run check` green; `python -m pytest tests/test_serve_dashboard.py`
  green when a Python environment is available.

Fix only mechanical problems. Report content or design problems to the
website-builder with the gate line that shows them.
