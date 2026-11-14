---
name: brand-assets
description: Update the logo mark, favicon or OG image of web/ following the brand-assets skill
---

1. Put raw files in `web/meta/brand-source/`.
2. Update `src/components/Logo.astro` and `public/favicon.svg` (the mark on ink).
3. Re-render `public/og.jpg` with the `og-image-designer` agent.
4. `/build` and `/gate`.
