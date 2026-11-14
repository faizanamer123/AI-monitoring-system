---
name: astro-content-collections
description: Content collections for web/ - page data as JSON validated by Zod in src/content.config.ts (glob loader), never hard-coded in components. Numbers stay in src/data/facts.ts and are referenced by key. Adapted from alpha.web's astro-content-collections, English.
---

# astro-content-collections – web/

**Rule (alpha.web: "data in JSON, not in code"):** repeatable content lives in
`src/content/<collection>/*.json` and is validated by a Zod schema in
`src/content.config.ts`. Components read it with `getCollection()`.

Current collection: `capabilities` (six entries). The schema enforces word limits per
field (`words(n)`), enums for `status` / `scored` / `motif` / `evidence`, SEO length
limits, and 2–5 FAQ items. A build fails on any violation, which is the point.

## Numbers are not content
Scores never go into JSON. An entry names an `evidence` key; the page looks the panel up
in `src/data/evidence.ts`, which reads `src/data/facts.ts`. The quality gate fails if a
page shows a 3-decimal score that is not in `facts.ts`.

## Adding a collection
1. Define it in `content.config.ts` with `glob({ pattern: '*.json', base: './src/content/<name>' })`.
2. Give every free-text field a word limit and every category an enum.
3. Write entries (content-writer), run `npx astro sync`, then `npm run build`.
4. Have the fact-verifier check every claim in the new JSON.
