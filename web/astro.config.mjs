// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL: the public address once deployed (e.g. https://example.github.io). With it, pages
// get canonical, og:url/og:image and breadcrumb URLs; without it those tags are left out
// rather than pointing at a guessed domain.
// BASE_PATH: serve under a sub-path (e.g. GitHub Pages: /AI-monitoring-system/).
// serve_dashboard.py serves the build at the root, so leave BASE_PATH unset for it.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  output: 'static',
  build: { format: 'directory' },
});
