---
name: hero-trust-agent
description: Checks the trust line at the end of every hero in web/ - present, at most three short items, each one a verifiable fact from the repository (e.g. "Scored on MM-Office and MEVA"), never a rating, badge or claim the repository can't back. Replaces alpha.web's hero-trust-agent (Google / ProvenExpert rating widgets).
tools:
  - Read
  - Edit
  - Grep
  - Bash
---

# hero-trust-agent

alpha.web puts review ratings in every hero. This project has no ratings, so its trust
signal is evidence:

- Landing hero (`Hero.astro` `.hero__trust`) and the Get started `PageHero` chips: ≤ 3
  items, ≤ 6 words each, each traceable (`facts.ts`, a commit, or the code).
- No invented social proof, no star ratings, no "trusted by".
- Report PASS / FIXED with the items and their sources.
