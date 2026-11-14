#!/usr/bin/env node
// HTML -> PNG for social post images and thumbnails (.claude/skills/social-image-craft).
//   node .claude/skills/social-image-craft/render.mjs <job.json> [--out <dir>] [--only <post-id>]
// Numbers enter only through {{PATH|decimals}} tokens resolved from web/src/data/facts.ts.
// Exit 1 if any card failed a check (overflow, missing alt, missing label, banned wording).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const WEB = join(ROOT, 'web');
const require = createRequire(import.meta.url);
const PW = existsSync(join(WEB, 'node_modules/playwright')) ? join(WEB, 'node_modules/playwright') : '/Volumes/Projects/alpha web/alpha.web/node_modules/playwright';
const { chromium } = require(PW);
const sharp = require(join(WEB, 'node_modules/sharp'));
const facts = await import(pathToFileURL(join(WEB, 'src/data/facts.ts')).href);

export const FORMATS = {
  linkedin: [1200, 627], 'linkedin-portrait': [1080, 1350], x: [1600, 900], mastodon: [1600, 900],
  bluesky: [1600, 900], reddit: [1600, 900], github: [1280, 640], video: [1280, 720], blog: [1600, 900], devto: [1000, 420],
};
const MAX_BYTES = 1_000_000; // Bluesky's and GitHub's social-preview cap: one file then fits every channel
// never-post list (social-channels §3) and english-content's banned words: hard errors
const BANNED = /open[- ]source|real[- ]time|ai[- ]powered|seamless|cutting[- ]edge|next[- ]generation|world[- ]class|enterprise[- ]grade|revolutionary|supercharge|empower|unlock|leverage|testimonial|\brated\b|★|⭐|knows who|track(s|ing)? (of )?(employees|staff|workers)|employee monitoring|watch(ing)? your staff|productivity tracking|slacking|catch (them|people|staff)|gdpr[- ]compliant|legal to use/i;
// worth a second look, not always wrong: a human checks each one
const SOFT = /recogni[sz]|identif|accura|%|\b(first|best|only)\b/i;
const RAW_KEYS = new Set(['id', 'layout', 'formats', 'arrange', 'file', 'page', 'selector', 'hide', 'position', 'fit', 'width', 'wait', 'zoom', 'claimSize']);
const TOKEN = /\{\{\s*([A-Z_]+(?:\.\w+)*)\s*(?:\|(\d))?\s*\}\}/g;

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : undefined; };
if (!args[0] || !existsSync(args[0])) { console.error('usage: render.mjs <job.json> [--out <dir>] [--only <post-id>]'); process.exit(2); }
const jobPath = resolve(args[0]);
const job = JSON.parse(readFileSync(jobPath, 'utf8'));
const OUT = resolve(ROOT, opt('--out') ?? job.out);
const SITE = job.site ?? 'http://localhost:4321/';
mkdirSync(OUT, { recursive: true });

const uri = (buf, type) => `data:${type};base64,${buf.toString('base64')}`;
const font = (family, file) => `@font-face{font-family:'${family}';font-weight:200 800;font-display:block;src:url(${uri(readFileSync(join(WEB, 'node_modules/@fontsource-variable', file)), 'font/woff2')}) format('woff2');}`;
const TEMPLATE = readFileSync(join(HERE, 'template.html'), 'utf8').replace('/*__FONTS__*/',
  font('Manrope Variable', 'manrope/files/manrope-latin-wght-normal.woff2') + font('Fira Code Variable', 'fira-code/files/fira-code-latin-wght-normal.woff2'));
const MARK = uri(readFileSync(join(WEB, 'public/favicon.svg')), 'image/svg+xml');
const heroHasPhoto = ['png', 'jpg', 'jpeg', 'webp'].some((e) => existsSync(join(WEB, `src/assets/photos/hero-office.${e}`)));

// facts.ts tokens in, bare digits and banned wording flagged
function fill(value, ctx, field) {
  if (typeof value === 'string') {
    if (/(?<![A-Za-z])\d/.test(value.replace(TOKEN, ''))) ctx.warnings.push(`${field}: number outside a {{fact}} token: "${value}"`);
    if (SOFT.test(value)) ctx.warnings.push(`${field}: check the wording (identification, accuracy, percentages, superlatives): "${value}"`);
    if (BANNED.test(value)) ctx.errors.push(`${field}: banned wording: "${value}"`);
    return value.replace(TOKEN, (_, path, dp) => {
      const v = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), facts);
      if (v == null || typeof v === 'object') { ctx.errors.push(`${field}: facts.ts has no value at ${path}`); return '??'; }
      const out = dp != null && typeof v === 'number' ? v.toFixed(Number(dp)) : String(v);
      ctx.facts[path] = out;
      return out;
    });
  }
  if (Array.isArray(value)) return value.map((x, i) => fill(x, ctx, `${field}[${i}]`));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, x]) => [k, RAW_KEYS.has(k) ? x : fill(x, ctx, `${field}.${k}`)]));
  return value;
}

// labels the honesty rules require, checked before anything is drawn
function labels(v, ctx) {
  const where = `${v.file ?? ''} ${v.page ?? ''} ${v.selector ?? ''}`;
  const need = (re, words, why) => { if (!re.test(v.label ?? '')) ctx.errors.push(`visual.label must say "${words}" (${why})`); };
  if (/assets\/photos\//.test(where)) need(/generated illustration/i, 'Generated illustration', 'a generated photo');
  if (/sample/i.test(where)) need(/sample data/i, 'Sample data', 'the dashboard with simulated data');
  if (/morning|#log|day__/.test(where)) need(/example/i, 'Example', 'the day timeline is an example');
  if (heroHasPhoto && /hero/.test(v.selector ?? '')) need(/generated illustration/i, 'Generated illustration', 'the hero is a generated photo');
  // social images show no people, generated ones included; only the two empty-room photos are safe
  const photo = where.match(/assets\/photos\/([\w-]+)\./)?.[1];
  if ((photo && !['privacy-room', 'getstarted-desk'].includes(photo)) || (heroHasPhoto && /hero/.test(v.selector ?? '')))
    ctx.warnings.push(`visual shows (generated) people: not allowed on social posts, check the brief`);
}

async function visual(browser, v) {
  const out = async (img) => { const buf = await img.webp({ quality: 92 }).toBuffer(); const m = await sharp(buf).metadata(); return { src: uri(buf, 'image/webp'), ratio: m.width / m.height }; };
  if (v.file) return out(sharp(resolve(ROOT, v.file)).resize({ width: 2400, withoutEnlargement: true }));
  const page = await browser.newPage({ viewport: { width: v.width ?? 1280, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await page.goto(new URL(v.page.replace(/^\//, ''), SITE).href, { waitUntil: 'networkidle' });
  // hidden parts stay hidden; the captured element loses its radius so the card's frame does the rounding
  await page.addStyleTag({ content: `${(v.hide ?? ['.site-header']).join(',')}{visibility:hidden!important} ${v.selector ?? 'main'}{border-radius:0!important}` });
  await page.waitForTimeout(v.wait ?? 2500); // past the .js-fade 2 s fallback
  const shot = await page.locator(v.selector ?? 'main').first().screenshot();
  await page.close();
  return out(sharp(shot));
}

const browser = await chromium.launch();
const images = [];
let failed = 0;
for (const raw of job.posts.filter((p) => !opt('--only') || p.id === opt('--only'))) {
  const ctx = { facts: {}, warnings: [], errors: [] };
  const post = fill(raw, ctx, raw.id);
  if (!post.alt) ctx.errors.push('alt text missing');
  else if (post.alt.length > 250) ctx.errors.push(`alt text is ${post.alt.length} characters (max 250; put more in altLong)`);
  if (post.visual) labels(post.visual, ctx);
  if (ctx.errors.length) { failed++; console.log(`FAIL ${post.id}\n  ${[...ctx.errors, ...ctx.warnings.map((w) => `check ${w}`)].join('\n  ')}`); continue; }
  const vis = post.visual && (await visual(browser, post.visual));
  for (const fmt of post.formats) {
    const [w, h] = FORMATS[fmt] ?? fmt.split('x').map(Number);
    const data = { ...post, w, h, mark: MARK, visual: post.visual && { ...post.visual, ...vis } };
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(TEMPLATE.replace('/*__POST__*/null', JSON.stringify(data).replace(/</g, '\\u003c')), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => window.__overflow ?? ['template did not run']);
    const png = await page.screenshot({ type: 'png' });
    await page.close();
    let buf = await sharp(png).png({ compressionLevel: 9 }).toBuffer();
    let ext = 'png';
    if (buf.length > MAX_BYTES) { buf = await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toBuffer(); ext = 'jpg'; }
    const file = join(OUT, `${post.id}-${fmt}-${w}x${h}.${ext}`);
    writeFileSync(file, buf);
    if (overflow.length) failed++;
    console.log(`${overflow.length ? 'FAIL' : 'ok  '} ${relative(ROOT, file)}  ${(buf.length / 1024).toFixed(0)} KB${overflow.length ? `  text does not fit: ${overflow.join(' | ')}` : ''}`);
    images.push({ file: relative(ROOT, file), post: post.id, format: fmt, width: w, height: h, bytes: buf.length, alt: post.alt, altLong: post.altLong,
      label: post.visual?.label, visual: post.visual?.file ?? (post.visual && `${post.visual.page} ${post.visual.selector}`), facts: ctx.facts, warnings: ctx.warnings, overflow });
  }
  for (const w of ctx.warnings) console.log(`  check ${w}`);
}
await browser.close();
// --only re-renders one post: keep the other posts' entries
const manifestPath = join(OUT, 'manifest.json');
const done = new Set(images.map((i) => i.post));
const kept = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')).images.filter((i) => !done.has(i.post)) : [];
writeFileSync(manifestPath, JSON.stringify({ job: relative(ROOT, jobPath), rendered: new Date().toISOString(), images: [...kept, ...images] }, null, 2) + '\n');
console.log(`${images.length} image(s), ${failed} failed; manifest: ${relative(ROOT, join(OUT, 'manifest.json'))}`);
process.exit(failed ? 1 : 0);
