---
name: astro-seo-patterns
description: SEO patterns for the Astro site in web/ - the Layout's meta tags, canonical/OG only with SITE_URL, JSON-LD graph (WebSite, WebPage, SoftwareSourceCode, BreadcrumbList, FAQPage), trailing slashes, robots and llms.txt. English. Adapted from alpha.web's astro-seo-patterns.
---

# astro-seo-patterns – web/

## Layout contract (`src/layouts/Layout.astro`)

Props: `title` (≤ 60 chars, subject first, brand last), `description` (120–160), `path`
(with trailing slash), `tone`, `schema` (extra JSON-LD nodes). The layout emits:
`<html lang="en">`, title, description, theme-color (light/dark), favicon, the llms.txt
alternate link, `og:*` and `twitter:*`, and a JSON-LD `@graph` with WebSite, WebPage and
SoftwareSourceCode (repository URL).

`canonical`, `og:url`, `og:image` and breadcrumb `item` URLs are emitted **only** when
`SITE_URL` is set at build time (`astro.config.mjs` → `site`). Never hard-code a guessed
domain. `og:image` is `public/og.jpg` (1200×630, rendered from the real hero).

## Per page

- FAQ shown → pass `faqSchema(items)` (from `src/lib/schema.ts`) with the **same** items.
- Subpages → a BreadcrumbList node.
- Links through `url()` so `BASE_PATH` works; `trailingSlash: 'always'`.

## Site

- `public/robots.txt`; a sitemap only once `SITE_URL` exists.
- `src/pages/llms.txt.ts` generated from `facts.ts`, `evidence.ts` and `faqs.ts`.

Check: `npm run build && npm run gate` (title, description, uniqueness, OG, JSON-LD
parse, h1 count, internal links and anchors).
