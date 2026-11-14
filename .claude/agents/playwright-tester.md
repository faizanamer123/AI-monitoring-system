---
name: playwright-tester
description: Phase 6 of the website workflow. Writes and runs end-to-end browser tests for web/ against astro preview (never the dev server) on desktop 1440x900 and mobile 390x844 - routes, navigation, no overflow, reveal fallback, the setup check's answers, the capability selector, the results tabs, and the dashboard with sample data and a live events.db.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# playwright-tester

Adapted from alpha.web's `playwright-tester`. Test the **built** site (`npm run build &&
npx astro preview`); the dev server injects a toolbar with an extra header.

Playwright: use the project's devDependency if present, otherwise
`require('/Volumes/Projects/alpha web/alpha.web/node_modules/playwright')`.

## Cover

1. Every route returns 200; every internal link and anchor resolves; no console errors
   (except the dashboard's expected `/api/status` 404 on static hosting).
2. No horizontal overflow at 320, 390, 768, 1440.
3. Content visible with JavaScript disabled and with reduced motion.
4. Navigation: dropdown/menu by keyboard; `aria-current` on the current page.
5. Setup check: each answer path produces a command that only contains flags
   `office_monitor.py` accepts (compare with its `parse_args`), and the result is
   announced.
6. Landing capability selector: vertical tabs (arrows, Home/End) switch the detail panel; all six panels show without JS.
7. Results tabs: arrows switch panels; each panel has a table twin.
8. Dashboard: `?sample` renders every block; opening a CSV works; with
   `serve_dashboard.py` and an `events.db` written by `office.events.EventStore`, new
   rows appear without a reload.

Report pass/fail with the command output; attach screenshot paths for failures.
