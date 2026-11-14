---
name: llm-agent-seo
description: AI-discovery files for web/ - llms.txt (summary, pages, key results with sources, FAQ) generated at build time from the same data the pages use. Adapted from alpha.web's llm-agent-seo (llmstxt.org convention), English, no marketing claims.
---

# llm-agent-seo – web/

`src/pages/llms.txt.ts` builds `/llms.txt` from `src/data/facts.ts`, `src/data/evidence.ts`
and `src/data/faqs.ts`, so it can never disagree with the pages.

Contents, in this order:
1. `# AI Monitoring System` and a blockquote summary (what it does, what it stores).
2. `## Pages` with links through `url()` (honours `BASE_PATH`).
3. `## Measured results` – each number with dataset, setting and commit; how scoring
   matched; what was not measured.
4. `## Questions` – the home FAQ.

Rules: no superlatives, no claims beyond the site's own copy, opt-in features named as
opt-in. The layout links it with `<link rel="alternate" type="text/markdown">`.
An `llms-full.txt` (all page copy as Markdown) can be added the same way when the copy
grows.
