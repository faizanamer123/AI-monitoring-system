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
const METRICS = { inview: 'People in view', sitting: 'People seated', working: 'People working at a computer', phone: 'People on the phone' };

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
    const allowedApi = (u, status) => staticHost && status === 404 && /\/api\/(status|events)/.test(u);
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
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    let a = el.parentElement, scroller = false;
    while (a && a !== document.body) {
      const ox = getComputedStyle(a).overflowX;
      if (ox === 'auto' || ox === 'scroll') { scroller = true; break; }
      a = a.parentElement;
    }
    if (scroller) continue; // a deliberate horizontal scroller (table, code, tab strip)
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
    for (const label of ['Capabilities', 'How it works', 'Results', 'Privacy']) {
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
    ['Capabilities', 'How it works', 'Results', 'Privacy', 'Get started', 'Setup check', 'Source on GitHub'], 'menu items');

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
      if (p === 'dashboard/?sample') {
        // every table twin open too: tables are the widest things on the page
        for (const b of await page.locator('[data-twin], #cameras-host .camera-head button').all()) await b.click();
      }
      await sleep(700);
      const s = await page.evaluate(overflowScan);
      if (s.clipped.length) await page.locator('[data-e2e-clipped]').first().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      t.check(s.sw <= s.W, `${width}px /${p}: page scrolls sideways (scrollWidth ${s.sw} > ${s.W})`);
      t.check(s.clipped.length === 0, `${width}px /${p}: content cut off at the viewport edge:\n          ${s.clipped.slice(0, 6).join('\n          ')}`);
    }
  }
});

test('room tour: six capabilities in one place, tabs switch the card, arrows move, pause holds it', async (t) => {
  const page = await t.page();
  await page.goto(url(''), { waitUntil: 'load' });
  const tour = page.locator('[data-tour]');
  const ids = await page.$$eval('[data-tour] [role="tab"]', (ts) => ts.map((b) => b.dataset.cap));
  t.eq(ids.length, 6, 'six tabs');
  t.eq(await page.$$eval('[data-tour] .rt__card', (cs) => cs.length), 6, 'six cards');
  t.eq(await page.$$eval('#capabilities article.cap, [data-sel]', (es) => es.length), 0, 'no second list of the same six');
  const shown = () => page.$$eval('[data-tour] .rt__card', (cs) => cs.filter((c) => c.getBoundingClientRect().height > 0).map((c) => c.dataset.panel));
  t.eq(await shown(), [ids[0]], 'one card shows at a time');
  await tour.scrollIntoViewIfNeeded();
  await page.locator(`#rt-tab-${ids[2]}`).click();
  t.check(await waitFor(page, (id) => document.querySelector('[data-tour]').dataset.active === id, ids[2], 2000), 'a click on a tab shows its capability in the room');
  t.eq(await shown(), [ids[2]], 'and its card');
  t.eq(await page.$eval('[data-tour] .rt__pause', (b) => b.getAttribute('aria-pressed')), 'true', 'picking one stops the tour');
  await page.keyboard.press('ArrowRight');
  t.check(await waitFor(page, (id) => document.activeElement?.dataset?.cap === id && document.querySelector('[data-tour]').dataset.active === id, ids[3], 2000), 'arrow keys move between the six');
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!reduced) {
    await page.locator('[data-tour] .rt__pause').click();
    t.eq(await page.$eval('[data-tour] .rt__pause', (b) => b.getAttribute('aria-pressed')), 'false', 'play restarts the tour');
    t.check(await waitFor(page, () => document.querySelector('[data-tour]').contains(document.activeElement), null, 1000), 'keyboard focus is in the tour');
    await page.waitForTimeout(1500);
    t.eq(await page.$eval('[data-tour]', (e) => e.dataset.active), ids[3], 'focus in the tour holds it (WCAG 2.4.3)');
    // focus and pointer leave: the tour moves on by itself
    await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur());
    await page.mouse.move(2, 2);
    t.check(await waitFor(page, (id) => document.querySelector('[data-tour]').dataset.active !== id, ids[3], 9000), 'the tour moves on by itself');
  }
});
test('results tabs: arrows switch panels, each panel has a matching table twin', async (t) => {
  const page = await t.page();
  await page.goto(url(''), { waitUntil: 'load' });
  const root = page.locator('[data-tabs]');
  await root.scrollIntoViewIfNeeded();
  const tabs = root.locator('[role="tab"]');
  const n = await tabs.count();
  t.check(n >= 4, `results has tabs (${n})`);
  const shown = () => root.evaluate((r) => [...r.querySelectorAll('[role="tabpanel"]')].filter((p) => !p.hidden && p.getBoundingClientRect().height > 0).map((p) => p.id));
  const controls = await tabs.evaluateAll((ts) => ts.map((x) => x.getAttribute('aria-controls')));
  t.eq(await shown(), [controls[0]], 'initially only the first panel shows');
  await tabs.nth(0).focus();
  for (const [key, to] of [['ArrowRight', 1], ['ArrowRight', 2], ['ArrowLeft', 1], ['End', n - 1], ['ArrowRight', 0], ['ArrowLeft', n - 1], ['Home', 0]]) {
    await page.keyboard.press(key);
    t.eq(await shown(), [controls[to]], `${key}: panel ${to + 1} shows alone`);
    t.eq(await page.evaluate(() => document.activeElement?.getAttribute('aria-controls')), controls[to], `${key}: focus on tab ${to + 1}`);
    t.eq(await tabs.nth(to).getAttribute('aria-selected'), 'true', `${key}: tab ${to + 1} aria-selected`);
  }
  // table twins: same groups, same values as the bars
  const twins = await root.evaluate((r) => [...r.querySelectorAll('[role="tabpanel"]')].map((p) => {
    const table = p.querySelector('table');
    return {
      id: p.id,
      caption: table?.querySelector('caption')?.textContent.trim() ?? null,
      figure: p.querySelector('.bars__title')?.textContent.trim() ?? null,
      bars: [...p.querySelectorAll('.bars__group')].map((g) => [g.querySelector('.bars__label').textContent.trim(), ...[...g.querySelectorAll('.bar__val')].map((v) => v.textContent.trim())]),
      rows: table ? [...table.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())) : null,
    };
  }));
  t.eq(twins.length, n, 'one panel per tab');
  for (const w of twins) {
    t.check(w.rows !== null, `${w.id}: has a table twin`);
    t.eq(w.caption, w.figure, `${w.id}: table caption matches the chart title`);
    t.eq(w.rows, w.bars, `${w.id}: table rows match the bars`);
  }
  // after a switch the shown chart's bars are grown (not stuck at scale 0)
  await tabs.nth(2).click();
  t.check(await waitFor(page, (id) => document.querySelector(`#${id} [data-bars]`)?.classList.contains('is-grown'), controls[2], 3000), 'bars grow after switching tabs');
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

test('dashboard ?sample: metric switch changes the chart title and ?metric=', async (t) => {
  const page = await openSample(t);
  for (const [key, name] of [['sitting', METRICS.sitting], ['working', METRICS.working], ['phone', METRICS.phone], ['inview', METRICS.inview]]) {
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
  // per-camera timeline cards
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

  const kinds = { moments: ['moment'], posture: ['posture'], activity: ['activity'], presence: ['arrived', 'left'] };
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
  t.eq(sum, total, 'the four kinds add up to All');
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
  t.check(sorted((await col(11)).map(Number), -1), 'rows ordered by moments, most first');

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

async function startServer(runs) {
  const port = await freePort(8766);
  const child = spawn('python3', ['serve_dashboard.py', '--runs', runs, '--port', String(port)], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] });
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
    await page.locator('.dash-top__actions [data-action="sample"]').click();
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

/* ------------------------------------------------------------------ without JavaScript, reduced motion */

test('no JavaScript: all six capability cards, results all panels, nav links, notes, no inert controls', async (t) => {
  const page = await t.page({ javaScriptEnabled: false });
  const vis = (sel) => page.$$eval(sel, (es) => es.map((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0.5 && !e.closest('[hidden]'); }));
  const inert = () => page.$$eval('button', (bs) => bs.filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !b.closest('[hidden]') && b.type !== 'submit'; }).map((b) => b.textContent.trim().replace(/\s+/g, ' ')));

  await page.goto(url(''), { waitUntil: 'load' });
  t.eq(await vis('[data-tour] .rt__card'), [true, true, true, true, true, true], 'all six capability cards show');
  const titles = await page.$$eval('[data-tour] .rt__card h3', (hs) => hs.map((h) => h.textContent.trim()));
  t.eq(titles.length, 6, `six capability titles (${titles.join(' | ')})`);
  const panels = await vis('[data-tabs] [role="tabpanel"]');
  t.check(panels.length >= 4 && panels.every(Boolean), `every results panel shows (${panels})`);
  t.eq(await vis('[data-tabs] [role="tablist"]'), [false], 'results tab list hidden');
  t.check((await vis('.reveal')).every(Boolean), 'every .reveal block visible');
  t.check((await vis('.nav-links a')).filter(Boolean).length === 5, 'nav links visible');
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
