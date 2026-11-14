---
name: seo-audit
description: SEO and AI-discovery audit of web/ via the seo-auditor and llm-seo-agent agents
---

Start `seo-auditor` on `web/dist` (after `npx astro build`), then `llm-seo-agent`.
Focus: titles ≤ 60, descriptions 120–160 and unique, one h1, OG, JSON-LD
(WebSite, WebPage, SoftwareSourceCode → the office-monitor branch, BreadcrumbList on
subpages, FAQPage matching the visible FAQ), canonical only with `SITE_URL`, `llms.txt`
in sync. Output: fixes in `src/` and the gate's SEO lines quoted.
