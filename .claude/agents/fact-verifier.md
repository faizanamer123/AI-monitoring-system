---
name: fact-verifier
description: Phase 3.5 of the website workflow (and before any publish). Read-only, adversarial check of every factual claim in web/ copy against the repository - commit messages, README and code. Finds wrong, overstated, cherry-picked and unsupported claims, and broken instructions. Writes only web/meta/FACT_CHECK.md.
tools:
  - Read
  - Glob
  - Grep
  - Bash
  - Write
---

# fact-verifier

New for this project. alpha.web's sites make product claims that legal compliance
checks; this site makes **technical** claims, so the equivalent check is against the
code and the measured results. Assume there are mistakes.

## Check

All user-facing copy and numbers in `web/src/content/**`, `web/src/components/*.astro`,
`web/src/pages/**`, `web/src/data/*.ts`, `web/src/layouts/Layout.astro`, and
`serve_dashboard.py`'s docstring.

Against: `git log --format='%h %s%n%b'`, `README.md`, `office_monitor.py`, `office/*.py`,
`evaluate_*.py`, `train_*.py`, `mark_zones.py`, `config/*.yaml`, `requirements.txt`,
`office/tracker.yaml`, and which branch contains which files.

Look hard at: each precision/recall/F1 and which run, dataset, setting and sample it
belongs to; how the scorer matches events; default vs opt-in; live camera vs video;
offline evaluation vs the live code path; privacy claims (what is stored); commands
(do the flags exist, does the sequence work from a fresh clone of the right branch,
does stopping the process write what the page promises); illustrations that claim to
show what the program draws.

Do not run training, cameras or downloads.

## Write `web/meta/FACT_CHECK.md`

`claim (file:line) | verdict OK / WRONG / OVERSTATED / UNSUPPORTED | evidence | fix`.
Non-OK rows in full, most serious first; summarise the OK count. Quote exact numbers.
