# .claude – the alpha.web pipeline, set up for this repository

This folder mirrors `alpha.web/.claude` (agents, skills, commands) for the website in
`web/`: English, one site (landing page, Get started, dashboard), a technical product.
Conventions for using it: [`web/CLAUDE.md`](../web/CLAUDE.md). Orchestrator:
[`agents/website-builder.md`](agents/website-builder.md).

Every alpha.web item is accounted for below: **vendored** (copied unchanged),
**adapted** (rewritten for this project), **replaced** (this project's equivalent of
something insurance- or hosting-specific), or **not applicable**.

## Agents (alpha.web: 23)

| alpha.web | Here | How |
|---|---|---|
| website-builder | website-builder | adapted: phases 1–10, page budget, English |
| research-specialist | research-specialist | adapted: researches the repository, not a market |
| design-director | design-director | adapted: ui-ux-pro-max decides, contrast + dataviz validator |
| content-writer | content-writer | adapted: English, numbers only from facts.ts |
| astro-architect | astro-architect | adapted |
| design-craft-agent | design-craft-agent | adapted: impeccable inside frozen tokens |
| design-refiner | design-refiner | adapted (`/refine`) |
| image-producer | image-producer | adapted: OpenAI prompts in web/meta/ASSETS.md, ingest + check of the rendered photos, hero boxes; API mode only on request, key from the environment |
| — | illustration-producer | new: the SVG drawings in the monitor's own vocabulary (photo fallbacks) |
| thumbnail-designer | thumbnail-designer | adapted: GitHub social preview, demo-video and launch-post headers |
| — | og-image-designer | new: public/og.jpg from the real hero |
| hero-trust-agent | hero-trust-agent | adapted: evidence in the trust line, no ratings |
| legal-compliance-agent | legal-compliance-agent | adapted: imprint / privacy notice / licences / AI-image labels, recommendations only (web/meta/LEGAL.md) |
| — | compliance-agent | new: claims and wording on the pages (web/meta/COMPLIANCE.md) |
| — | fact-verifier | new: every claim checked against commits, README and code |
| playwright-tester | playwright-tester | adapted |
| seo-auditor | seo-auditor | adapted |
| llm-seo-agent | llm-seo-agent | adapted |
| accessibility-reviewer | accessibility-reviewer | adapted |
| verifier-agent | verifier-agent | adapted (read-only) |
| quality-gate-agent | quality-gate-agent | adapted: `npm run gate` |
| social-media-definer | social-media-definer | adapted: channels and voice for a technical project (web/meta/SOCIAL.md) |
| post-from-brief | post-from-brief | adapted: brief → per-channel drafts, numbers only from facts.ts, fact + compliance pass |
| social-campaign-planner | social-campaign-planner | adapted: launch / release / result campaigns |
| social-image-producer | social-image-producer | adapted: post images from real site visuals, rendered with Playwright |
| social-publisher | social-publisher | adapted: copy-paste packages by default; publishing only after a yes per post |
| vserver-operator | vserver-operator | adapted: static site to a VPS; serve_dashboard.py never public (SSH tunnel) |

## Skills (alpha.web: 28)

| alpha.web | Here | How |
|---|---|---|
| ui-ux-pro-max, impeccable, design-system, ui-styling, brand, banner-design, design, slides | same names | vendored unchanged (do not patch; rules go in web/CLAUDE.md) |
| section-catalog | section-catalog | adapted: house system, section types, three-page recipes |
| astro-seo-patterns, astro-mobile-first, llm-agent-seo | same names | adapted, English |
| astro-content-collections, url-routing, brand-assets, image-pipeline, multilingual-astro-landing | same names | adapted to web/ |
| german-content | english-content | replaced |
| legal-compliance | legal-compliance (+ compliance for page wording) | adapted |
| vserver-ops | vserver-ops | adapted |
| strato-deploy | static-deploy | replaced (Strato gets one line in vserver-ops) |
| social-campaign-planning, social-channels, social-image-craft, social-publish, social-video-craft | same names | adapted |
| regional-sites, shared-themes-stack | – | not applicable: one site, no regions, no shared themes |

The `dataviz` skill (bundled with Claude Code, not in alpha.web) is used for every chart.

## Commands (alpha.web: 16)

| alpha.web | Here |
|---|---|
| build, deploy, new-site, refine, seo-audit, test-mobile, brand-assets | `/build`, `/deploy`, `/new-page`, `/refine`, `/seo-audit`, `/test-mobile`, `/brand-assets` |
| deploy-check | `/deploy-check` (and `/gate` for the site checks alone) |
| campaign, campaign-images, campaign-publish, campaign-unpublish, campaign-add-video, campaign-overlay, social-brief | same names |
| regionalize | not applicable: one site, English only |

## settings.json

alpha.web's `.claude/settings.json` pre-approves tools (Read/Write/Edit, `npm run`,
`npx astro`, `npx playwright`, `python3`, read-only git). It was **not** copied: those
are permission decisions for you to make, not for an agent. To use the same list, add it
yourself with `/permissions` or by creating `.claude/settings.json`.

## Phase artefacts

`web/meta/`: BRIEF, RESEARCH, DESIGN, SITE_STANDARDS, FEEDBACK, FACT_CHECK, A11Y_REPORT,
DESIGN_CRAFT, COMPLIANCE, ASSETS (and LEGAL, SOCIAL, DESIGN_REFINE when those agents run);
social drafts and images in `web/meta/social/`. Raw photo renders: `web/meta/photos-source/`
(gitignored). Env files are never read by any agent (deny rules in `settings.local.json`).
