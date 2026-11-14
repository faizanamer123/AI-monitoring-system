---
name: multilingual-astro-landing
description: How to add a second language to web/ later - Astro i18n with English at the root and other locales prefixed, translated content collections, hreflang, and what must never be translated (flags, file names, numbers from facts.ts). The site is English-only today. Adapted from alpha.web's multilingual-astro-landing.
---

# multilingual-astro-landing – web/

The site is **English only** (the user's requirement). If a language is added:

1. `astro.config.mjs`: `i18n: { defaultLocale: 'en', locales: ['en', '<xx>'], routing: { prefixDefaultLocale: false } }`.
2. Pages under `src/pages/<xx>/…`; content under `src/content/capabilities/<xx>/` with the
   same schema; `faqs.ts` keyed by locale.
3. Layout: `<html lang>` per page, `hreflang` alternates for every locale + `x-default`.
4. Never translate: flags, file names, commands, column names (`session, source, …`),
   model names. Numbers come from `facts.ts` in every language.
5. The fact-verifier checks every locale; the gate runs per locale.
