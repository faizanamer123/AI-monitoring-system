# Site standards (distilled; applies to every page)

The alpha.web equivalent is `docs/SITE_STANDARDS.md`. Entries here come from this
site's own review rounds (FACT_CHECK.md, A11Y_REPORT.md) and the user's feedback
(FEEDBACK.md). A lesson that applies to one page lives in that page's report; a lesson
that applies to all pages is written down here.

## 1. Structure and flow
- Each page answers one question and hands over to the next step. A section that
  repeats its neighbour is cut. Structural feedback is answered by restructuring, never
  by cosmetics.
- Every page ends: dark two-option CTA band → FAQ. Home uses the light band.
- Every page has one signature section (`data-signature`), the strongest moment.

## 2. Truth (from fact check round 1: 32 findings, 0 wrong numbers, many wrong framings)
- **Name the branch.** The office monitor exists only on `office-monitor`; `main` has the
  hand pipeline. Clone and code links use the branch.
- **Install what requirements.txt leaves out.** Ultralytics (`--no-deps`), PyYAML, lap.
- **Opt-in is opt-in.** `--hands`, `--skeleton-model`, `--blur-faces`, `--save-video`,
  `--save-tracks`, `--zones` are flags; say so wherever they appear.
- **Offline is not live.** The skeleton model's 0.447 is an offline test; the live path
  was not re-scored.
- **Say how scoring matched.** Moments: inside a labelled event of the same type, widened
  by 2 s. Phone activities: overlap. Type and time, not person.
- **Say what was not measured.** Durations, the working activity, per-person accuracy,
  live fps, the live model path, phones with the default whole-frame search.
- **Illustrations must not claim behaviour the program lacks.** The monitor flashes
  sit down / stand up only, never ENTER, and never draws zones.
- **Stopping matters.** Live runs stop with q in the `--show` window; Ctrl+C loses the
  open stretches and `summary.csv`.
- **No reasons the repo doesn't give.** Don't explain why something is a flag or a
  default unless a commit says why.

## 3. Accessibility (from round 1)
- SVG nodes with focus listeners become tab stops: bind focus only to nodes meant to be
  focusable, and give them names.
- Keyboard tooltips survive scrolling; Escape closes them.
- After "show more", move focus to the first new row.
- Toggles keep a fixed label and carry state in `aria-pressed`.
- Amber text on amber tints uses `--accent-text` (#92400E, 6.0:1).
- The focus ring over the transparent header on the dark hero is light (#7DD3FC).
- Scrollable regions are focusable and named; tables are named.
- Without JavaScript: nav links visible, no inert controls, a note where JS is needed.

## 4. Visual
- House system in `web/CLAUDE.md` §3; tokens frozen in `DESIGN.md`.
- One theme, no light/dark switch (user, 2026-11-13). Contrast comes from ink bands
  against white and ice sections; never add `prefers-color-scheme` or `data-theme` rules.
- Colours on ink use the ink tokens (`--on-ink`, `--on-ink-2`, `--on-ink-muted`,
  `--ink-accent`), never hand-picked hexes.
- Animate transform and opacity only.
- Labels in illustrations must not collide; check at 1440 and 390 px.
