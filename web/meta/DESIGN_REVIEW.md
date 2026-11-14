# Design review and competitor benchmark (2026-11-14)

Asked by the user: "go through the website again and rate its design visuals and compare it with
competitors' websites … clean, minimal and attractive … visit the reference websites".

Two independent reviews ran on the built site (report only): a benchmark against competitors and the
user's two reference sites, and a strict critique with the impeccable skill (heuristics, AI-slop test,
the bundled detector, measured contrast, sizes and repetition). Raw evidence (screenshots, measurements,
detector output) is in the session scratchpad (`agents/bench/`, `agents/critique3/`); it is not kept in
the repository.

## Scores before the changes (1–10)

| Site | Score | Notes |
|---|---|---|
| Density (competitor) | 8.5 | One idea per section, the product as the photograph, one accent colour |
| UKV (reference) | 8.5 | Diagram plus one card, then stop; self-running tour with pause |
| Zahnspange (reference) | 8.3 | One rhythm everywhere, Fraunces headings, fact chips, photo cards |
| Basking (competitor) | 7.6 | One section template, one dark anchor card per figure row |
| VergeSense (competitor) | 7.4 | One CTA label everywhere, composite hero image |
| Butlr (competitor) | 6.9 | Thermal-pixel imagery carries the privacy claim |
| **Roomlog landing (before)** | **6.5** (benchmark), **5.0** (critique) | Craft at reference level; far too much on the page |
| Roomlog Get started (before) | 7.0 | Five numbering systems on one page |
| Roomlog dashboard (before) | 7.5–8 | Solid product UI; small polish |

Occuspace could not be reached from this machine and is not scored.

## What both reviews found

- The six capabilities were shown twice in a row (room tour, then six detail cards): 42 % of the page
  and 43 % of its words.
- The same message ("no video is kept", "a number, not a name") repeated about 12 times.
- AI scaffolding: a label pill over every section (9 of 9), the italic underlined phrase on 6 of 8
  headings, three styles of big-number tiles, glows and shimmer, 62 text runs at 11 px, 27 font sizes.
- Metric and dataset jargon on the landing page (F1 ×8, MEVA ×20, commit hashes).
- Amber used for status, tabs and decoration, not only for moments; two different greens for the same
  dashboard action in the first screen; the sample dashboard linked 5–7 times.
- The 2 s reveal safety net revealed every block before it was reached, so section reveals never played.
- Phones: photo labels rendered at 5–6 px; the dashboard screenshot shrank to an unreadable size.

## What changed

| | Before | After |
|---|---|---|
| Landing height at 1440 px | 16,264 px | 9,376 px |
| Landing height at 390 px | 23,179 px | 12,677 px |
| Visible words on the landing | 4,142 | 1,168 |
| Distinct font sizes (landing) | 27 | 20 |
| Text under 12 px (landing) | 62 runs | 0 |
| Get started height | 6,364 px | 5,930 px |

For scale: Zahnspange 9,602 px / 1,537 words, UKV 7,633 px / 1,144 words.

- **Capabilities, once:** the room tour is the whole explanation (diagram plus one card, as UKV). Each
  card: status, one sentence, an example line of the list, the score as two 0–1 bars in plain words;
  limits, what it uses and the technical score line behind "Where it stops, and what it uses". Without
  JavaScript all six cards show.
- **Hero:** four groups (label, heading, lead and buttons, fact chips); the example-rows panel removed;
  the 26-word note became a "Generated illustration" chip on the photo; photo labels hidden on phones.
- **What it keeps:** the receipt shows the morning's key lines; the extra timeline strip, legend and
  closing banner removed; one label on the camera card.
- **How it works:** one number per step, no glow, no result tiles, no fourth dashboard link, one-sentence
  lead, steps of at most 16 words, photos not repeated from elsewhere on the page.
- **Results:** three equal score tiles on one scale (the call counts stay in their tab); plain names;
  sources moved into "How it was tested".
- **Everywhere:** label pill only on the hero; the italic phrase on two headings; amber only for moments
  ("not tested yet" is neutral); one green for the dashboard action; one label ("Explore with sample
  data"); a "Generated illustration" chip on each photo plus one footer line; FAQ as one clean panel,
  nothing open; background drawings fewer and quieter; reveals play as sections are reached.
- **Get started:** one numbering system (the stage labels), radio dots instead of A–D, "How the check
  decides" behind a disclosure, plain white troubleshooting cards, long commands wrap.
- **Dashboard:** neutral sample-data notice, People table headers wrap to fit, the section bar scrolls in
  one line on phones; the home page shows a phone-sized crop of the dashboard screenshot on phones.

## Round 2: re-score and fixes (same day)

An independent re-score of a frozen snapshot after the cleanup: **landing about 7.5** (was 6.5),
**Get started 7.9** (was 7.0), **dashboard 8.3** (was 7.5–8). Landing categories: first impression 7.5,
hierarchy 7.5, whitespace 7.5, typography 8, colour 8, imagery 8, motion 7.5, consistency 7.5, trust 7.5,
CTA clarity 7, mobile 6.5. AI-slop test: passes on all three pages.

Fixed after it:
- Bugs: an unclosed motion block in the hero dropped every responsive hero rule under Reduce Motion (and
  the boxes' lock-on animation had gone missing); the phone credit chip covered the hero label; the
  header's blur was lost outside Safari (the build kept only the prefixed property); flags in the
  setup check's result read as dashes (Manrope joins "--"); an unclosed block in DayTimeline.
- One green action per screen: the header button is outlined; green means "Explore with sample data"
  everywhere (hero, dashboard band, "Two ways in").
- The highlighted phrase is the hero's two-tone blue, not an italic amber underline (amber is moments).
- Room tour: a quiet status chip, no repeated "not tested" line, acting only while on screen.
- How it works rows: wider photos, no dead space; Results: shorter tile text, neutral catch box,
  full-width method; light-to-light section gaps tightened; corner radii on the token scale.
- Phones: box labels written out under the hero photo; tab rows scroll in one line with an edge fade
  (room tour, Results, dashboard section bar); dashboard ribbon names above their lanes; 44 px targets
  on touch screens; the background drawings sit in the page margins and stop after two sweeps.
- Get started: headings on the landing's scale, quiet "Stage n" labels instead of pills, the
  troubleshooting gap filled, equal-width phone buttons. Landing FAQ answers in plain words.

Capped, and why: **trust** has no customers, logos or ratings (none exist; none invented) and the
repository has no LICENSE (the owner's decision); **violet** means "standing" on photos but "working"
in charts (the user chose violet for the photos; every colour is also labelled).

## Kept on purpose

The hero photo with the monitor's boxes, the receipt, the drawn room tour, the real dashboard screenshot,
the honest results (charts, "The catch", the method), the dark/white band rhythm, the frozen fonts
(Fraunces, Manrope, Fira Code), the logo intro on every load (the user asked for it), and the background
drawings in light sections (the user asked for them; now quieter).

## Not checked

Safari and Firefox, screen-reader output, and a fresh score from the reviewers after these changes.
