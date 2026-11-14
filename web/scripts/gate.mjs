// Quality gate for the built site (web/dist). The machine truth about the site:
//   npm run build && npm run gate        exit 1 = a BLOCKER failed
// Adapted from alpha.web's tooling/gate for one English site. A rule is a BLOCKER only
// if this script checks it (web/CLAUDE.md §1); WARN lines are reported, not fatal.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as facts from '../src/data/facts.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// GATE_DIST: check another build folder (e.g. a scratch build while dist/ is in use)
const DIST = process.env.GATE_DIST ? resolve(process.env.GATE_DIST) : join(ROOT, 'dist');
if (!existsSync(DIST)) { console.error('no dist/: run npm run build first'); process.exit(1); }

const results = []; // { level, page, check, msg }
const fail = (page, check, msg) => results.push({ level: 'BLOCKER', page, check, msg });
const warn = (page, check, msg) => results.push({ level: 'WARN', page, check, msg });

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(DIST);
const pages = files.filter((f) => f.endsWith('.html'));
// BASE_PATH builds prefix every internal link; strip it so links resolve inside DIST
const BASE = (process.env.BASE_PATH || '/').replace(/\/?$/, '/');
const route = (f) => '/' + relative(DIST, f).replace(/index\.html$/, '').replace(/\\/g, '/');

// every 3-decimal score the site may show, from facts.ts
const allowed = new Set();
(function collect(v) {
  if (typeof v === 'number') { allowed.add(v.toFixed(3)); return; }
  if (v && typeof v === 'object') for (const x of Object.values(v)) collect(x);
})(facts);

const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const text = (html) => strip(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const attr = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag) || [])[1];

const ids = new Map(); // route -> Set of ids
for (const f of pages) ids.set(route(f), new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));

const titles = new Map();
const descriptions = new Map();

for (const f of pages) {
  const page = route(f);
  const html = readFileSync(f, 'utf8');
  const body = strip(html);

  // --- structure
  if (!/<html[^>]*\slang="en"/.test(html)) fail(page, 'lang', '<html lang="en"> missing');
  const h1 = (body.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) fail(page, 'h1', `${h1} h1 elements (need exactly 1)`);
  let last = 0;
  for (const m of body.matchAll(/<h([1-6])[\s>]/g)) {
    const level = +m[1];
    if (last && level > last + 1) { fail(page, 'headings', `h${last} followed by h${level}`); break; }
    last = level;
  }

  // --- SEO
  const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
  const desc = attr((/<meta name="description"[^>]*>/.exec(html) || [''])[0], 'content') || '';
  if (!title) fail(page, 'title', 'no <title>');
  else if (title.length > 60) fail(page, 'title', `${title.length} chars (max 60): ${title}`);
  if (desc.length < 120 || desc.length > 160) fail(page, 'description', `${desc.length} chars (120–160)`);
  if (titles.has(title)) fail(page, 'title', `duplicate of ${titles.get(title)}`); else titles.set(title, page);
  if (descriptions.has(desc)) fail(page, 'description', `duplicate of ${descriptions.get(desc)}`); else descriptions.set(desc, page);
  for (const p of ['og:title', 'og:description']) if (!html.includes(`property="${p}"`)) fail(page, 'og', `${p} missing`);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { fail(page, 'json-ld', 'does not parse'); }
  }
  if (!html.includes('application/ld+json')) fail(page, 'json-ld', 'missing');
  const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { return JSON.parse(m[1])['@graph'] ?? []; } catch { return []; } });
  if (page !== '/' && !nodes.some((n) => n['@type'] === 'BreadcrumbList')) fail(page, 'json-ld', 'subpage without BreadcrumbList');
  const faqLd = nodes.find((n) => n['@type'] === 'FAQPage')?.mainEntity?.map((q) => q.name) ?? [];
  const faqSec = (/<section\b[^>]*\sid="faq"[\s\S]*?<\/section>/.exec(body) || [''])[0];
  const faqShown = [...faqSec.matchAll(/<summary\b[^>]*>\s*<span\b[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]).trim());
  if (faqShown.join('|') !== faqLd.join('|')) fail(page, 'json-ld', `FAQPage (${faqLd.length}) differs from the FAQ shown (${faqShown.length})`);

  // --- images
  for (const m of body.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    if (attr(tag, 'alt') === undefined) fail(page, 'img', `no alt: ${tag.slice(0, 80)}`);
    if (!attr(tag, 'width') || !attr(tag, 'height')) fail(page, 'img', `no width/height: ${tag.slice(0, 80)}`);
  }

  // --- links and anchors
  for (const m of body.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
    const href = m[1];
    if (/^(https?:|mailto:)/.test(href)) continue;
    let [path, hash] = href.split('#');
    if (BASE !== '/' && path.startsWith(BASE)) path = '/' + path.slice(BASE.length);
    const target = path === '' ? page : path.startsWith('/') ? path : page + path;
    const cleanTarget = target.split('?')[0];
    const file = cleanTarget.endsWith('/') ? join(DIST, cleanTarget, 'index.html') : join(DIST, cleanTarget);
    if (!existsSync(file)) { fail(page, 'link', `broken: ${href}`); continue; }
    if (hash && cleanTarget.endsWith('/') && !ids.get(cleanTarget)?.has(hash)) fail(page, 'anchor', `#${hash} not on ${cleanTarget}`);
  }

  // --- buttons say what happens (an icon on every .btn)
  for (const m of body.matchAll(/<(a|button)\b[^>]*class="(?:[^"]*\s)?btn(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/\1>/g)) {
    if (!m[2].includes('<svg')) fail(page, 'button-icon', `no icon: ${text(m[2]).trim().slice(0, 50)}`);
  }

  // --- numbers on the page exist in facts.ts
  for (const m of text(body).matchAll(/(?<![\d.])0\.\d{3}(?!\d)/g)) {
    if (!allowed.has(m[0])) fail(page, 'facts', `${m[0]} is not a value in src/data/facts.ts`);
  }

  // --- copy density and house rules
  for (const m of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const words = text(m[1]).trim().split(' ').filter(Boolean).length;
    if (words > 90) warn(page, 'para-wall', `${words}-word paragraph: ${text(m[1]).trim().slice(0, 50)}…`);
  }
  if (text(body).includes('—')) warn(page, 'em-dash', 'em dash in copy (house style: comma, colon or full stop)');

  // --- page composition
  if (page !== '/dashboard/' && !/data-signature="[^"]+"/.test(body)) fail(page, 'signature', 'no data-signature section');
  const surfaces = [...body.matchAll(/<section\b[^>]*data-sx-surface="(\w+)"/g)].map((m) => m[1]);
  for (let i = 1; i < surfaces.length; i++) if (surfaces[i] === 'dark' && surfaces[i - 1] === 'dark') fail(page, 'dark-adjacent', 'two dark bands touch');
  if (page === '/') {
    const sections = [...body.matchAll(/<section\b[\s\S]*?(?=<section\b|<\/main>)/g)].map((m) => m[0]);
    const withBg = sections.filter((s) => /section__bg|hero__bg|section--ink|section--tint|section--alt|section--seam|section--primary-tint/.test(s.slice(0, 600))).length;
    const patterns = (body.match(/<pattern\b/g) || []).length;
    if (withBg < 4) fail(page, 'backgrounds', `${withBg} sections with a background layer (need ≥ 4)`);
    if (patterns < 2) fail(page, 'svg-pattern', `${patterns} SVG patterns (need ≥ 2)`);
    if (!surfaces.includes('photo')) warn(page, 'photo-band', 'no photo band');
  }
}

// --- assets
for (const f of files.filter((x) => /\.(png|jpe?g|webp|avif|gif)$/i.test(x))) {
  const kb = statSync(f).size / 1024;
  if (kb > 400) fail('/' + relative(DIST, f), 'image-size', `${kb.toFixed(0)} KB (max 400)`);
}
if (!existsSync(join(DIST, 'robots.txt'))) fail('/', 'robots', 'robots.txt missing');

// --- compliance (meta/COMPLIANCE.md): the transparency note, licence wording, no open-source claim,
// and every generated photo labelled where it is shown
const home = existsSync(join(DIST, 'index.html')) ? readFileSync(join(DIST, 'index.html'), 'utf8') : '';
if (!home.includes('It still watches people')) fail('/', 'compliance', 'transparency note "It still watches people" missing');
if (!/non-commercial/i.test(home)) fail('/', 'compliance', 'no "non-commercial" licence note for MM-Office on the landing page');
for (const f of files.filter((x) => x.endsWith('.html'))) {
  const html = readFileSync(f, 'utf8');
  const page = '/' + relative(DIST, f).replace(/index\.html$/, '');
  if (/open[- ]source/i.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) fail(page, 'compliance', '"open source" claimed, but the repository has no LICENSE');
  if (/\/_astro\/(hero-office|cap-|privacy-room|getstarted-desk)[^"]*\.webp/.test(html) && !html.includes('Generated illustration')) fail(page, 'compliance', 'a generated photo without a "Generated illustration" label');
}
if (!existsSync(join(DIST, 'llms.txt'))) fail('/', 'llms', 'llms.txt missing');

// --- report
const blockers = results.filter((r) => r.level === 'BLOCKER');
const warns = results.filter((r) => r.level === 'WARN');
for (const r of [...blockers, ...warns]) console.log(`${r.level.padEnd(7)} ${r.page.padEnd(34)} ${r.check.padEnd(14)} ${r.msg}`);
console.log(`\ngate: ${pages.length} pages, ${blockers.length} blocker(s), ${warns.length} warning(s) → ${blockers.length ? 'FAIL' : 'PASS'}`);
process.exit(blockers.length ? 1 : 0);
