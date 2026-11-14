---
name: english-content
description: Writing rules for all English copy in web/ - plain technical English, honest claims, density limits, banned words, typography (curly quotes, en dash for ranges, no em-dash separators), flags and file names. Replaces alpha.web's german-content skill for this English site.
---

# english-content – web/

alpha.web's `german-content` enforced umlauts, formal address and anti-Denglisch. This
site is English; the equivalent rules:

- **Voice**: plain, technical, second person where it helps ("you"), no hype. Short
  sentences, active verbs, concrete nouns. British or American spelling, but one per
  page (the site uses "recognise", "colour": British).
- **Banned**: streamline, empower, supercharge, seamless, cutting-edge,
  next-generation, world-class, enterprise-grade, revolutionary, unlock, leverage,
  "robust" as filler, "AI-powered" as a claim. "Not X. Y." at most once per page.
- **Honest claims**: numbers only from `facts.ts`; "opt-in" for flags; "offline test" for
  offline scores; "not measured" where true. Never explain a design choice with a
  reason the repository doesn't give.
- **Typography**: curly quotes “ ” and ’; en dash for ranges (0.276–0.357, 0:00 – 10:56);
  no em-dash separators (commas, colons, full stops); × for dimensions (1280×720).
- **Code in prose**: write flags and files plainly (`--hands`, `events.db`); `rich()`
  renders them as `<code>` that never wraps.
- **Density**: cards ≤ 45 words, paragraph blocks ≤ 90, leads ≤ 2 sentences on overview
  sections, ≤ 6 bullets, FAQ answers ≤ 70 words.
- **Buttons** say what happens next ("Open the dashboard", "Start the setup check").
