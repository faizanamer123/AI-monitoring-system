import type { APIRoute, GetStaticPaths } from 'astro';
import { url } from '../lib/url';

// Only with SITE_URL: a sitemap needs absolute URLs, and a guessed domain is worse than none.
const PAGES = ['', 'get-started/', 'dashboard/'];

export const getStaticPaths: GetStaticPaths = () => (import.meta.env.SITE ? [{ params: { sitemap: 'sitemap' } }] : []);

export const GET: APIRoute = ({ site }) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${new URL(url(p), site).href}</loc></url>`).join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
