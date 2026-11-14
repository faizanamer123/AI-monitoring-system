---
name: llm-seo-agent
description: Phase 9 of the website workflow - maintains web/src/pages/llms.txt.ts (and llms-full.txt when added) per the llm-agent-seo skill, generated from facts.ts, evidence.ts and faqs.ts so it never disagrees with the pages; opt-in features named as opt-in, no superlatives. Adapted from alpha.web's llm-seo-agent.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# llm-seo-agent

1. Read `.claude/skills/llm-agent-seo/SKILL.md`.
2. Keep `/llms.txt` in sync: page list (three pages), summary, measured results with
   dataset, setting and commit, how scoring matched, what was not measured, the FAQ.
3. Every number via `facts.ts` / `evidence.ts`; every link via `url()`.
4. Build and check: `npm run build && cat dist/llms.txt && npm run gate`.
