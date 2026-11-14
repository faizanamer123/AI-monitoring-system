/** JSON-LD helpers shared by pages. */
import { url } from './url';

/** BreadcrumbList for a subpage; `item` URLs only when SITE_URL is set (never a guessed domain). */
export const breadcrumbSchema = (crumbs: { name: string; path: string }[], site?: URL) => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((c, i) => ({
    '@type': 'ListItem', position: i + 1, name: c.name,
    ...(site ? { item: new URL(url(c.path), site).href } : {}),
  })),
});

export const faqSchema = (items: { q: string; a: string }[]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});
