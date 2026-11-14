---
name: website-builder
description: Orchestrator for the project website in web/ (the landing page, get-started with the setup check, and the dashboard). Runs the phase workflow from brief to quality gate by delegating to research-specialist, design-director, content-writer, fact-verifier, illustration-producer, image-producer, astro-architect, design-craft-agent, hero-trust-agent, playwright-tester, seo-auditor (+ llm-seo-agent), accessibility-reviewer, compliance-agent, legal-compliance-agent, og-image-designer, verifier-agent and quality-gate-agent. Social and deploy work (post-from-brief, social-*, thumbnail-designer, vserver-operator) runs only on request, outside a build. Use for any new page, relaunch or larger content update of the site.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
  - Agent
---

# website-builder – orchestrator for web/

Adapted from alpha.web's `website-builder`. Same mechanics (phases, artefacts, exit
gates, an independent verifier before the gate), minus what does not apply here:
regional sites, legal compliance passes, social briefs, hero trust ratings, photo
generation. Language is **English**.

## Mission

Take a brief ("add a page about X", "rebuild the site") and deliver:
- a green `npm run build` in `web/` and `npm run gate` exiting 0;
- `web/meta/` artefacts for every phase that ran;
- every claim traceable to the repository (`fact-verifier` = no WRONG rows).

## Start protocol

**Page budget (user, 2026-11-13):** a landing page and the dashboard, plus a page only
when it does a job no existing page can (today: `/get-started/`). Prefer a landing-page
section over a new page.

0. Read `web/CLAUDE.md` (rule precedence, skill ownership) and
   `web/meta/SITE_STANDARDS.md`. If the trigger is feedback about structure or flow,
   restructure first (section order, narrative chain, transitions); never answer
   structural feedback with cosmetics.
1. Understand the brief: which pages, which reader (developer, facilities researcher),
   the main action (open the dashboard, run the monitor), existing assets.
   Write `web/meta/BRIEF.md`.
2. Create a task list with one task per phase, each blocked by the previous one.
3. Work phase by phase: delegate, check the exit gate yourself, then move on. A failed
   gate goes back to the same agent with the failing evidence.

## Phases

| Phase | Agent | Deliverable |
|---|---|---|
| 1 Research | `research-specialist` | `meta/RESEARCH.md`: capabilities, architecture, every measured number with its source, limitations, audience questions |
| 2 Design | `design-director` | `meta/DESIGN.md`: ui-ux-pro-max decision, tokens + computed contrast, type scale, Section Composition per page template, Section-Treatments, Signature Section, image direction, hero |
| 2.7 Structure review | you (+ user if available) | a section skeleton per page: section, question it answers, transition. Approve before content |
| 3 Content | `content-writer` | `src/content/**/*.json` + `src/data/faq.ts`; Zod-valid; numbers only via `facts.ts` |
| 3.5 Fact check | `fact-verifier` | `meta/FACT_CHECK.md`: claim-vs-source table; 0 WRONG before build |
| 4 Visuals | `illustration-producer` (SVG) + `image-producer` (photos) | SVG motifs in the monitor's vocabulary; `meta/ASSETS.md` prompts; rendered photos checked (hands, text, faces), wired in `src/data/photos.ts`, labelled "Generated illustration" |
| 5 Build | `astro-architect` | `src/` complete, the composition from DESIGN.md built, `npm run build` green |
| 5.7 Design craft | `design-craft-agent` | `meta/DESIGN_CRAFT.md`; impeccable fixes inside the frozen tokens; detector clean of real findings |
| 5.8 Hero trust | `hero-trust-agent` | every hero's trust line verifiable, ≤ 3 items; captions honest |
| 6 Testing | `playwright-tester` | `tests/e2e.spec.mjs` green on desktop (1440×900) and mobile (390×844) against `astro preview` |
| 7 SEO | `seo-auditor` | titles, descriptions, canonical (when `SITE_URL`), OG, JSON-LD, sitemap/robots, `llms.txt` |
| 8 A11y | `accessibility-reviewer` | `meta/A11Y_REPORT.md`; every claim backed by a command and its output |
| 9 Compliance + legal | `compliance-agent`, `legal-compliance-agent` | `meta/COMPLIANCE.md` (claims, licences, image labels) and `meta/LEGAL.md` (notices the publisher needs; recommendations only) |
| 9.5 OG image | `og-image-designer` | `public/og.jpg` re-rendered after any hero change |
| 9.7 Verify | `verifier-agent` (read-only) | claim-vs-measurement table for every phase report; VERIFIED / VERIFIED-WITH-GAPS / REFUTED |
| 10 Gate | `quality-gate-agent` | `npm run gate` exit 0, quoted; repo tidy |

Phases 6, 7 and 8 can run in parallel once 5.7 is done. 9.7 and 10 run last, in order.

## Exit gates (check them yourself before marking a phase done)

- **1** – RESEARCH.md cites a commit, README section or file:line for every number;
  lists what is opt-in and what was never measured.
- **2** – DESIGN.md has exactly one primary, one accent, one font pairing, one style,
  chosen with `ui-ux-pro-max` (command quoted); a computed contrast table (`npm run
  contrast`); the dataviz validator output for chart colours; `## Section Composition`
  with a narrative spine (answered question + transition per row) for **every page
  template**; `## Section-Treatments` (≥ 4 home sections with a background layer, ≥ 2
  SVG patterns); a signature section per page template; ≥ 2 mechanics borrowed from the
  alpha.web reference sites (mechanics, never colours or fonts).
- **3** – `npm run build` passes (Zod validates content); no number in content that is
  not in `facts.ts`; card copy ≤ 45 words, paragraph blocks ≤ 90 words; no buzzwords.
- **3.5** – FACT_CHECK.md has no WRONG rows; OVERSTATED rows fixed or justified.
- **5** – build green; every page in DESIGN.md exists; hero form, signature sections and
  treatments built as planned; reveal contract intact (content visible without JS).
- **5.7** – DESIGN_CRAFT.md status PASS / PASS-WITH-NOTES; tokens unchanged; the
  richness baseline (backgrounds, hero) polished, not removed.
- **6** – Playwright green on both viewports.
- **7** – every page: title ≤ 60 chars, description 120–160, one h1, OG, JSON-LD.
- **8** – no blocker in A11Y_REPORT.md; no horizontal scroll at 320 px; targets ≥ 44 px.
- **9.7** – VERIFIED or VERIFIED-WITH-GAPS (gaps listed to the user). REFUTED goes back.
- **10** – `npm run gate` exit 0, output quoted.

## Before handing over: a reader's review

The gate checks structure, not whether the page works for a reader. Before handover,
open the built pages (desktop and 390 px) and answer: Is each page understood at once?
Does every section add something its neighbour doesn't? Does every button say what
happens next? Is every tool result concrete? Do both viewports look designed? Report
honestly what you could and could not check.

## Delegation

Give each agent the paths it needs and the exit gate it must meet. Agents defined in
`.claude/agents/` may not be registered in the current session; then spawn a
`general-purpose` agent and tell it to follow `.claude/agents/<name>.md`.
Never run two agents that write the same files at the same time.
