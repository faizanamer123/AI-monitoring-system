#!/usr/bin/env node
/**
 * End-to-end suite for the BUILT site (web/dist), plain Node + Playwright.
 *
 *   node tests/e2e/site.e2e.cjs [baseUrl] [--project desktop|mobile] [--only <text>] [--no-live] [--shots <dir>]
 *
 * baseUrl defaults to http://127.0.0.1:8000/ : `python serve_dashboard.py` from the
 * repository root, serving web/dist with the live API. `npx astro preview` works too;
 * on a host without the API the dashboard's /api/status 404 is the one expected error.
 *
 * Runs every test on two projects: desktop 1440x900 and mobile 390x844 (touch). Exit
 * code 1 if any check fails; screenshots of failures go to --shots, $E2E_SHOTS or
 * <tmpdir>/site-e2e-shots.
 *
 * The live-dashboard test starts its own serve_dashboard.py on a free port (8766 up)
 * with an empty temporary runs folder, writes rows with the monitor's own
 * office.events.EventStore and checks they arrive without a reload. It needs a Python
 * that can import office.events (numpy): $E2E_PYTHON, else ../.venv/bin/python, else
 * python3. The server itself is standard library only and runs on python3.
 *
 * Playwright: $PLAYWRIGHT_PATH, else require('playwright'), else the alpha.web copy.
 */
'use strict';

const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const WEB = path.resolve(__dirname, '..', '..');
const REPO = path.resolve(WEB, '..');

/* ------------------------------------------------------------------ options */

const opt = {
  base: 'http://127.0.0.1:8000/',
  projects: ['desktop', 'mobile'],
  only: null,
  live: true,
  shots: process.env.E2E_SHOTS || path.join(os.tmpdir(), 'site-e2e-shots'),
};
{
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--project') opt.projects = [argv[++i]];
    else if (a === '--only') opt.only = argv[++i].toLowerCase();
    else if (a === '--no-live') opt.live = false;
    else if (a === '--shots') opt.shots = path.resolve(argv[++i]);
    else if (a.startsWith('--')) { console.error(`unknown option ${a}`); process.exit(2); }
    else opt.base = a;
  }
  opt.base = opt.base.replace(/\/?$/, '/');
}

function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT_PATH, 'playwright', '/Volumes/Projects/alpha web/alpha.web/node_modules/playwright'];
  for (const t of tries.filter(Boolean)) {
    try { return require(t); } catch { /* next */ }
  }
  console.error('Playwright not found: set PLAYWRIGHT_PATH to a playwright package folder.');
  process.exit(2);
}
const { chromium } = loadPlaywright();

const PROJECTS = {
  desktop: { ctx: { viewport: { width: 1440, height: 900 } }, overflow: [1440], mobile: false },
  mobile: { ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, overflow: [390, 320], mobile: true },
};

const ROUTES = ['', 'get-started/', 'dashboard/', 'dashboard/?sample'];
const FILES = ['llms.txt', 'robots.txt', 'favicon.svg', 'og.jpg'];
const METRICS = { inview: 'People in view', sitting: 'People seated', working: 'People working at a computer', phone: 'People on the phone', talking: 'People in conversation' };

/* ------------------------------------------------------------------ harness */

class Fatal extends Error {}
let staticHost = false; // set at start: does the base server answer /api/status?

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

class T {
  constructor(project, browser, name) {
    this.project = project;
    this.browser = browser;
    this.name = name;
    this.failures = [];
    this.errors = [];
    this.contexts = [];
    this.shots = [];
    this.current = null;
  }

  async page(extra = {}) {
    const context = await this.browser.newContext({ ...PROJECTS[this.project].ctx, ...extra });
    this.contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    // a failure screenshot must finish before the page moves on
    for (const name of ['goto', 'reload', 'setViewportSize']) {
      const real = page[name].bind(page);
      page[name] = async (...args) => { await Promise.all(this.shots); return real(...args); };
    }
    this.watch(page);
    this.current = page;
    return page;
  }

  watch(page) {
    const local = (u) => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || u.startsWith(opt.base);
    const allowedApi = (u, status) => staticHost && status === 404 && /\/api\/(status|events|live|checkins)/.test(u);
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const where = m.location()?.url ?? '';
      if (/status of 404/.test(m.text()) && allowedApi(where, 404)) return;
      this.errors.push(`console error: ${m.text()}${where ? ` (${where})` : ''}`);
    });
    page.on('pageerror', (e) => this.errors.push(`page error: ${e.message}`));
    page.on('response', (r) => {
      if (local(r.url()) && r.status() >= 400 && !allowedApi(r.url(), r.status())) this.errors.push(`HTTP ${r.status()} ${r.url()}`);
    });
    page.on('requestfailed', (r) => {
      const why = r.failure()?.errorText ?? '';
      if (local(r.url()) && !/ERR_ABORTED|NS_BINDING_ABORTED/.test(why)) this.errors.push(`request failed: ${r.url()} ${why}`);
    });
  }

  /** soft check: records the failure (and a screenshot) and carries on */
  check(cond, msg) {
    if (cond) return true;
    this.failures.push(msg);
    if (this.current && this.shots.length < 4) {
      const file = path.join(opt.shots, `${this.project}-${slug(this.name)}-${this.failures.length}.png`);
      this.shots.push(this.current.screenshot({ path: file }).then(() => file, () => null));
    }
    return false;
  }

  eq(actual, expected, msg) {
    const same = JSON.stringify(actual) === JSON.stringify(expected);
    return this.check(same, `${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }

  /** hard check: stops the test */
  must(cond, msg) {
    if (!cond) { this.check(false, msg); throw new Fatal(msg); }
  }

  async close() {
    for (const c of this.contexts) await c.close().catch(() => {});
  }
}

const tests = [];
const test = (name, fn, { live = false } = {}) => tests.push({ name, fn, live });

/* ------------------------------------------------------------------ helpers */

const url = (p = '') => new URL(p, opt.base).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(page, fn, arg, timeout = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout, polling: 100 }); return true; } catch { return false; }
}

/** scroll the whole page once (instant: the site sets scroll-behavior: smooth) so lazy images load and reveals fire */
async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(300, innerHeight * 0.8);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

/** wait until scrollY has not changed for 300 ms (smooth scrolling) */
async function settle(page) {
  await page.evaluate(async () => {
    let last = -1, same = 0;
    for (let i = 0; i < 60 && same < 3; i++) {
      await new Promise((r) => setTimeout(r, 100));
      same = scrollY === last ? same + 1 : 0;
      last = scrollY;
    }
  });
}

const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const text = async (page, sel) => ((await page.locator(sel).first().textContent().catch(() => null)) ?? '').trim();
const attr = (page, sel, name) => page.locator(sel).first().getAttribute(name).catch(() => null);

/** office_monitor.py and mark_zones.py, read as argparse would: flag -> {value, choices, int} */
function readFlags(file) {
  const src = fs.readFileSync(path.join(REPO, file), 'utf8');
  const flags = new Map();
  const chunks = src.split('add_argument(').slice(1);
  for (const raw of chunks) {
    const chunk = raw.split(/\n\s*(?:parser\.|args\s*=|return\b)/)[0];
    const m = /^\s*"(--[a-z-]+)"/.exec(chunk);
    if (!m) continue;
    const choices = /choices=\[([^\]]*)\]/.exec(chunk)?.[1].match(/"([^"]+)"/g)?.map((s) => s.slice(1, -1)) ?? null;
    flags.set(m[1], { value: !/action="store_true"/.test(chunk), choices, int: /type=int\b/.test(chunk) });
  }
  return flags;
}

/** every problem with one command line against the flags its script accepts */
function lintCommand(cmd, monitorFlags, zoneFlags) {
  const words = cmd.trim().split(/\s+/);
  if (words[0] !== 'python') return [`does not start with python: ${cmd}`];
  const script = words[1];
  const flags = script === 'office_monitor.py' ? monitorFlags : script === 'mark_zones.py' ? zoneFlags : null;
  if (!flags) return script === 'serve_dashboard.py' ? [] : [`unknown script ${script}`];
  const problems = [];
  const seen = new Set();
  let positional = 0;
  for (let i = 2; i < words.length; i++) {
    const w = words[i];
    if (!w.startsWith('--')) { positional++; continue; }
    const spec = flags.get(w);
    if (!spec) { problems.push(`${w} is not accepted by ${script}`); continue; }
    if (seen.has(w)) problems.push(`${w} given twice`);
    seen.add(w);
    if (spec.value) {
      const v = words[i + 1];
      if (!v || v.startsWith('--')) { problems.push(`${w} needs a value`); continue; }
      if (spec.choices && !spec.choices.includes(v)) problems.push(`${w} ${v}: not one of ${spec.choices.join('/')}`);
      if (spec.int && !/^\d+$/.test(v)) problems.push(`${w} ${v}: not an integer`);
      i++;
    }
  }
  if (script === 'office_monitor.py' && positional) problems.push(`stray positional argument in ${cmd}`);
  if (script === 'mark_zones.py' && positional !== 2) problems.push(`mark_zones.py needs zones and name, got ${positional} positionals`);
  return problems;
}

/** visible text or controls that stick out of the viewport: the site clips overflow
 * (body overflow-x: hidden, .section overflow: clip), so scrollWidth alone hides it */
function overflowScan() {
  const W = document.documentElement.clientWidth;
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  const name = (el) => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + (el.classList.length ? `.${[...el.classList].join('.')}` : '');
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || (r.right <= W + 1 && r.left >= -1)) continue;
    if (el.closest('[aria-hidden="true"], .sr-only, .skip-link, [hidden], [role="tooltip"]')) continue;
    // a decorative picture (alt="") may bleed off the edge on purpose; content inside a closed
    // <details> is not on screen at all
    if (el.tagName === 'IMG' && el.getAttribute('alt') === '') continue;
    const fold = el.closest('details');
    if (fold && !fold.open && !el.closest('summary')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    let a = el.parentElement, scroller = false, framed = false;
    while (a && a !== document.body) {
      const ox = getComputedStyle(a).overflowX;
      if (ox === 'auto' || ox === 'scroll') { scroller = true; break; }
      // cropped inside a frame that is itself fully on screen: what shows is the frame, not the edge
      if (ox === 'hidden' || ox === 'clip') {
        const fr = a.getBoundingClientRect();
        if (fr.left >= -1 && fr.right <= W + 1) { framed = true; break; }
      }
      a = a.parentElement;
    }
    if (scroller || framed) continue; // a deliberate horizontal scroller (table, code, tab strip) or a cropped picture
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!ownText && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|IMG|TABLE|PRE)$/.test(el.tagName)) continue;
    if (!out.length) el.setAttribute('data-e2e-clipped', ''); // so a failure screenshot can show it
    out.push(`${name(el)} spans x=${Math.round(r.left)}..${Math.round(r.right)} ("${(el.textContent ?? '').trim().slice(0, 40)}")`);
  }
  return { W, sw, clipped: out };
}

/* ================================================================== tests */

test('routes: every route 200, no console or page errors, no failed requests', async (t) => {
  const page = await t.page();
  for (const r of ROUTES) {
    const res = await page.goto(url(r), { waitUntil: 'load' });
    t.eq(res?.status(), 200, `GET /${r}`);
    t.check(/text\/html/.test(res?.headers()['content-type'] ?? ''), `/${r} is served as HTML`);
    t.check((await page.title()).length > 10, `/${r} has a title`);
    t.eq(await page.locator('h1').count(), 1, `/${r} has one h1`);
    await scrollThrough(page);
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await sleep(300);
  }
  for (const f of FILES) {
    const res = await page.request.get(url(f));
    t.eq(res.status(), 200, `GET /${f}`);
    t.check((await res.body()).length > 0, `/${f} is not empty`);
  }
});

test('links: every internal link answers 200 and every #anchor exists on its page', async (t) => {
  const page = await t.page();
  const links = new Map(); // href -> pages it is on
  for (const r of ROUTES.slice(0, 3)) {
    await page.goto(url(r), { waitUntil: 'domcontentloaded' });
    const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.href));
    for (const h of hrefs) if (h.startsWith(new URL(opt.base).origin)) links.set(h, [...(links.get(h) ?? []), `/${r}`]);
  }
  t.check(links.size > 10, `found internal links (${links.size})`);
  const html = new Map();
  for (const [href, from] of links) {
    const u = new URL(href);
    const doc = u.origin + u.pathname + u.search;
    if (!html.has(doc)) {
      const res = await page.request.get(doc);
      html.set(doc, { status: res.status(), body: await res.text() });
    }
    const got = html.get(doc);
    t.eq(got.status, 200, `${doc} (linked from ${[...new Set(from)].join(', ')})`);
    const id = decodeURIComponent(u.hash.slice(1));
    if (id) t.check(new RegExp(`\\sid="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(got.body), `anchor ${href} resolves (linked from ${[...new Set(from)].join(', ')})`);
  }
});

test('nav: anchors land below the header, aria-current, skip link, mobile menu', async (t) => {
  const page = await t.page();
  const mobile = PROJECTS[t.project].mobile;

  // aria-current: only the page's own nav item
  for (const [r, expected] of [['', []], ['get-started/', ['Get started']], ['dashboard/?sample', []]]) {
    await page.goto(url(r), { waitUntil: 'domcontentloaded' });
    const current = await page.$$eval('.nav-links a[aria-current="page"], #menu-panel a[aria-current="page"]', (as) => [...new Set(as.map((a) => a.textContent.trim()))]);
    t.eq(current, expected, `aria-current="page" on /${r}`);
  }
  await page.goto(url('dashboard/'), { waitUntil: 'domcontentloaded' });
  t.eq(await page.$$eval('.nav-links a', (as) => as.map((a) => a.textContent.trim())), ['Overview', 'Get started'], 'dashboard nav items');

  // skip link
  await page.goto(url(''), { waitUntil: 'load' });
  await page.keyboard.press('Tab');
  t.eq(await page.evaluate(() => document.activeElement?.className), 'skip-link', 'first Tab reaches the skip link');
  await page.keyboard.press('Enter');
  t.eq(await page.evaluate(() => document.activeElement?.id), 'main-content', 'skip link moves focus to main');

  // the bar takes the colour of the world under it: light text over the ink hero, ink text over
  // paper (the hero is a "photo" surface, which once turned the bar's text ink on ink)
  const tone = () => page.evaluate(() => {
    const h = document.querySelector('.site-header');
    const c = getComputedStyle(h.querySelector('.nav-links a')).color.match(/[\d.]+/g).map(Number);
    return { surface: h.dataset.surface, lum: (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 };
  });
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(400);
  const overHero = await tone();
  t.check(overHero.surface === 'dark' && overHero.lum > 0.6, `header over the hero: light text on ink (surface ${overHero.surface}, text luminance ${overHero.lum.toFixed(2)})`);
  await page.evaluate(() => scrollTo(0, document.getElementById('log').getBoundingClientRect().top + scrollY + 120));
  await page.waitForTimeout(400);
  const overPaper = await tone();
  t.check(overPaper.surface === 'light' && overPaper.lum < 0.3, `header over paper: ink text (surface ${overPaper.surface}, text luminance ${overPaper.lum.toFixed(2)})`);

  const landing = async (hash) => {
    await settle(page);
    return page.evaluate((h) => {
      const target = document.querySelector(h);
      const head = target?.querySelector('h2') ?? target;
      const header = document.querySelector('.site-header').getBoundingClientRect();
      const menu = document.getElementById('menu-panel');
      const m = menu.hidden ? null : menu.getBoundingClientRect();
      const r = head?.getBoundingClientRect();
      return { hash: location.hash, exists: !!target, top: r?.top, bottom: r?.bottom, header: header.bottom, menuBottom: m?.bottom ?? null, vh: innerHeight };
    }, hash);
  };

  if (!mobile) {
    t.check(await visible(page, '.nav-links'), 'desktop nav links visible');
    t.check(!(await visible(page, '.menu-btn')), 'menu button hidden on desktop');
    for (const label of ['How it works', 'Results', 'Capabilities', 'Privacy']) {
      await page.goto(url(''), { waitUntil: 'load' });
      const a = page.locator('.nav-links a', { hasText: label });
      const hash = new URL(await a.evaluate((el) => el.href)).hash;
      await a.click();
      const l = await landing(hash);
      t.eq(l.hash, hash, `nav "${label}" sets the hash`);
      t.check(l.exists && l.top >= l.header - 1 && l.top < l.vh, `nav "${label}": heading lands below the header (heading top ${Math.round(l.top)}, header bottom ${Math.round(l.header)})`);
    }
    return;
  }

  // mobile: the menu is a disclosure
  await page.goto(url(''), { waitUntil: 'load' });
  t.check(!(await visible(page, '.nav-links')), 'inline nav links hidden on mobile');
  const btn = page.locator('.menu-btn');
  t.check(await btn.isVisible(), 'menu button visible on mobile');
  t.eq(await btn.getAttribute('aria-expanded'), 'false', 'menu starts closed');
  await btn.click();
  t.eq(await btn.getAttribute('aria-expanded'), 'true', 'menu button reports open');
  t.check(await visible(page, '#menu-panel'), 'menu panel shows');
  t.eq(await page.evaluate(() => document.activeElement?.closest('#menu-panel') !== null), true, 'focus moves into the menu');
  t.eq(await page.$$eval('#menu-panel a', (as) => as.map((a) => a.textContent.trim())),
    // in the landing page's own order (2026-12-05: the film is How it works, then Results, then Capabilities)
    ['How it works', 'Results', 'Capabilities', 'Privacy', 'Dashboard', 'Get started', 'Setup check', 'Source on GitHub'], 'menu items');

  // Layout.astro: "Escape and outside clicks close it, focus returns"
  await page.keyboard.press('Escape');
  t.check(await page.locator('#menu-panel').evaluate((p) => p.hidden), 'Escape closes the menu (Layout.astro promises it)');
  t.check(await page.evaluate(() => document.activeElement?.classList.contains('menu-btn')), 'Escape returns focus to the menu button');

  // Tab past the last link closes it
  await page.goto(url(''), { waitUntil: 'load' });
  await btn.click();
  const n = await page.locator('#menu-panel a').count();
  for (let i = 0; i < n; i++) await page.keyboard.press('Tab');
  t.check(await page.locator('#menu-panel').evaluate((p) => p.hidden), 'tabbing out of the menu closes it');

  // an in-page section from the menu: the menu must not stay over it
  for (const label of ['Results', 'Privacy']) {
    await page.goto(url(''), { waitUntil: 'load' });
    await btn.click();
    const a = page.locator('#menu-panel a', { hasText: label });
    const hash = new URL(await a.evaluate((el) => el.href)).hash;
    await a.click();
    const l = await landing(hash);
    t.eq(l.hash, hash, `menu "${label}" sets the hash`);
    t.check(l.menuBottom === null, `menu closes after choosing "${label}" (still open, covering y=0..${Math.round(l.menuBottom ?? 0)})`);
    t.check(l.exists && l.top >= Math.max(l.header, l.menuBottom ?? 0) - 1, `menu "${label}": section heading not covered (heading top ${Math.round(l.top)}, header ${Math.round(l.header)}, menu ${Math.round(l.menuBottom ?? 0)})`);
  }
});

test('overflow: nothing wider than the viewport, nothing clipped', async (t) => {
  const page = await t.page();
  const pages = ['', 'get-started/', 'get-started/#check=files,doors,speed,video', 'dashboard/', 'dashboard/?sample'];
  for (const width of PROJECTS[t.project].overflow) {
    await page.setViewportSize({ width, height: 800 });
    for (const p of pages) {
      await page.goto('about:blank');
      await page.goto(url(p), { waitUntil: 'load' });
      await scrollThrough(page);
      await page.evaluate(() => document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-in')));
      // the dashboard keeps its log, people and timelines behind tabs: check each one, with every
      // table twin open too (tables are the widest things on the page)
      const tabs = p === 'dashboard/?sample' ? ['#tab-log', '#tab-people', '#tab-cams'] : [null];
      if (p === 'dashboard/?sample') for (const b of await page.locator('[data-twin]').all()) await b.click();
      for (const tab of tabs) {
        if (tab) {
          await page.locator(tab).click();
          if (tab === '#tab-cams') for (const b of await page.locator('#cameras-host .camera-head button').all()) await b.click();
        }
        // one-shot arrivals (the hero's stills, printing rows) finish before the scan
        await sleep(p === '' ? 2200 : 700);
        const s = await page.evaluate(overflowScan);
        const where = `${width}px /${p}${tab ? ` ${tab}` : ''}`;
        if (s.clipped.length) await page.locator('[data-e2e-clipped]').first().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        t.check(s.sw <= s.W, `${where}: page scrolls sideways (scrollWidth ${s.sw} > ${s.W})`);
        t.check(s.clipped.length === 0, `${where}: content cut off at the viewport edge:\n          ${s.clipped.slice(0, 6).join('\n          ')}`);
      }
    }
  }
});

test('hero: the first screen holds one button and the live view; every act of the film keeps its picture outside it', async (t) => {
  const page = await t.page();
  await page.goto(url(''), { waitUntil: 'load' });
  await sleep(1500);
  const first = await page.evaluate(() => ({
    cta: document.querySelector('.live__ctas .btn').getBoundingClientRect().bottom,
    // the hero is the product working (2026-12-05): its stage starts in the first screen
    stage: document.querySelector('.live--hero [data-frame]').getBoundingClientRect().top,
    vh: innerHeight,
    h1: document.querySelector('#hero-title').textContent.replace(/\s+/g, ' ').trim(),
  }));
  t.check(first.cta <= first.vh, `the main button is in the first screen (its bottom at ${Math.round(first.cta)} of ${first.vh})`);
  t.check(first.stage < first.vh * 0.75, `the live view starts in the first screen (its top at ${Math.round(first.stage)} of ${first.vh})`);
  t.eq(first.h1, 'It writes down what happened, not what it saw.', 'the headline reads as one sentence, spaces included');
  // one button per screen: at the top the header's sample button steps aside for the hero's
  const twin = await page.evaluate(() => getComputedStyle(document.querySelector('.nav-cta')).visibility);
  t.eq(twin, 'hidden', "the header's sample button steps aside while the hero's is on screen");

  if (!PROJECTS[t.project].mobile) {
    // wide screens with motion: the pinned film (How it works, two acts, right after the hero) plays only while the reader is inside it;
    // above it and after it the stills stand in, so a full-page capture keeps every act's picture
    // (the pinned stage is only rastered inside the viewport)
    const state = () => page.evaluate(() => {
      const vis = (s) => getComputedStyle(document.querySelector(s)).visibility;
      return { live: document.querySelector('.hs').classList.contains('is-live'), stage: vis('.hs__stage'), act1: vis('.hs__panel--1'), act2: vis('.hs__act--2 .hs__panel') };
    });
    let s = await state();
    t.check(!s.live && s.stage === 'hidden' && s.act1 === 'visible' && s.act2 === 'visible', `at the top the stills stand in (${JSON.stringify(s)})`);
    await page.evaluate(() => { const a = document.querySelector('.hs__act--2'); scrollTo(0, a.getBoundingClientRect().top + scrollY + a.offsetHeight / 2 - innerHeight / 2); });
    await sleep(500);
    s = await state();
    t.check(s.live && s.stage === 'visible' && s.act1 === 'hidden' && s.act2 === 'hidden', `inside the film the pinned stage plays (${JSON.stringify(s)})`);
    await page.evaluate(() => scrollTo(0, document.getElementById('log').getBoundingClientRect().top + scrollY + 200));
    await sleep(500);
    s = await state();
    t.check(!s.live && s.stage === 'hidden' && s.act2 === 'visible', `after the film the stills stand in again (${JSON.stringify(s)})`);
  }
});

test('capabilities: seven in one place, each with its row, its honest status and its limits', async (t) => {
  const page = await t.page();
  await page.goto(url(''), { waitUntil: 'load' });
  const tour = page.locator('[data-tour]');
  await page.locator('#capabilities').scrollIntoViewIfNeeded();
  const steps = await page.$$eval('.tour__step', (ls) => ls.map((l) => ({ id: l.dataset.step, title: l.querySelector('h3')?.textContent.trim() ?? '', text: l.textContent.replace(/\s+/g, ' ') })));
  t.eq(steps.length, 7, `seven capabilities (${steps.map((x) => x.id).join(', ')})`);
  t.check(steps.some((x) => x.id === 'conversations'), 'conversations are one of them (logged by default since b7640e8)');
  t.check(steps.every((x) => x.title), 'every capability has a title');
  t.check(!/not tested yet/i.test(steps[0].text), `the tour opens on a tested capability (first: ${steps[0].id})`);
  t.eq(await page.locator('.tour__step details.cap__more').count(), 7, 'each capability keeps its limits behind a disclosure');
  const more = page.locator('.tour__step details.cap__more').first();
  await more.locator('summary').click();
  t.check(await more.evaluate((d) => d.open), 'a capability\'s limits open on click');
  if (!PROJECTS[t.project].mobile) {
    // wide screens: pointing at a caption's printed row puts its scene on the drawn room
    for (const target of ['computer-work', 'conversations']) {
      // scrolling picks the scene by position, so let the scroll settle before pointing
      await page.locator(`.tour__step[data-step="${target}"]`).scrollIntoViewIfNeeded();
      await sleep(500);
      await page.locator(`.tour__step[data-step="${target}"] [data-row]`).hover();
      t.check(await waitFor(page, (id) => document.querySelector('[data-tour]').dataset.scene === id, target, 3000),
        `pointing at "${target}" shows its scene (scene "${await tour.getAttribute('data-scene')}")`);
    }
  }
});

test('results: the printed totals give each figure its catch and its source, the method opens', async (t) => {
  const page = await t.page();
  await page.goto(url(''), { waitUntil: 'load' });
  await page.locator('#results').scrollIntoViewIfNeeded();
  const rows = await page.$$eval('#results .totals__row', (rs) => rs.map((r) => ({
    what: r.querySelector('.totals__what')?.textContent.trim() ?? '',
    fig: r.querySelector('.totals__fig')?.textContent.trim() ?? '',
    caught: (r.querySelector('.totals__catch')?.textContent.trim() ?? '').length > 0,
    source: !!r.querySelector('.totals__src'),
  })));
  t.check(rows.length >= 4, `the totals list the measured figures (${rows.length})`);
  t.check(rows.every((r) => r.what && r.fig), 'every row names what was measured and shows its figure');
  t.check(rows.every((r) => r.caught), 'every figure carries its catch');
  t.check(rows.every((r) => r.source), 'every figure names its source');
  const method = page.locator('#results details.method');
  await method.locator('summary').click();
  t.check(await method.evaluate((d) => d.open), 'the method opens');
  t.check(/non-commercial/i.test(await method.textContent()), 'the method states MM-Office is non-commercial');
});

test('setup check: four answers, command in stage 3, hash persistence, every path valid', async (t) => {
  const monitorFlags = readFlags('office_monitor.py');
  const zoneFlags = readFlags('mark_zones.py');
  t.must(monitorFlags.has('--zones') && monitorFlags.has('--show'), 'read the flags of office_monitor.py');
  const page = await t.page();
  await page.goto(url('get-started/'), { waitUntil: 'load' });
  await page.locator('#check').scrollIntoViewIfNeeded();
  const current = () => page.$$eval('.qcard', (cs) => cs.map((c, i) => [i, c.getBoundingClientRect().height > 0]).filter(([, v]) => v).map(([i]) => i));
  t.eq(await current(), [0], 'only question 1 shows');
  t.check(await page.locator('#result').evaluate((r) => r.hidden), 'result hidden before answering');

  // Next without an answer
  await page.locator('.qcard.is-current [data-next]').click();
  t.check(await visible(page, '#err-source'), 'unanswered question shows its error');
  t.eq(await current(), [0], 'still on question 1');
  t.check((await text(page, '#check-announce')).includes('Pick one answer'), 'the error is announced');

  const pick = (q, v) => page.locator(`#q-${q} label.opt:has(input[value="${v}"])`).click();
  await pick('source', 'webcam');
  await page.locator('.qcard.is-current [data-next]').click();
  t.eq(await current(), [1], 'question 2 after Next');
  t.check(!(await visible(page, '#err-source')), 'error clears once answered');
  t.check((await text(page, '#check-announce')).startsWith('Question 2 of 4'), 'question 2 is announced');
  // keyboard: focus is on the first option; arrows choose within the group
  t.eq(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'goal', 'focus moves to question 2');
  await page.keyboard.press('ArrowDown');
  t.eq(await page.evaluate(() => document.querySelector('input[name="goal"]:checked')?.value), 'doors', 'ArrowDown chooses the second answer');
  await page.locator('.qcard.is-current [data-next]').focus();
  await page.keyboard.press('Enter');
  t.eq(await current(), [2], 'question 3 after Enter on Next');
  await page.locator('.qcard.is-current [data-back]').click();
  t.eq(await current(), [1], 'Back returns to question 2');
  t.eq(await page.evaluate(() => document.querySelector('input[name="goal"]:checked')?.value), 'doors', 'Back keeps the answer');
  await page.locator('.qcard.is-current [data-next]').click();
  await pick('tradeoff', 'precision');
  await page.locator('.qcard.is-current [data-next]').click();
  await pick('display', 'show-blur');
  await page.locator('.qcard.is-current [data-next]').click();

  const result = async () => page.evaluate(() => ({
    shown: !document.getElementById('result').hidden,
    formHidden: document.getElementById('check-form').hidden,
    lines: [...document.querySelectorAll('#result-cmd > span:not(.c)')].map((s) => s.textContent.replace(/^\$ /, '').trim()),
    flags: [...document.querySelectorAll('#result-flags dt')].map((d) => d.textContent.trim()),
    reasons: [...document.querySelectorAll('#result-flags dd')].map((d) => d.textContent.trim()),
    announce: document.getElementById('check-announce').textContent,
    hash: location.hash,
    stage3: [...document.querySelectorAll('#stage-3 .from-check > span:not(.c)')].map((s) => s.textContent.replace(/^\$ /, '').trim()),
    copy: document.querySelector('#stage-3 [data-copy]')?.dataset.copy ?? '',
    focused: document.activeElement?.id,
  }));
  const A = await result();
  t.check(A.shown && A.formHidden, 'result replaces the questions');
  t.eq(A.focused, 'result', 'focus moves to the result');
  const runA = A.lines.find((l) => l.startsWith('python office_monitor.py')) ?? '';
  t.eq(runA, 'python office_monitor.py --zones config/zones.yaml --show --blur-faces', 'command for webcam / doors / precision / show-blur');
  t.check(A.lines[0] === 'python mark_zones.py config/zones.yaml camera0 --camera 0', `door answer adds the mark_zones step (got ${A.lines[0]})`);
  t.eq(A.flags.length, A.reasons.length, 'every flag has a reason');
  t.check(A.reasons.every((r) => r.length > 20), 'reasons are sentences');
  for (const l of A.lines) for (const p of lintCommand(l, monitorFlags, zoneFlags)) t.check(false, `result command: ${p}`);
  t.check(A.announce.startsWith('Your command is ready:') && A.announce.includes(runA), `the command is announced (got "${A.announce}")`);
  t.eq(A.hash, '#check=webcam,doors,precision,show-blur', 'answers are kept in the URL hash');
  t.eq(A.stage3, A.lines.filter((l) => !l.startsWith('python serve_dashboard')), 'stage 3 starts with the commands from the check');
  t.check(A.copy.startsWith(A.stage3.join('\n')), 'stage 3 Copy includes the commands from the check');

  // reload: the hash restores the answers and the result
  await page.reload({ waitUntil: 'load' });
  const B = await result();
  t.check(B.shown, 'after reload the result shows without answering again');
  t.eq(B.lines, A.lines, 'after reload the same command');
  t.eq(B.stage3, A.stage3, 'after reload stage 3 has the command again');
  t.eq(await page.evaluate(() => ['source', 'goal', 'tradeoff', 'display'].map((n) => document.querySelector(`input[name="${n}"]:checked`)?.value)),
    ['webcam', 'doors', 'precision', 'show-blur'], 'after reload the answers are checked');
  t.check(await waitFor(page, () => { const r = document.getElementById('check').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, null, 3000), 'after reload the check is scrolled into view');

  // Edit answers
  await page.locator('#restart').click();
  t.eq(await current(), [0], 'Edit answers goes back to question 1');
  t.check(await page.locator('#result').evaluate((r) => r.hidden), 'Edit answers hides the result');
  t.eq(await page.evaluate(() => document.querySelector('input[name="source"]:checked')?.value), 'webcam', 'Edit answers keeps the answers');

  // a shared link with another answer set
  await page.goto('about:blank');
  await page.goto(url('get-started/#check=lowres,phones,precision,video'), { waitUntil: 'load' });
  const C = await result();
  t.eq(C.lines.find((l) => l.startsWith('python office_monitor.py')), 'python office_monitor.py --video videos/ --objects person --hands --save-video --blur-faces', 'command from a shared #check link');
  t.eq(C.stage3[0], C.lines[0], 'stage 3 updated from a shared link');

  // a broken hash falls back to question 1
  await page.goto('about:blank');
  await page.goto(url('get-started/#check=webcam,nonsense,unsure,log'), { waitUntil: 'load' });
  t.eq(await current(), [0], 'an invalid #check hash starts at question 1');
  t.check(await page.locator('#result').evaluate((r) => r.hidden), 'an invalid #check hash shows no result');

  // all 256 answer paths through the real UI code, in one go
  await page.goto('about:blank');
  await page.goto(url('get-started/'), { waitUntil: 'load' });
  const all = await page.evaluate(() => {
    const ids = ['source', 'goal', 'tradeoff', 'display'];
    const values = ids.map((id) => [...document.querySelectorAll(`input[name="${id}"]`)].map((i) => i.value));
    const out = [];
    for (const s of values[0]) for (const g of values[1]) for (const d of values[2]) for (const k of values[3]) {
      const answer = [s, g, d, k];
      if (!document.getElementById('result').hidden) document.getElementById('restart').click();
      answer.forEach((v, i) => {
        document.querySelector(`input[name="${ids[i]}"][value="${v}"]`).checked = true;
        document.querySelector('.qcard.is-current [data-next]').click();
      });
      out.push({
        answer: answer.join(','),
        shown: !document.getElementById('result').hidden,
        lines: [...document.querySelectorAll('#result-cmd > span:not(.c)')].map((x) => x.textContent.replace(/^\$ /, '').trim()),
        stage3: [...document.querySelectorAll('#stage-3 .from-check > span:not(.c)')].map((x) => x.textContent.replace(/^\$ /, '').trim()),
        announce: document.getElementById('check-announce').textContent,
        hash: location.hash,
      });
    }
    return out;
  });
  t.eq(all.length, 256, 'answer paths walked');
  const bad = [];
  for (const r of all) {
    const run = r.lines.find((l) => l.startsWith('python office_monitor.py'));
    const problems = [
      ...(!r.shown ? ['no result'] : []),
      ...(!run ? ['no office_monitor.py line'] : []),
      ...r.lines.flatMap((l) => lintCommand(l, monitorFlags, zoneFlags)),
      ...(run && !r.announce.includes(run) ? ['command not announced'] : []),
      ...(r.hash !== `#check=${r.answer}` ? [`hash ${r.hash}`] : []),
      ...(JSON.stringify(r.stage3) !== JSON.stringify(r.lines.filter((l) => !l.startsWith('python serve_dashboard'))) ? ['stage 3 differs'] : []),
    ];
    if (problems.length) bad.push(`${r.answer}: ${problems.join('; ')}`);
  }
  t.check(bad.length === 0, `answer paths with problems (${bad.length}):\n          ${bad.slice(0, 8).join('\n          ')}`);
});

/* ------------------------------------------------------------------ dashboard, sample data */

async function openSample(t, query = '') {
  const page = await t.page();
  await page.goto(url(`dashboard/?sample${query}`), { waitUntil: 'load' });
  t.must(await waitFor(page, () => !document.getElementById('board').hidden && document.querySelectorAll('#log tbody tr').length > 0), 'sample data renders the board');
  return page;
}

test('dashboard ?sample: origin, summary sentence, five key figures, every block', async (t) => {
  const page = await openSample(t);
  t.eq(await attr(page, '#origin', 'data-origin'), 'sample', 'origin badge');
  t.eq(await text(page, '#origin-text'), 'Sample data', 'origin text');
  t.check(await visible(page, '#sample-note'), 'sample note shows');
  t.check(!(await visible(page, '#empty')), 'empty state hidden');
  const insight = await text(page, '#insight');
  t.check(/^Busiest on sample-cam-[AB] (at \d+:\d\d|\d+:\d\d into the run), with \d+ people in view\. Half the visits lasted \d+(\.\d)? (s|min|h) or longer(, and \d+% of the time in view was marked as [a-z ]+)?\.$/.test(insight), `summary sentence (got "${insight}")`);
  const tiles = await page.$$eval('#tiles .kpi', (ks) => ks.map((k) => [k.querySelector('.kpi__label')?.textContent.trim(), k.querySelector('.kpi__value')?.textContent.trim()]));
  t.eq(tiles.length, 5, 'five key-figure cards');
  t.eq(tiles.map((x) => x[0]), ['Visits', 'Busiest moment', 'Typical visit', 'At a computer', 'On the phone'], 'key-figure labels');
  t.check(tiles.every((x) => x[1] && x[1] !== '–'), `every key figure has a value (${tiles.map((x) => x[1]).join(', ')})`);
  t.check(await page.locator('#trend-chart svg').count() === 1, 'trend chart drawn');
  t.check(await page.locator('#flow-chart svg').count() === 1, 'entries/exits chart drawn');
  t.check(await page.locator('#feed li').count() > 0, 'moments feed has items');
  t.eq(await text(page, '#feed-title'), 'Moments', 'feed title (not live)');
  t.check(await page.locator('#split-posture .split-part').count() > 0 && await page.locator('#split-activity .split-part').count() > 0, 'time split bars drawn');
  t.check(await page.locator('#stays-chart svg').count() === 1, 'time-in-view chart drawn');
  t.check(await visible(page, '#sources'), 'Cameras compared shows for two cameras');
  t.eq(await page.locator('#sources-table tbody tr').count(), 2, 'Cameras compared rows');
  t.eq(await page.locator('#cameras-host .camera').count(), 2, 'one timeline card per camera');
  t.check(await page.locator('#cameras-host .camera svg').count() >= 2, 'camera timelines drawn');
  t.check(await page.locator('#people tbody tr').count() > 0, 'People table filled');
  t.check(/^\d+ events$/.test(await text(page, '#log-count')), 'event log count');
  t.check((await text(page, '#announce')).startsWith('Loaded the simulated sample'), 'loading is announced');
});

test('dashboard ?sample: the simulated live view, the door check-ins and conversations', async (t) => {
  const page = await openSample(t);
  t.check(await visible(page, '#now'), 'Right now shows for the sample');
  t.eq(await attr(page, '#now', 'data-state'), 'sample', 'the live view says sample');
  t.eq(await text(page, '#now-chip'), 'Simulated', 'the stage is labelled simulated');
  t.check((await text(page, '#now-meta')).includes('simulated sample, not a recording'), 'the live view says it is not a recording');
  const inView = Number(await text(page, '#now-in'));
  t.check(inView >= 4, `people in view counted (got ${inView})`);
  t.check(await page.locator('#now-people li').count() >= inView, 'one row per person in view');
  await page.locator('#now').scrollIntoViewIfNeeded();
  t.check(await waitFor(page, () => {
    const c = document.getElementById('now-canvas');
    if (!c.width) return false;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4 * 9) if (d[i] + d[i + 1] + d[i + 2] > 300) bright++;
    return bright > 40;
  }, null, 4000), 'stick figures are drawn on the stage');
  t.check((await text(page, '#now-stats')).includes('In conversation'), 'the live counts include conversations');
  t.check(await page.locator('#nav-now').evaluate((li) => !li.hidden), 'the section bar links to Right now');

  t.check(await visible(page, '#door'), 'Door check-in shows for the sample');
  t.check((await text(page, '#door-sub')).startsWith('Simulated sample'), 'the door panel says simulated');
  t.eq(await page.locator('#door-chart .door-row').count(), 7, 'door timeline: six people and the unknown-visitor row');
  t.eq(await page.locator('#door-stats .door-stat').count(), 4, 'door: four figures');
  await page.locator('[data-twin="door"]').click();
  t.check(await visible(page, '#door-table'), 'door Table view shows the table');
  t.eq(await page.locator('#door-table tbody tr').count(), 6, 'door table: one row per person');

  t.check(await page.locator('#split-talk .split-part').count() > 0, 'time split has a conversation bar');
  await page.locator('#log-kinds [data-kind="conversation"]').click();
  await waitFor(page, () => [...document.querySelectorAll('#log tbody tr td:nth-child(4)')].every((td) => td.textContent.trim() === 'conversation'), null, 3000);
  const kinds = await page.$$eval('#log tbody tr td:nth-child(4)', (tds) => tds.map((td) => td.textContent.trim()));
  t.check(kinds.length > 0 && kinds.every((k) => k === 'conversation'), `the Conversations chip filters the log (${kinds.length} rows: ${[...new Set(kinds)].join(', ')})`);
  t.check(await page.locator('#cameras-host .talk-seg').count() > 0, 'timelines draw conversations');
});

test('dashboard ?sample: metric switch changes the chart title and ?metric=', async (t) => {
  const page = await openSample(t);
  for (const [key, name] of [['sitting', METRICS.sitting], ['working', METRICS.working], ['phone', METRICS.phone], ['talking', METRICS.talking], ['inview', METRICS.inview]]) {
    await page.locator(`#metric-tabs button[data-metric="${key}"]`).click();
    t.check(await waitFor(page, (n) => document.getElementById('trend-title').textContent === n, name, 3000), `metric ${key}: title "${name}" (got "${await text(page, '#trend-title')}")`);
    t.eq(new URL(page.url()).searchParams.get('metric'), key === 'inview' ? null : key, `metric ${key}: URL ?metric=`);
    t.check(new URL(page.url()).searchParams.has('sample'), `metric ${key}: URL keeps ?sample`);
    t.eq(await page.$$eval('#metric-tabs button[aria-pressed="true"]', (bs) => bs.map((b) => b.dataset.metric)), [key], `metric ${key}: aria-pressed`);
    t.check(((await attr(page, '#trend-chart svg', 'aria-label')) ?? '').startsWith(name), `metric ${key}: chart label`);
  }
  // a shared link restores the metric
  await page.goto('about:blank');
  await page.goto(url('dashboard/?sample&metric=phone'), { waitUntil: 'load' });
  t.check(await waitFor(page, () => document.getElementById('trend-title').textContent === 'People on the phone', null, 4000), 'a ?metric=phone link opens on that metric');
  t.eq(await attr(page, '#metric-tabs button[data-metric="phone"]', 'aria-pressed'), 'true', '?metric=phone presses its button');
  // the chart's camera picker
  if (await visible(page, '#trend-cam')) {
    await page.selectOption('#trend-cam', 'sample-cam-B');
    t.check(await waitFor(page, () => document.getElementById('trend-sub').textContent.startsWith('sample-cam-B'), null, 3000), 'chart camera picker switches the chart');
  }
});

test('dashboard ?sample: Table view twins toggle', async (t) => {
  const page = await openSample(t);
  const state = (id) => page.evaluate((i) => {
    const host = document.getElementById(i);
    return { pressed: host.querySelector('[data-twin]').getAttribute('aria-pressed'), table: !host.querySelector('.twin-table').hidden, chart: !host.querySelector('.twin-chart').hidden, rows: host.querySelectorAll('.twin-table tbody tr').length };
  }, id);
  for (const id of ['trend', 'split', 'stays']) {
    const btn = page.locator(`[data-twin="${id}"]`);
    t.eq(await btn.textContent(), 'Table view', `${id}: toggle label is fixed`);
    await btn.click();
    let s = await state(id);
    t.eq([s.pressed, s.table, s.chart], ['true', true, false], `${id}: Table view shows the table instead of the chart`);
    t.check(s.rows > 0, `${id}: table has rows (${s.rows})`);
    if (id === 'trend') t.check(await page.locator('#metric-tabs').evaluate((m) => m.hidden), 'trend: metric switch hidden while the table shows every metric');
    await btn.click();
    s = await state(id);
    t.eq([s.pressed, s.table, s.chart], ['false', false, true], `${id}: second click brings the chart back`);
  }
  t.eq(await page.locator('#trend-table thead th').count(), 2 + Object.keys(METRICS).length + 2, 'trend table: From, To, every metric, entries, exits');
  // toggling another panel must not bring the trend's metric switch back
  await page.locator('[data-twin="trend"]').click();
  await page.locator('[data-twin="split"]').click();
  await page.locator('#trend').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  t.check(await page.locator('#metric-tabs').evaluate((m) => m.hidden), 'metric switch stays hidden while the trend shows its table after another panel toggles (dashboard.ts:1207)');
  await page.locator('[data-twin="split"]').click();
  await page.locator('[data-twin="trend"]').click();
  // per-camera timeline cards (behind the Timelines tab)
  await page.locator('#tab-cams').click();
  const card = page.locator('#cameras-host .camera').first();
  const toggle = card.locator('.camera-head button');
  await toggle.click();
  t.eq(await toggle.getAttribute('aria-pressed'), 'true', 'camera card: Table view pressed');
  t.check(await card.locator('.table-wrap').isVisible() && !(await card.locator('.camera-chart').isVisible()), 'camera card: table replaces the timeline');
  t.check(await card.locator('.table-wrap tbody tr').count() > 0, 'camera card: table has rows');
  await toggle.click();
  t.check(await card.locator('.camera-chart').isVisible(), 'camera card: second click brings the timeline back');
});

test('dashboard ?sample: camera filter from the Cameras compared table', async (t) => {
  const page = await openSample(t);
  const cams = await page.$$eval('#sources-table tbody th button', (bs) => bs.map((b) => b.textContent.trim()));
  t.eq(cams, ['sample-cam-A', 'sample-cam-B'], 'Cameras compared lists both cameras as buttons');
  await page.locator('#sources-table tbody th button', { hasText: 'sample-cam-B' }).click();
  t.check(await waitFor(page, () => document.getElementById('f-source').value === 'sample-cam-B', null, 3000), 'camera filter set to sample-cam-B');
  t.eq(new URL(page.url()).searchParams.get('camera'), 'sample-cam-B', 'URL ?camera=');
  t.eq(await page.evaluate(() => document.activeElement?.id), 'f-source', 'focus moves to the camera filter');
  t.check(!(await visible(page, '#sources')), 'Cameras compared hides when one camera is picked');
  t.eq(await page.$$eval('#cameras-host .camera h3', (hs) => hs.map((h) => h.textContent)), ['sample-cam-B'], 'only that camera\'s timeline');
  const logCams = await page.$$eval('#log tbody tr', (rs) => [...new Set(rs.map((r) => r.children[1].textContent))]);
  t.eq(logCams, ['sample-cam-B'], 'event log filtered to the camera');
  const peopleCams = await page.$$eval('#people tbody tr', (rs) => [...new Set(rs.map((r) => r.children[1].textContent))]);
  t.eq(peopleCams, ['sample-cam-B'], 'People table filtered to the camera');
  t.check((await text(page, '#tiles .kpi--hero .kpi__sub')).startsWith('1 camera'), 'key figures cover one camera');
  t.check(!(await text(page, '#insight')).includes(' on sample-cam'), 'summary drops the camera name for one camera');
  await page.selectOption('#f-source', '__all');
  t.check(await waitFor(page, () => !document.getElementById('sources').hidden, null, 3000), 'All cameras brings Cameras compared back');
  t.eq(new URL(page.url()).searchParams.get('camera'), null, 'URL drops ?camera=');
  // shared link
  await page.goto('about:blank');
  await page.goto(url('dashboard/?sample&camera=sample-cam-A'), { waitUntil: 'load' });
  t.check(await waitFor(page, () => document.getElementById('f-source').value === 'sample-cam-A', null, 4000), 'a ?camera= link opens filtered');
});

test('dashboard ?sample: event log search, kind chips, show more', async (t) => {
  const page = await openSample(t);
  const count = async () => Number((await text(page, '#log-count')).replace(/\D/g, ''));
  const rows = () => page.$$eval('#log tbody tr', (rs) => rs.map((r) => ({ person: r.children[2].textContent, kind: r.children[3].textContent, event: r.children[4].textContent })));
  const total = await count();
  const PAGE = 25;
  t.check(total > PAGE, `sample log has more than one page (${total})`);
  t.eq((await rows()).length, PAGE, `first page shows ${PAGE} rows`);
  t.check(await visible(page, '#log-more'), 'Show more button');
  await page.locator('#log-more').click();
  t.check(await waitFor(page, (n) => document.querySelectorAll('#log tbody tr').length === n, Math.min(total, 2 * PAGE), 3000), 'Show more shows the next page');
  t.check(await waitFor(page, (n) => document.activeElement?.matches(`#log tbody tr:nth-child(${n})`), PAGE + 1, 2000), 'focus moves to the first new row');

  const search = page.locator('#log-search');
  // the search is debounced (250 ms) and renders in a frame: wait it out, then for a stable count
  const stable = async () => {
    let last = null;
    for (let i = 0; i < 20; i++) {
      const now = await text(page, '#log-count');
      if (now === last) return;
      last = now;
      await sleep(120);
    }
  };
  const searchFor = async (q) => { await search.fill(q); await sleep(400); await stable(); };
  await searchFor('P3');
  let r = await rows();
  t.check(r.length > 0 && r.every((x) => x.person === 'P3'), `search "P3": only P3 rows (${r.length}, people ${[...new Set(r.map((x) => x.person))].join(',')})`);
  t.check((await text(page, '#announce')).endsWith('match'), 'search result count is announced');
  await searchFor('sit down');
  r = await rows();
  // the search reads the raw label ("sit down"); the log shows it as "Sat down"
  t.check(r.length > 0 && r.every((x) => x.kind === 'moment' && /^sat down$/i.test(x.event)), `search "sit down": only sit-down moments (${r.length}; ${[...new Set(r.map((x) => x.event))].join(',')})`);
  await searchFor('zzz-no-such-event');
  t.eq(await count(), 0, 'search with no match: 0 events');
  t.check(await visible(page, '#log-empty'), 'search with no match: empty note');
  await searchFor('');
  t.eq(await count(), total, 'clearing the search restores the log');

  const kinds = { moments: ['moment'], posture: ['posture'], activity: ['activity'], presence: ['arrived', 'left'], conversation: ['conversation'] };
  let sum = 0;
  for (const [chip, allowed] of Object.entries(kinds)) {
    await page.locator(`#log-kinds button[data-kind="${chip}"]`).click();
    await waitFor(page, (c) => document.querySelector(`#log-kinds button[data-kind="${c}"]`).getAttribute('aria-pressed') === 'true', chip, 2000);
    await sleep(100);
    await stable();
    const n = await count();
    sum += n;
    r = await rows();
    t.check(n > 0 && r.every((x) => allowed.includes(x.kind)), `chip ${chip}: only ${allowed.join('/')} rows (${n}; kinds ${[...new Set(r.map((x) => x.kind))].join(',')})`);
    t.eq(await page.$$eval('#log-kinds button[aria-pressed="true"]', (bs) => bs.map((b) => b.dataset.kind)), [chip], `chip ${chip}: aria-pressed`);
    t.eq(await text(page, '#announce'), await text(page, '#log-count'), `chip ${chip}: count announced`);
  }
  t.eq(sum, total, 'the five kinds add up to All');
  // chip and search together
  await page.locator('#log-kinds button[data-kind="moments"]').click();
  await stable();
  await searchFor('P3');
  r = await rows();
  t.check(r.every((x) => x.person === 'P3' && x.kind === 'moment'), 'chip and search combine');
  await page.locator('#log-kinds button[data-kind="all"]').click();
  await stable();
  await searchFor('');
  t.eq(await count(), total, 'All with an empty search shows every event');
});

test('dashboard ?sample: People table sorts by column', async (t) => {
  const page = await openSample(t);
  await page.locator('#tab-people').click();
  const secs = (s) => { const m = /^([\d.]+) (s|min|h)$/.exec(s.trim()); return m ? Number(m[1]) * { s: 1, min: 60, h: 3600 }[m[2]] : 0; };
  const sorted = (xs, dir, cmp = (a, b) => a - b) => xs.every((x, i) => i === 0 || dir * cmp(xs[i - 1], x) <= 0);
  const col = (i) => page.$$eval('#people tbody tr', (rs, k) => rs.map((r) => r.children[k].textContent.trim()), i);
  const ariaSort = () => page.$$eval('#people th[data-sort]', (ths) => Object.fromEntries(ths.filter((th) => th.getAttribute('aria-sort') !== 'none').map((th) => [th.dataset.sort, th.getAttribute('aria-sort')])));
  const clickSort = async (key) => {
    const before = await ariaSort();
    await page.locator(`#people th[data-sort="${key}"] button`).click();
    await waitFor(page, (b) => JSON.stringify(Object.fromEntries([...document.querySelectorAll('#people th[data-sort]')].filter((th) => th.getAttribute('aria-sort') !== 'none').map((th) => [th.dataset.sort, th.getAttribute('aria-sort')]))) !== b, JSON.stringify(before), 2000);
  };
  t.eq(await ariaSort(), { start: 'ascending' }, 'default sort: In view, ascending');
  const starts = (await col(2)).map((s) => s.split(' – ')[0].split(':').reduce((a, b) => a * 60 + Number(b), 0));
  t.check(sorted(starts, 1), 'default rows ordered by when they came into view');

  await clickSort('inview');
  t.eq(await ariaSort(), { inview: 'descending' }, 'Time in view: first click sorts descending');
  t.check(sorted((await col(3)).map(secs), -1), `Time in view descending (${(await col(3)).join(', ')})`);
  await clickSort('inview');
  t.eq(await ariaSort(), { inview: 'ascending' }, 'Time in view: second click sorts ascending');
  t.check(sorted((await col(3)).map(secs), 1), 'Time in view ascending');

  await clickSort('person');
  t.eq(await ariaSort(), { person: 'ascending' }, 'Person sorts ascending first');
  t.check(sorted((await col(0)).map((p) => Number(p.slice(1))), 1), 'rows ordered by person number');

  await clickSort('moments');
  t.eq(await ariaSort(), { moments: 'descending' }, 'Moments sorts descending first');
  t.check(sorted((await col(12)).map(Number), -1), 'rows ordered by moments, most first');

  await clickSort('source');
  t.check(sorted(await col(1), 1, (a, b) => a.localeCompare(b)), 'rows ordered by camera');
});

/* ------------------------------------------------------------------ dashboard, live */

const SESSION = '20261113-101500';
const STAGES = {
  1: [
    ['camera0', 1, 'appeared', 'edge', 2.0, 2.0], ['camera0', 1, 'change', 'enter', 2.0, 2.0],
    ['camera0', 1, 'posture', 'walking', 2.0, 8.0], ['camera0', 1, 'change', 'sit down', 8.3, 8.3],
    ['camera0', 2, 'appeared', 'inside', 0.5, 0.5], ['camera0', 2, 'posture', 'sitting', 0.5, 60.0],
    ['camera0', 2, 'activity', 'working', 1.0, 58.0],
  ],
  2: [
    ['camera0', 1, 'posture', 'sitting', 8.3, 95.0], ['camera0', 1, 'activity', 'on_call', 20.0, 61.0],
    ['camera0', 3, 'appeared', 'edge', 70.0, 70.0], ['camera0', 3, 'change', 'enter', 70.0, 70.0],
    ['camera0', 3, 'posture', 'walking', 70.0, 80.0], ['camera0', 3, 'left', 'edge', 80.5, 80.5],
    ['camera0', 3, 'change', 'exit', 80.5, 80.5],
  ],
  3: [['camera0', 4, 'appeared', 'edge', 100.0, 100.0], ['camera0', 4, 'change', 'enter', 100.0, 100.0]],
};
// the monitor's own writer: office.events.EventStore, as office_monitor.py uses it
const WRITER = `
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from office.events import Event, EventStore
store = EventStore(Path(sys.argv[2]), session=sys.argv[3])
store.write([Event(*row) for row in json.load(sys.stdin)])
store.close()
`;

function eventPython() {
  const candidates = [process.env.E2E_PYTHON, path.join(REPO, '.venv', 'bin', 'python'), 'python3'].filter(Boolean);
  for (const py of candidates) {
    const r = spawnSync(py, ['-c', 'import sys; sys.path.insert(0, sys.argv[1]); import office.events', REPO], { cwd: REPO, encoding: 'utf8' });
    if (r.status === 0) return py;
  }
  return null;
}

function writeRows(py, runs, rows) {
  const r = spawnSync(py, ['-c', WRITER, REPO, runs, SESSION], { cwd: REPO, input: JSON.stringify(rows), encoding: 'utf8' });
  if (r.status !== 0) throw new Fatal(`EventStore write failed: ${r.stderr}`);
}

async function freePort(from) {
  for (let p = from; p < from + 100; p++) {
    const ok = await new Promise((res) => {
      const s = net.createServer();
      s.once('error', () => res(false));
      s.listen(p, '127.0.0.1', () => s.close(() => res(true)));
    });
    if (ok) return p;
  }
  throw new Fatal('no free port');
}

async function startServer(runs, checkins = path.join(runs, 'no-checkins'), extra = []) {
  const port = await freePort(8766);
  const child = spawn('python3', ['serve_dashboard.py', '--runs', runs, '--checkins', checkins, '--uploads', path.join(runs, 'uploads'), '--port', String(port), ...extra], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`${origin}/api/status`); if (r.ok) return { child, origin, port, log: () => log }; } catch { /* not yet */ }
    if (child.exitCode !== null) break;
    await sleep(200);
  }
  child.kill('SIGKILL');
  throw new Fatal(`serve_dashboard.py did not start: ${log}`);
}

async function stopServer(server) {
  if (!server || server.child.exitCode !== null) return;
  server.child.kill('SIGINT'); // KeyboardInterrupt: serve_dashboard closes the socket
  for (let i = 0; i < 20 && server.child.exitCode === null; i++) await sleep(100);
  if (server.child.exitCode === null) server.child.kill('SIGKILL');
}

test('dashboard live: rows written with EventStore appear without a reload; Pause/Resume; moments feed', async (t) => {
  const py = eventPython();
  t.must(py, 'a Python that can import office.events (set E2E_PYTHON)');
  const runs = fs.mkdtempSync(path.join(os.tmpdir(), 'site-e2e-runs-'));
  let server;
  try {
    server = await startServer(runs);
    const page = await t.page();
    const live = (p = '') => `${server.origin}/${p}`;
    const logCount = () => text(page, '#log-count');
    const feed = () => page.$$eval('#feed li', (ls) => ls.map((l) => ({ text: l.querySelector('.feed-text').textContent, fresh: l.classList.contains('is-new') })));

    await page.goto(live('dashboard/'), { waitUntil: 'load' });
    t.must(await waitFor(page, () => document.getElementById('origin').dataset.origin === 'live'), 'dashboard connects to the live server');
    t.check(await waitFor(page, () => /^Live\b/.test(document.getElementById('origin-text').textContent), null, 4000), `origin says live (got "${await text(page, '#origin-text')}")`);
    t.check(await visible(page, '#empty-live'), 'empty live log: "waiting for the monitor" shows');
    t.eq(await text(page, '#live-path'), runs, 'the waiting note names the runs folder');
    t.check(await visible(page, '#live-pause'), 'Pause button shows in live mode');
    t.eq(await attr(page, '#live-pause', 'aria-pressed'), 'false', 'Pause starts unpressed');
    t.check(!(await visible(page, '#board')), 'no board before any rows');
    await page.evaluate(() => { window.__e2eNoReload = true; });

    // stage 1: the monitor writes its first rows
    writeRows(py, runs, STAGES[1]);
    t.must(await waitFor(page, () => document.getElementById('log-count').textContent === '7 events', null, 9000), `stage 1 rows appear (log count "${await logCount()}")`);
    t.check(await page.evaluate(() => window.__e2eNoReload === true), 'no page reload');
    t.check(!(await visible(page, '#empty-live')), 'waiting note gone once rows arrive');
    t.eq(await text(page, '#feed-title'), 'Live moments', 'feed title in live mode');
    let f = await feed();
    t.eq(f.map((x) => x.text).sort(), ['P1 entered', 'P1 sat down', 'P2 appeared not at the edge or a door'], 'moments feed after stage 1');
    t.check((await text(page, '#insight')).startsWith('So far, busiest'), `live summary sentence (got "${await text(page, '#insight')}")`);
    t.eq(await page.locator('#tiles .kpi').count(), 5, 'five key figures live');
    t.eq(await text(page, '#f-session option:first-child'), 'Latest run (follows live)', 'run filter follows live');

    // Pause: new rows must wait
    await page.locator('#live-pause').click();
    t.eq(await attr(page, '#live-pause', 'aria-pressed'), 'true', 'Pause: aria-pressed');
    t.eq(await page.getAttribute('#live-pause', 'aria-pressed'), 'true', 'Pause: aria-pressed true');
    t.check((await text(page, '#origin-text')).includes('paused'), 'Pause: origin says paused');
    t.eq(await text(page, '#announce'), 'Live updates paused.', 'Pause is announced');
    writeRows(py, runs, STAGES[2]);
    await sleep(7000); // more than two polls
    t.eq(await logCount(), '7 events', 'paused: rows written meanwhile are not shown');

    // Resume
    await page.locator('#live-pause').click();
    t.eq(await attr(page, '#live-pause', 'aria-pressed'), 'false', 'Resume: aria-pressed');
    t.eq(await page.getAttribute('#live-pause', 'aria-pressed'), 'false', 'Resume: aria-pressed false');
    t.check(await waitFor(page, () => document.getElementById('log-count').textContent === '14 events', null, 9000), `resumed: stage 2 rows appear (log count "${await logCount()}")`);
    f = await feed();
    t.eq(f[0]?.text, 'P3 exited', 'feed: newest moment first');
    t.eq(f.filter((x) => x.fresh).map((x) => x.text), ['P3 exited', 'P3 entered'], 'feed: only the new moments are marked new');
    t.check(!f.some((x) => x.text === 'P3 appeared at the edge or a door' || x.text === 'P3 left view at the edge or a door'), 'feed: enter/exit not doubled by appeared/left');
    t.check(await page.evaluate(() => window.__e2eNoReload === true), 'still no reload');

    // Sample data, then back to live
    await page.locator('#live-pause').click(); // paused before leaving live
    await page.locator('#open-menu summary').click();
    await page.locator('#open-menu [data-action="sample"]').click();
    t.check(await waitFor(page, () => document.getElementById('origin').dataset.origin === 'sample', null, 3000), 'Sample data replaces the live view');
    t.check(new URL(page.url()).searchParams.has('sample'), 'URL gets ?sample');
    t.check(await visible(page, '#live-option'), 'Follow live is offered from the sample');
    t.check(!(await visible(page, '#live-pause')), 'Pause hidden outside live mode');
    await page.locator('#live-option').click();
    t.check(await waitFor(page, () => document.getElementById('origin').dataset.origin === 'live' && document.getElementById('log-count').textContent === '14 events', null, 9000), 'Follow live reloads the live log');
    t.check(!new URL(page.url()).searchParams.has('sample'), 'URL drops ?sample');
    t.eq(await attr(page, '#live-pause', 'aria-pressed'), 'false', 'Follow live: Pause button reset to unpressed (dashboard.ts:1180 resumes but leaves the button pressed)');
    t.eq(await page.getAttribute('#live-pause', 'aria-pressed'), 'false', 'Follow live: Pause button reset');
    writeRows(py, runs, STAGES[3]);
    t.check(await waitFor(page, () => document.getElementById('log-count').textContent === '16 events', null, 9000), `Follow live: new rows keep arriving (log count "${await logCount()}")`);
    t.eq((await feed())[0]?.text, 'P4 entered', 'feed shows the newest arrival');
  } finally {
    await t.close(); // close the page first: its next poll would hit a stopped server
    await stopServer(server);
    fs.rmSync(runs, { recursive: true, force: true });
  }
}, { live: true });

// the monitor's own live writer: office.live.LiveState, as office_monitor.py uses it
const LIVE_WRITER = `
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from office.live import LiveState
spec = json.load(sys.stdin)
view = LiveState(Path(sys.argv[2]), 'camera0', sys.argv[3], camera=True)
if spec.get('stop'):
    view.stop(spec.get('t'))
else:
    view.write(spec['t'], spec['people'], (1280, 720), spec.get('groups', []))
`;

function writeLive(runs, spec) {
  const r = spawnSync('python3', ['-c', LIVE_WRITER, REPO, runs, SESSION], { cwd: REPO, input: JSON.stringify(spec), encoding: 'utf8' });
  if (r.status !== 0) throw new Fatal(`LiveState write failed: ${r.stderr}`);
}

const livePerson = (id, posture, x, extra = {}) => ({
  id, confirmed: true, posture, posture_s: 30, in_view_s: 60, activity: null, activity_s: null, with: [], moment: null,
  box: [x, 200, x + 160, 640], points: null, ...extra,
});

test('dashboard live: Right now follows the monitor\'s live file; door check-ins from checkins.csv', async (t) => {
  const runs = fs.mkdtempSync(path.join(os.tmpdir(), 'site-e2e-runs-'));
  const door = path.join(runs, 'checkins');
  let server;
  try {
    server = await startServer(runs, door);
    const page = await t.page();
    await page.goto(`${server.origin}/dashboard/`, { waitUntil: 'load' });
    t.must(await waitFor(page, () => document.getElementById('origin').dataset.origin === 'live'), 'dashboard connects to the live server');
    t.check(!(await visible(page, '#now')), 'no live view before the monitor writes one');

    writeLive(runs, { t: 12, people: [livePerson(1, 'sitting', 200, { activity: 'working', activity_s: 8 }), livePerson(2, 'standing', 700, { with: [3] }), livePerson(3, 'standing', 880, { with: [2] })], groups: [[2, 3]] });
    t.must(await waitFor(page, () => !document.getElementById('now').hidden && document.getElementById('now-in').textContent === '3', null, 6000), `the live view appears with three people (got "${await text(page, '#now-in')}")`);
    t.eq(await attr(page, '#now', 'data-state'), 'live', 'the live view is live');
    t.eq(await text(page, '#now-chip'), 'Live', 'stage chip says live');
    t.check(/^camera0 · updated/.test(await text(page, '#now-meta')), `meta names the camera (got "${await text(page, '#now-meta')}")`);
    t.check(!(await visible(page, '#empty')), 'the "three ways" block gives way to the live view');
    const stats = await page.$$eval('#now-stats .now-stat', (rows) => Object.fromEntries(rows.map((r) => [r.dataset.key, r.querySelector('dd').textContent])));
    const posture = await page.$$eval('#now-plegend [data-key]', (ks) => Object.fromEntries(ks.map((k) => [k.dataset.key, k.querySelector('b').textContent])));
    t.eq([posture.sitting, posture.standing, posture.walking, stats.working, stats.talking], ['1', '2', '0', '1', '2 · 1 pair'], 'live counts');

    writeLive(runs, { t: 13, people: [livePerson(1, 'standing', 200, { moment: 'stand up' }), livePerson(2, 'standing', 700), livePerson(3, 'walking', 980), livePerson(4, 'walking', 1100, { confirmed: false })] });
    t.check(await waitFor(page, () => document.getElementById('now-in').textContent === '3' && !document.getElementById('now-arriving').hidden, null, 6000), 'an unconfirmed id is shown as arriving, not counted');
    t.check(await waitFor(page, () => [...document.querySelectorAll('#now-people .np__moment')].some((m) => m.textContent === 'Stood up'), null, 4000), 'a stand up shows on its person');

    writeLive(runs, { stop: true, t: 14 });
    t.check(await waitFor(page, () => document.getElementById('now').dataset.state === 'stopped', null, 6000), 'a stopped monitor shows as stopped');
    t.eq(await text(page, '#now-chip'), 'Stopped', 'stage chip says stopped');

    fs.mkdirSync(door, { recursive: true });
    const two = (n) => String(n).padStart(2, '0');
    const at = (minsAgo) => { const d = new Date(Date.now() - minsAgo * 60000); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
    fs.writeFileSync(path.join(door, 'checkins.csv'), ['time,seconds,name,event,similarity,source',
      `${at(1)},10.0,Person A,check_in,0.61,camera1`, `${at(1)},12.0,unknown,unknown,0.2,camera1`].join('\n') + '\n');
    t.check(await waitFor(page, () => !document.getElementById('door').hidden, null, 9000), 'door check-ins appear without a reload');
    t.eq(await page.$$eval('#door-chart .door-name__text', (ns) => ns.map((n) => n.textContent)), ['Person A'], 'the door timeline names the person');
    t.check((await text(page, '#door-stats')).startsWith('In now1'), `"In now" counts the person (got "${await text(page, '#door-stats')}")`);
    t.check((await text(page, '#privacy-text')).includes('names of enrolled people') || !(await visible(page, '#filters')), 'the privacy line mentions names once the door log is in');
  } finally {
    await t.close();
    await stopServer(server);
    fs.rmSync(runs, { recursive: true, force: true });
  }
}, { live: true });

// stands in for office_monitor.py --video: writes a live file and two rows with the monitor's own
// LiveState and EventStore, over about three seconds, so the test never needs the model
const FAKE_MONITOR = `
import sys, time
from pathlib import Path
sys.path.insert(0, sys.argv[1])
args = sys.argv[2:]
video, out = Path(args[args.index('--video') + 1]), Path(args[args.index('--out') + 1])
from office.events import Event, EventStore
from office.live import LiveState
store = EventStore(out, session=time.strftime('%Y%m%d-%H%M%S'))
view = LiveState(out, video.stem, store.session, camera=False, duration=6.0)
for i in range(12):
    t = i * 0.5
    person = {'id': 1, 'confirmed': True, 'posture': 'sitting', 'posture_s': t, 'in_view_s': t, 'activity': None,
              'activity_s': None, 'with': [], 'moment': None, 'box': (400, 200, 560, 640), 'points': None}
    view.write(t, [person], (1280, 720))
    time.sleep(0.25)
store.write([Event(video.stem, 1, 'appeared', 'edge', 0.0, 0.0), Event(video.stem, 1, 'posture', 'sitting', 0.0, 6.0)])
store.close()
view.stop(6.0)
print(video.stem + ': 12 frames', flush=True)
`;

test('dashboard live: process a video from the dashboard and watch it play out', async (t) => {
  const py = eventPython();
  t.must(py, 'a Python that can import office.events (set E2E_PYTHON)');
  const runs = fs.mkdtempSync(path.join(os.tmpdir(), 'site-e2e-runs-'));
  const script = path.join(runs, 'fake_monitor.py');
  fs.writeFileSync(script, FAKE_MONITOR);
  let server;
  try {
    server = await startServer(runs, undefined, ['--monitor', `${py} ${script} ${REPO}`]);
    const page = await t.page();
    await page.goto(`${server.origin}/dashboard/`, { waitUntil: 'load' });
    t.must(await waitFor(page, () => document.getElementById('origin').dataset.origin === 'live'), 'dashboard connects to the live server');
    t.check(await waitFor(page, () => !document.querySelector('.upload-way').hidden, null, 4000), 'the empty page offers to process a video');
    await page.locator('#open-menu summary').click();
    t.must(await waitFor(page, () => { const b = document.querySelector('#open-menu .upload-option'); return !b.hidden && !b.disabled; }, null, 6000), 'the Open menu offers "Process a video"');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#open-menu .upload-option').click()]);
    await chooser.setFiles({ name: 'meeting room.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(4096, 1) });
    t.must(await waitFor(page, () => document.getElementById('upload-dialog').open, null, 3000), 'a dialog asks before anything is sent');
    t.eq(await text(page, '#upload-name'), 'meeting room.mp4', 'the dialog names the file');
    t.eq(await page.locator('#upload-dialog input[name="pace"]:checked').getAttribute('value'), '1', 'like a live camera is the default speed');
    await page.locator('#upload-start').click();
    t.check(await waitFor(page, () => !document.getElementById('job').hidden, null, 3000), 'the job bar shows');
    t.check(await waitFor(page, () => !document.getElementById('now').hidden && document.getElementById('now-meta').textContent.startsWith('meeting_room'), null, 8000),
      `Right now follows the video as it is processed (meta "${await text(page, '#now-meta')}")`);
    t.check(await waitFor(page, () => /into the video/.test(document.getElementById('job-state').textContent) || document.getElementById('job').dataset.status === 'done', null, 6000),
      `the job bar says how far into the video it is (got "${await text(page, '#job-state')}")`);
    t.must(await waitFor(page, () => document.getElementById('job').dataset.status === 'done', null, 15000), `the video is processed (job "${await text(page, '#job-title')}")`);
    t.eq(await text(page, '#job-title'), 'Done: meeting room.mp4', 'the job bar says done');
    t.check(await waitFor(page, () => document.getElementById('log-count').textContent === '2 events', null, 8000), `its rows reach the log (log count "${await text(page, '#log-count')}")`);
    t.check(await waitFor(page, () => document.getElementById('now').dataset.state === 'stopped', null, 4000), 'Right now says the video finished');
    t.eq(await text(page, '#now-chip'), 'Finished', 'the stage chip says finished');
    t.check(!(await text(page, '#insight')).startsWith('So far'), `a finished video is not reported as ongoing ("${await text(page, '#insight')}")`);
    t.eq(fs.readdirSync(path.join(runs, 'uploads')), [], 'the uploaded copy is deleted once processed');
    await page.locator('#job-dismiss').click();
    t.check(!(await visible(page, '#job')), 'Dismiss hides the job bar');
  } finally {
    await t.close();
    await stopServer(server);
    fs.rmSync(runs, { recursive: true, force: true });
  }
}, { live: true });

/* ------------------------------------------------------------------ without JavaScript, reduced motion */

test('no JavaScript: all seven capabilities, every measured figure, nav links, notes, no inert controls', async (t) => {
  const page = await t.page({ javaScriptEnabled: false });
  const vis = (sel) => page.$$eval(sel, (es) => es.map((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.5 && !e.closest('[hidden]'); }));
  const inert = () => page.$$eval('button', (bs) => bs.filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !b.closest('[hidden]') && b.type !== 'submit'; }).map((b) => b.textContent.trim().replace(/\s+/g, ' ')));

  await page.goto(url(''), { waitUntil: 'load' });
  const caps = await vis('.tour__step');
  t.check(caps.length === 7 && caps.every(Boolean), `all seven capabilities show (${caps})`);
  const titles = await page.$$eval('.tour__step h3', (hs) => hs.map((h) => h.textContent.trim()));
  t.eq(titles.length, 7, `seven capability titles (${titles.join(' | ')})`);
  const totals = await vis('#results .totals__row');
  t.check(totals.length >= 4 && totals.every(Boolean), `every measured figure shows (${totals})`);
  t.check((await vis('.reveal')).every(Boolean), 'every .reveal block visible');
  t.check((await vis('.nav-links a')).filter(Boolean).length >= 4, 'nav links visible');
  t.eq(await vis('.menu-btn'), [false], 'menu button hidden');
  t.eq(await inert(), [], 'landing: no visible buttons that need JavaScript');

  await page.goto(url('get-started/'), { waitUntil: 'load' });
  t.check((await vis('.noscript')).some(Boolean), 'setup check: a note explains it needs JavaScript');
  t.eq(await inert(), [], 'get-started: no visible buttons that need JavaScript');

  await page.goto(url('dashboard/'), { waitUntil: 'load' });
  t.check((await vis('.dash noscript .note')).some(Boolean), 'dashboard: a note explains it needs JavaScript');
  t.eq(await inert(), [], 'dashboard: no visible buttons that need JavaScript (SITE_STANDARDS §3 "no inert controls")');
});

test('reduced motion: content visible at once, no reveal or bar animation hiding it', async (t) => {
  const page = await t.page({ reducedMotion: 'reduce' });
  await page.goto(url(''), { waitUntil: 'load' });
  t.check(await page.evaluate(() => document.documentElement.classList.contains('js') && !document.documentElement.classList.contains('js-fade')), 'no js-fade under reduced motion');
  const hidden = await page.$$eval('.reveal', (es) => es.filter((e) => getComputedStyle(e).opacity !== '1').length);
  t.eq(hidden, 0, 'every .reveal block opaque without scrolling');
  const bars = await page.$$eval('[data-bars] .bar', (bs) => bs.filter((b) => getComputedStyle(b, '::before').transform !== 'none').length);
  t.eq(bars, 0, 'result bars drawn at full length');
  await page.goto(url('dashboard/?sample'), { waitUntil: 'load' });
  t.check(await waitFor(page, () => document.documentElement.classList.contains('reduce-motion'), null, 3000), 'dashboard marks reduce-motion');
});

/* ================================================================== runner */

async function main() {
  fs.mkdirSync(opt.shots, { recursive: true });
  try {
    const home = await fetch(opt.base);
    if (!home.ok) throw new Error(`HTTP ${home.status}`);
  } catch (e) {
    console.error(`cannot reach ${opt.base}: ${e.message}`);
    process.exit(2);
  }
  staticHost = await fetch(url('api/status')).then((r) => r.status === 404, () => true);
  console.log(`site e2e  ${opt.base}${staticHost ? '  (static host: /api/status 404 allowed)' : '  (live API present)'}`);
  console.log(`projects: ${opt.projects.join(', ')} · screenshots of failures: ${opt.shots}\n`);

  const browser = await chromium.launch();
  let passed = 0, failed = 0;
  const summary = [];
  for (const project of opt.projects) {
    if (!PROJECTS[project]) { console.error(`unknown project ${project}`); process.exit(2); }
    const { width, height } = PROJECTS[project].ctx.viewport;
    console.log(`[${project} ${width}x${height}]`);
    for (const tc of tests) {
      if (opt.only && !tc.name.toLowerCase().includes(opt.only)) continue;
      if (tc.live && !opt.live) { console.log(`  SKIP  ${tc.name} (--no-live)`); continue; }
      const t = new T(project, browser, tc.name);
      const start = Date.now();
      try {
        await tc.fn(t);
      } catch (e) {
        if (!(e instanceof Fatal)) t.check(false, `threw: ${String(e.message ?? e).split('\n').slice(0, 4).join(' | ')}`);
      }
      const errors = [...new Set(t.errors)];
      if (errors.length) t.check(false, `console/page/network errors:\n          ${errors.slice(0, 8).join('\n          ')}`);
      const shots = (await Promise.all(t.shots)).filter(Boolean);
      await t.close();
      const secs = ((Date.now() - start) / 1000).toFixed(1);
      if (t.failures.length) {
        failed++;
        console.log(`  FAIL  ${tc.name} (${secs} s)`);
        for (const f of t.failures) console.log(`        - ${f}`);
        for (const s of shots) console.log(`        screenshot: ${s}`);
        summary.push(`${project}: ${tc.name}`);
      } else {
        passed++;
        console.log(`  PASS  ${tc.name} (${secs} s)`);
      }
    }
    console.log('');
  }
  await browser.close();
  console.log(`${passed} passed, ${failed} failed`);
  for (const s of summary) console.log(`  failed: ${s}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
