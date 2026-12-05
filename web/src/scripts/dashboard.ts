/**
 * The dashboard: reads the monitor's event log and draws it.
 *
 * Data arrives one of three ways, and everything is computed in this tab:
 *   live    serve_dashboard.py answers /api/events; we poll it with ?after=<last rowid>
 *   file    the user opens or drops events.csv (nothing is uploaded anywhere)
 *   sample  a simulated log from lib/sample.ts, labelled as such everywhere
 *
 * Times are seconds from the start of each source, so two cameras never share a clock:
 * every time axis is drawn for one camera, and "Cameras compared" lines them up by
 * time into each video, which the panel says.
 *
 * Every label in the log is treated as untrusted text: it goes into the DOM with
 * textContent, never innerHTML.
 */
import {
  ACTIVITIES, bucketSize, clock, COLUMNS, conversationsOf, countMoments, extendOpen, flowOf, fromApiRows, label, LogFormatError, median,
  METRICS, metricSteps, occupancyOf, parseEventsCsv, partnerOf, pct, peakOf, personKey, POSTURES, presenceOf,
  sessionDate, sessionName, sessionsOf, sourcesOf, span, staysOf, sumLabels, talkSpansOf, talkTotalsOf, totalsOf, valueAt, windowOf,
  type Metric, type MonitorEvent, type Presence,
} from '../lib/events';
import { SAMPLE_SESSION, sampleEvents } from '../lib/sample';
import { CHECKIN, TALKING } from '../data/facts';
import { countsOf, parseLive, simulatedLive, simulatedStates, type LivePerson, type LiveSource } from '../lib/live';
import {
  attendanceOf, dayOf, fromCheckinRows, isCheckinsCsv, parseCheckinsCsv, sampleCheckins, type Checkin,
} from '../lib/checkins';
import { LOOP, ROWS } from '../lib/sim/story';
import { latest, lineOf, markOf, type Line } from '../components/proof/log';
import { Printer } from '../components/proof/printer';
import { LiveStage } from './liveStage';

type Origin = 'none' | 'live' | 'file' | 'sample';

const LATEST = '__latest';
const ALL = '__all';
const POLL_MS = 3000;
/** the live view: the monitor rewrites its file four times a second; we read it twice */
const NOW_POLL_MS = 500;
const QUIET_S = 45;
const CAMERA_CARDS = 6;
const SPLIT_ROWS = 6;
const FEED = 60;
const PAGE = 100;
const LOG_PAGE = 25;
const METRIC_KEYS = Object.keys(METRICS) as Metric[];

/** A lookup that never falls through to Object.prototype ("constructor", "__proto__" in a log). */
const own = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

const state = {
  origin: 'none' as Origin,
  fileName: '',
  events: [] as MonitorEvent[],
  session: LATEST,
  source: ALL,
  metric: 'inview' as Metric,
  /** 'clock' shows live webcam runs in clock time; 'run' shows time into the run */
  timeMode: 'clock' as 'clock' | 'run',
  chartSource: '',
  logKind: 'all',
  logQuery: '',
  logLimit: LOG_PAGE,
  peopleLimit: PAGE,
  peopleSort: { key: 'start', dir: 1 },
  showAllCameras: false,
  fresh: new Set<number>(),
  /** cameras whose Table view is open, kept across re-renders */
  cameraTables: new Set<string>(),
  live: { last: 0, timer: 0 as number | undefined, ok: false, updated: 0, lastNew: 0, available: false, paused: false },
  /** the present tense: /api/live's sources (or the simulated sample), the camera picked;
   *  `paused` is Right now's own Pause (WCAG 2.2.2), for every origin */
  now: { sources: [] as LiveSource[], pick: '', timer: undefined as number | undefined, said: '', paused: false },
  /** door check-ins: checkin.py's log, from /api/checkins or an opened checkins.csv */
  door: { rows: [] as Checkin[], last: 0, snapshots: 0, path: '', day: '' },
  /** processing a video on this computer: what the server allows (null: no server here), and
   *  the video in hand, from the first byte uploaded to the last frame processed */
  uploads: null as Uploads | null,
  job: { job: null as Job | null, xhr: null as XMLHttpRequest | null, sent: 0, total: 0, name: '', timer: undefined as number | undefined, refs: null as RefsUpload | null },
};

/** /api/status's uploads: what this server can do with a video, and whether it can check people in by
 *  name (the face model runtime is optional; `checking` while the server is still finding out) */
interface Uploads {
  enabled: boolean; state: string; reason: string | null; max_mb: number; types: string[]; features?: string[];
  checkin?: { available: boolean; checking?: boolean; reason: string | null; min_photos?: number; max_photos?: number; max_people?: number; max_mb?: number };
}
interface Job {
  id: string; name: string; source: string; size: number; pace: boolean; status: string;
  error: string | null; code: number | null; log: string[];
  /** where a job is: uploading, enrolling, checking in, processing, done, failed, cancelled */
  stage?: string; features?: string[] | null; people?: string[] | null;
}
/** the reference photos on their way to the server, before the video is sent */
interface RefsUpload { done: number; total: number; people: number; abort: AbortController }

/* ------------------------------------------------------------------ dom helpers */

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  root.querySelector(sel) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}
function svgText(attrs: Record<string, string | number>, text: string) {
  const t = svg('text', attrs);
  t.textContent = text;
  return t;
}

const personName = (p: { person: number }) => `P${p.person}`;

/** Live webcam runs have a wall-clock start (the session id), so their times can be shown as
 *  clock time; videos only have time into the video. `base` is set per render. */
let base: Date | null = null;
const two = (n: number) => String(n).padStart(2, '0');
const at = (t: number, seconds = true) => {
  if (!base) return clock(t);
  const d = new Date(base.getTime() + t * 1000);
  return `${two(d.getHours())}:${two(d.getMinutes())}${seconds ? `:${two(d.getSeconds())}` : ''}`;
};
/** a length of time, never written like a clock: "61 s", "15 min", "1 h 54 min" */
const dur = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
const isLiveSource = (source: string) => /^camera\d+$/.test(source);
/** a moment in a sentence: "at 19:15" for clock time, "6:34 into the run" otherwise */
const when = (t: number) => (base ? `at ${at(t, false)}` : `${clock(t)} into the run`);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const cls = (key: string) => key.replace(/[^a-z]+/gi, '-');

/* ------------------------------------------------------------------ tooltip */

const tip = () => $('#tip');

let tipOwner: Element | null = null;

function showTip(target: Element, x: number, y: number, rows: [string, string][], title?: string, describe = false) {
  const t = tip();
  t.replaceChildren();
  if (title) t.append(el('div', { class: 'tip-title' }, title));
  for (const [value, name] of rows) {
    const row = el('div', { class: 'tip-row' });
    row.append(el('strong', {}, value), el('span', {}, name));
    t.append(row);
  }
  t.hidden = false;
  const box = t.getBoundingClientRect();
  const left = Math.min(Math.max(8, x + 14), innerWidth - box.width - 8);
  const top = y + box.height + 24 > innerHeight ? y - box.height - 14 : y + 16;
  t.style.transform = `translate(${left}px, ${top}px)`;
  if (tipOwner && tipOwner !== target) tipOwner.removeAttribute('aria-describedby');
  tipOwner = target;
  // only a tip opened by keyboard focus describes its element; hover tips are visual only
  if (describe) target.setAttribute('aria-describedby', 'tip');
}

function hideTip() {
  tip().hidden = true;
  tipOwner?.removeAttribute('aria-describedby');
  tipOwner = null;
}

/** Hover + keyboard focus show the same details. */
function hoverable(node: Element, rows: () => [string, string][], title?: () => string) {
  node.addEventListener('pointermove', (e) => {
    const ev = e as PointerEvent;
    ev.stopPropagation(); // the innermost mark owns the tooltip, not the row around it
    showTip(node, ev.clientX, ev.clientY, rows(), title?.());
  });
  node.addEventListener('pointerleave', hideTip);
  // keyboard parity only where the node is a tab stop; listeners alone make SVG focusable
  if (!node.hasAttribute('tabindex')) return;
  node.addEventListener('focus', () => {
    const r = node.getBoundingClientRect();
    // a person row already carries the same text as its name: no description, no echo
    showTip(node, r.left + r.width / 2, r.bottom, rows(), title?.(), !node.classList.contains('person-row'));
  });
  node.addEventListener('blur', hideTip);
}

/** Re-anchor a keyboard tooltip after a scroll; pointer tooltips just close. */
function followTip() {
  const node = document.activeElement;
  if (node && node === tipOwner && node.contains(document.activeElement) && !tip().hidden) {
    const r = node.getBoundingClientRect();
    const t = tip();
    t.style.transform = `translate(${Math.min(Math.max(8, r.left + r.width / 2 + 14), innerWidth - t.offsetWidth - 8)}px, ${r.bottom + 16}px)`;
  } else hideTip();
}

/* ------------------------------------------------------------------ the slice */

interface Camera {
  source: string;
  events: MonitorEvent[];
  presence: Presence[];
  length: number;
  occupancy: [number, number][];
}

interface Slice {
  all: MonitorEvent[];
  events: MonitorEvent[];
  sessions: string[];
  session: string;
  sources: string[];
  /** the cameras the page is showing: all of the run's, or the one picked */
  scope: string[];
  cameras: Map<string, Camera>;
  presence: Presence[];
}

/** Live: count people whose first stretch has not been written yet (see extendOpen). */
const presenceFor = (events: MonitorEvent[]) => (state.origin === 'live' ? extendOpen(presenceOf(events), events) : presenceOf(events));

function cameraOf(source: string, events: MonitorEvent[]): Camera {
  const presence = presenceFor(events);
  return { source, events, presence, length: Math.max(1, ...events.map((e) => e.end)), occupancy: occupancyOf(presence) };
}

function currentSlice(): Slice {
  const sessions = sessionsOf(state.events);
  const session = state.session === LATEST || !sessions.includes(state.session) ? sessions[0] : state.session;
  const inSession = state.events.filter((e) => e.session === session);
  const sources = sourcesOf(inSession);
  if (state.source !== ALL && !sources.includes(state.source)) state.source = ALL;
  const scope = state.source === ALL ? sources : [state.source];
  const events = state.source === ALL ? inSession : inSession.filter((e) => e.source === state.source);
  const cameras = new Map<string, Camera>();
  for (const s of sources) cameras.set(s, cameraOf(s, inSession.filter((e) => e.source === s)));
  return { all: inSession, events, sessions, session, sources, scope, cameras, presence: presenceFor(events) };
}

/** Following live, and the run is still going: not a video the monitor has finished. When the
 *  live view knows the run's cameras and every one of them has stopped, the run is over. */
function ongoing(slice: Slice) {
  if (state.origin !== 'live') return false;
  const mine = state.now.sources.filter((x) => slice.scope.includes(x.source));
  return !mine.length || mine.some((x) => x.running);
}

/** The busiest moment across the cameras in view: where, when, how many. */
function busiest(slice: Slice) {
  let best = { source: slice.scope[0] ?? '', t: 0, n: 0 };
  for (const s of slice.scope) {
    const peak = peakOf(slice.cameras.get(s)!.occupancy);
    if (peak.n > best.n) best = { source: s, ...peak };
  }
  return best;
}

/* ------------------------------------------------------------------ render: band */

let originState = '';

function renderOrigin() {
  const badge = $('#origin');
  const text = $('#origin-text');
  badge.dataset.origin = state.origin;
  delete badge.dataset.quiet;
  badge.dataset.state = state.origin !== 'live' ? 'idle' : state.live.paused ? 'paused' : state.live.ok ? 'ok' : 'down';
  if (state.origin === 'live') {
    const ago = state.live.updated ? Math.round((Date.now() - state.live.updated) / 1000) : null;
    const quiet = state.live.lastNew ? (Date.now() - state.live.lastNew) / 1000 : 0;
    if (state.live.paused) text.textContent = 'Live · paused';
    else if (!state.live.ok) text.textContent = 'Live · can’t reach the monitor, retrying';
    else {
      text.textContent = `Live${ago !== null ? ` · updated ${ago < 2 ? 'just now' : `${ago} s ago`}` : ''}`;
      if (state.events.length && quiet > QUIET_S) {
        text.textContent += ` · no new events for ${span(quiet)}`;
        badge.dataset.quiet = 'true';
      }
    }
  } else if (state.origin === 'file') text.textContent = `File · ${state.fileName}`;
  else if (state.origin === 'sample') text.textContent = 'Sample data';
  else text.textContent = 'No log loaded';
  // the badge text ticks every few seconds; screen readers hear only a change of state
  const coarse = `${state.origin}:${badge.dataset.state}:${badge.dataset.quiet ? 'quiet' : ''}`;
  if (originState && coarse !== originState) {
    const said: Record<string, string> = {
      ok: 'Live: receiving events.', down: 'Can’t reach the monitor, retrying.', paused: 'Live updates paused.',
    };
    if (state.origin === 'live') announce(badge.dataset.quiet ? 'Live: no new events for a while.' : said[badge.dataset.state!] ?? '');
  }
  originState = coarse;
  $('#sample-note').hidden = state.origin !== 'sample';
  // offer to go back to the live log only when there is one and we are not already on it
  $('#live-option').hidden = !state.live.available || state.origin === 'live';
  // ui-ux-pro-max: a live monitoring view needs a pause control
  $('#live-pause').hidden = state.origin !== 'live';
}

function renderFilters(slice: Slice) {
  $('#filters').hidden = false;
  const session = $<HTMLSelectElement>('#f-session');
  session.replaceChildren(el('option', { value: LATEST }, state.origin === 'live' ? 'Latest run (follows live)' : 'Latest run'));
  const lengths = new Map<string, number>();
  for (const e of state.events) lengths.set(e.session, Math.max(lengths.get(e.session) ?? 0, e.end));
  for (const s of slice.sessions) {
    const d = sessionDate(s);
    const name = s === SAMPLE_SESSION ? 'Sample session'
      : d ? d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : s;
    session.append(el('option', { value: s }, `${name} · ${dur(lengths.get(s) ?? 0)}`));
  }
  session.value = state.session === LATEST || !slice.sessions.includes(state.session) ? LATEST : state.session;

  const source = $<HTMLSelectElement>('#f-source');
  source.replaceChildren(el('option', { value: ALL }, `All cameras (${slice.sources.length})`));
  for (const s of slice.sources) source.append(el('option', { value: s }, s));
  source.value = state.source;
}

/** One or two plain sentences: the answer before the charts. Built from templates, not guessed. */
function renderInsight(slice: Slice) {
  const host = $('#insight');
  host.hidden = false;
  host.replaceChildren();
  const add = (text: string) => host.append(document.createTextNode(text));
  const strong = (text: string) => host.append(el('strong', {}, text));
  const best = busiest(slice);
  const live = state.origin === 'live' ? state.now.sources.filter((x) => !x.stale) : [];
  if (live.length) {
    const inView = live.reduce((n, x) => n + countsOf(x).inView, 0);
    const talking = live.reduce((n, x) => n + countsOf(x).talking, 0);
    add('Right now '); strong(plural(inView, 'person', 'people')); add(` in view${live.length > 1 ? ` on ${live.length} cameras` : ''}`);
    if (talking) { add(', '); strong(String(talking)); add(' in conversation'); }
    add('. ');
  }
  if (!best.n) {
    add(state.origin === 'live' ? (live.length ? 'The log fills in as each activity ends.' : 'Watching. People appear here once their first activity ends.') : 'No one was in view in this run.');
    return;
  }
  add(ongoing(slice) ? 'So far, busiest ' : 'Busiest ');
  if (slice.scope.length > 1) { add('on '); strong(best.source); add(' '); }
  strong(when(best.t)); add(', with '); strong(plural(best.n, 'person', 'people')); add(' in view. ');
  const stays = slice.presence.map((p) => p.end - p.start);
  add('Half the visits lasted '); strong(span(median(stays))); add(' or longer');
  const totals = sumLabels(slice.events);
  const inView = stays.reduce((a, b) => a + b, 0);
  const top = [...ACTIVITIES].sort((a, b) => (totals[b] ?? 0) - (totals[a] ?? 0))[0];
  if ((totals[top] ?? 0) > 0) {
    add(', and '); strong(pct(totals[top], inView)); add(` of the time in view was marked as ${label(top).toLowerCase()}.`);
  } else add('.');
}

/** A log that has only just begun (or a very short one) says so at the head of the sheet, with a
 *  way to see a longer run, instead of showing near-empty charts unexplained. */
const SMALL_S = 120;
function renderSmallLog(slice: Slice) {
  const host = $('#small-log');
  const length = Math.max(0, ...slice.scope.map((s) => slice.cameras.get(s)?.length ?? 0));
  const short = length < SMALL_S;
  const lonely = slice.presence.length < 2;
  host.hidden = state.origin === 'sample' || !(short || lonely);
  if (host.hidden) return;
  const going = ongoing(slice);
  $('#small-title').textContent = short
    ? (going ? `Only ${dur(length)} logged so far` : `Only ${dur(length)} in this log`)
    : (going ? 'Only one visit logged so far' : 'Only one visit in this log');
  $('#small-text').textContent = going
    ? `A row is written when an activity ends, so the figures and charts below fill in as the run goes on.${nowVisible() ? ' Right now, above, shows who is in view at once.' : ''}`
    : `${plural(slice.presence.length, 'visit')} in all: too little for the charts to show a pattern. The rows are the whole record.`;
}

/* ------------------------------------------------------------------ render: key figures */

function sparkline(steps: [number, number][], length: number, mark?: { t: number; n: number }) {
  const W = 120, H = 34;
  const peak = Math.max(1, ...steps.map(([, n]) => n));
  const x = (t: number) => (t / length) * W;
  const y = (n: number) => H - 2 - (n / peak) * (H - 6);
  const root = svg('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  let d = `M0,${y(0)}`;
  let prev = 0;
  for (const [t, n] of steps) { d += ` L${x(t)},${y(prev)} L${x(t)},${y(n)}`; prev = n; }
  d += ` L${W},${y(prev)}`;
  root.append(svg('path', { d: `${d} L${W},${H} L0,${H} Z`, class: 'spark-area' }), svg('path', { d, class: 'spark-line' }));
  // the stretched svg would squash a circle, so the peak dot is html on top of it
  const wrap = el('div', { class: 'spark-wrap', 'aria-hidden': 'true' });
  wrap.append(root);
  if (mark && mark.n) {
    const dot = el('span', { class: 'spark-dot' });
    dot.style.left = `${(x(mark.t) / W) * 100}%`;
    dot.style.top = `${(y(mark.n) / H) * 100}%`;
    wrap.append(dot);
  }
  return wrap;
}

/** "7 min" -> 7 and a quieter " min"; "55%" -> 55 and "%": the number leads, the unit follows. Each
 *  character of the number is its own box so it can roll into place; the text stays the value. */
function fillValue(p: HTMLElement, value: string) {
  const m = /^([<>]?[\d.,]+)(\s*[^\d].*)?$/.exec(value);
  if (!m) { p.textContent = value; return; }
  p.replaceChildren(...[...m[1]].map((ch, i) => {
    const d = el('span', { class: 'dg' }, ch);
    d.style.setProperty('--d', String(i));
    return d;
  }));
  if (m[2]) p.append(el('span', { class: 'u' }, m[2]));
}

function meter(share: number, series: string) {
  const bar = el('div', { class: `meter c-${series}`, 'aria-hidden': 'true' });
  const fill = el('span');
  fill.style.width = `${Math.min(100, Math.max(0, share * 100))}%`;
  bar.append(fill);
  return bar;
}

/** Move keyboard focus to what an action opened, once the render has drawn it, and say so. */
function focusAfterRender(find: () => HTMLElement | SVGElement | null, said: string, scroll: () => Element | null) {
  afterRender(() => {
    const target = find();
    const host = scroll();
    host?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      // a jump moves down the page: keep the site header away so it never covers the target
      holdHeaderAway();
    }
    announce(said);
  });
}

/** Opens the chart for a metric (and camera), then focuses the chart itself. */
function openChart(metric: Metric, source?: string) {
  if (source) state.chartSource = source;
  state.metric = metric;
  render();
  focusAfterRender(() => document.querySelector<SVGElement>('#trend-chart svg'),
    `Chart shows ${METRICS[metric].name.toLowerCase()}${source && currentSlice().scope.length > 1 ? ` on ${source}` : ''}.`,
    () => document.getElementById('trend'));
}

const TILE_NAMES = ['Visits', 'Busiest moment', 'Typical visit', 'At a computer', 'On the phone'] as const;
type TileName = (typeof TILE_NAMES)[number];
const OPENS: Record<TileName, [string, () => void]> = {
  Visits: ['the People table', () => {
    // the rows sit behind tabs: open People, land on its tab, the table is the next stop
    showTab('people', true);
    announce(`People table: ${$('#people-count').textContent ?? ''}.`);
  }],
  'Busiest moment': ['the chart of people in view', () => openChart('inview')],
  'Typical visit': ['how long visits lasted', () => {
    const h = $('#stays-title');
    if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    // the figure is folded under its answer: a jump to it opens it
    $<HTMLDetailsElement>('#stays-fold').open = true;
    $('#stays').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    h.focus({ preventScroll: true });
    holdHeaderAway();
    announce(`How long visits lasted: ${$('#stays-answer').textContent ?? ''}`);
  }],
  'At a computer': ['the chart of computer work', () => openChart('working')],
  'On the phone': ['the chart of phone use', () => openChart('phone')],
};

/** The five tiles are built once and then only refilled, so a live update never takes keyboard
 *  focus away from the one you are on. */
function tileOf(name: TileName, index: number) {
  const wrap = $('#tiles');
  let t = wrap.querySelector<HTMLElement>(`.kpi[data-tile="${index}"]`);
  if (t) return t;
  t = el('article', { class: `kpi lock-on${index === 0 ? ' kpi--hero' : ''}`, 'data-tile': String(index) });
  t.style.setProperty('--k', String(index));
  const head = el('h3', { class: 'kpi__label' });
  const b = el('button', { type: 'button', 'data-cursor': index === 0 ? 'open the rows' : 'open the chart' }, name);
  b.addEventListener('click', OPENS[name][1]);
  head.append(b);
  t.append(head, el('p', { class: 'kpi__value' }), el('p', { class: 'kpi__sub' }));
  wrap.append(t);
  return t;
}

function setTile(name: TileName, value: string, sub: string, viz?: Element, foot?: string) {
  const index = TILE_NAMES.indexOf(name);
  const t = tileOf(name, index);
  $<HTMLButtonElement>('.kpi__label button', t).setAttribute('aria-label', `${name}: ${value}. Show ${OPENS[name][0]}`);
  const v = $('.kpi__value', t);
  if (v.dataset.value !== value) {
    const changed = v.dataset.value !== undefined;
    v.dataset.value = value;
    fillValue(v, value);
    // a live change rolls the new number in; the first fill waits for the block to arrive
    if (changed && !reduceMotion()) { v.classList.remove('is-rolling'); void v.offsetWidth; v.classList.add('is-rolling'); }
  }
  $('.kpi__sub', t).textContent = sub;
  t.querySelector('.kpi__foot')?.remove();
  t.querySelector('.spark-wrap, .mini-hist, .meter')?.remove();
  if (foot) t.append(el('p', { class: 'kpi__foot' }, foot));
  if (viz) t.append(viz);
}

function renderTiles(slice: Slice) {
  const { events, presence } = slice;
  const totals = sumLabels(events);
  const moments = countMoments(events);
  const inView = presence.reduce((n, p) => n + (p.end - p.start), 0);
  const phone = (totals.using_phone ?? 0) + (totals.on_call ?? 0);
  const working = totals.working ?? 0;
  const still = presence.filter((p) => !p.left).length;
  const best = busiest(slice);
  const stays = staysOf(presence);
  const multi = slice.scope.length > 1;

  setTile('Visits', presence.length.toLocaleString('en'),
    `${plural(slice.scope.length, 'camera')} · ${still} still ${ongoing(slice) ? 'here' : 'in view'}`,
    undefined);

  setTile('Busiest moment', best.n.toLocaleString('en'),
    best.n ? `at once, at ${at(best.t)}${multi ? ` on ${best.source}` : ''}` : 'no one in view yet',
    best.n ? sparkline(slice.cameras.get(best.source)!.occupancy, slice.cameras.get(best.source)!.length, best) : undefined);

  const hist = el('div', { class: 'mini-hist', 'aria-hidden': 'true' });
  const most = Math.max(1, ...stays.map((s) => s.left + s.stayed));
  for (const s of stays) {
    const bar = el('span');
    bar.style.height = `${Math.max(4, ((s.left + s.stayed) / most) * 100)}%`;
    hist.append(bar);
  }
  setTile('Typical visit', presence.length ? span(median(presence.map((p) => p.end - p.start))) : '–',
    'half lasted longer', presence.length ? hist : undefined);

  setTile('At a computer', working ? pct(working, inView) : '–', working ? `${dur(working)} of ${dur(inView)} in view` : 'not seen yet', meter(inView ? working / inView : 0, 'working'));
  setTile('On the phone', phone ? dur(phone) : '–', phone ? `${pct(phone, inView)} of time in view` : 'not seen yet', meter(inView ? phone / inView : 0, 'using-phone'));
}

/* ------------------------------------------------------------------ render: over time */

const observers: ResizeObserver[] = [];
function observe(host: HTMLElement, draw: () => void) {
  const observer = new ResizeObserver(() => draw());
  observer.observe(host);
  observers.push(observer);
}

function niceTicks(max: number, count: number): number[] {
  const steps = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600];
  const step = steps.find((s) => max / s <= count) ?? steps[steps.length - 1];
  const out: number[] = [];
  for (let t = 0; t <= max + 1e-6; t += step) out.push(t);
  return out;
}

/** Whole-number y ticks for a count of people. */
function countTicks(max: number): number[] {
  const step = max <= 6 ? 1 : max <= 12 ? 2 : max <= 30 ? 5 : Math.ceil(max / 5 / 5) * 5;
  const top = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let n = 0; n <= top; n += step) out.push(n);
  return out;
}

function trendCamera(slice: Slice): string {
  if (state.source !== ALL) return state.source;
  if (slice.scope.includes(state.chartSource)) return state.chartSource;
  return busiest(slice).source || slice.scope[0];
}

function renderTrend(slice: Slice) {
  const source = trendCamera(slice);
  const cam = slice.cameras.get(source)!;
  const field = $('#trend-cam-field');
  field.hidden = slice.scope.length < 2;
  const pick = $<HTMLSelectElement>('#trend-cam');
  pick.replaceChildren(...slice.scope.map((s) => el('option', { value: s }, s)));
  pick.value = source;

  for (const b of document.querySelectorAll<HTMLButtonElement>('#metric-tabs button')) {
    b.setAttribute('aria-pressed', String(b.dataset.metric === state.metric));
  }
  const series = Object.fromEntries(METRIC_KEYS.map((m) => [m, metricSteps(m, cam.events, cam.presence)])) as Record<Metric, [number, number][]>;
  const steps = series[state.metric];
  const peak = peakOf(steps);
  // the metric switch is a short ledger: each count, the most at once, and when (the column head says what)
  for (const b of document.querySelectorAll<HTMLButtonElement>('#metric-tabs button')) {
    const m = b.dataset.metric as Metric;
    const top = peakOf(series[m]);
    $('.vtab__value', b).textContent = String(top.n);
    $('.vtab__sub', b).textContent = top.n ? at(top.t, false) : '–';
  }
  const live = state.origin === 'live';
  $('#trend-title').textContent = METRICS[state.metric].name;
  $('#trend-sub').textContent = `${source} · ${dur(cam.length)} ${live ? 'so far' : 'recorded'}`;
  sentence('#trend-answer', trendAnswer(state.metric, steps, cam.length, live && ongoing(slice)));

  const size = bucketSize(cam.length);
  const flows = flowOf(cam.events, size, cam.length);
  const came = flows.reduce((n, f) => n + f.enter, 0), went = flows.reduce((n, f) => n + f.exit, 0);
  const sum = $('#flow-sum');
  sum.replaceChildren();
  if (came + went) {
    sum.append(el('span', { class: 'moment-glyph m-enter', 'aria-hidden': 'true' }), el('b', {}, String(came)), document.createTextNode(' in'),
      el('span', { class: 'moment-glyph m-exit', 'aria-hidden': 'true' }), el('b', {}, String(went)), document.createTextNode(' out'));
  }
  observe($('#trend-chart'), () => drawTrend($('#trend-chart'), cam, series, peak));
  observe($('#flow-chart'), () => drawFlow($('#flow-chart'), cam, flows, size));

  // the table twin: the highest count in each interval, entries and exits
  const body = $('#trend-table tbody');
  body.replaceChildren();
  for (const f of flows) {
    const to = Math.min(cam.length, f.t + size);
    const tr = el('tr');
    tr.append(el('td', { class: 'num' }, at(f.t)), el('td', { class: 'num' }, at(to)),
      ...METRIC_KEYS.map((m) => el('td', { class: 'num' }, String(windowOf(series[m], f.t, to).max))),
      el('td', { class: 'num' }, String(f.enter)), el('td', { class: 'num' }, String(f.exit)));
    body.append(tr);
  }
}

const PAD = { l: 30, r: 10 };
/** the trend chart's keyboard cursor survives redraws (live updates, resize) */
let trendCursor = -1;
/** a person row that had focus before a re-render; refocused once its new row is drawn */
let pendingRowFocus: string | null = null;

/** The count over time as a printed plot: an ink step line over a hatch, dotted ledger rules, ticks
 *  on the baseline, and the most at once typed in the plot's head with a leader line down to it. */
function drawTrend(host: HTMLElement, cam: Camera, series: Record<Metric, [number, number][]>, peak: { t: number; n: number }) {
  const width = host.clientWidth || fallbackWidth(host);
  if (!width) return;
  const H = width < 520 ? 190 : width < 900 ? 230 : 260, T = 30, B = 24;
  const plot = width - PAD.l - PAD.r;
  const steps = series[state.metric];
  const ticks = countTicks(Math.max(1, peak.n));
  const top = ticks[ticks.length - 1];
  const x = (t: number) => PAD.l + (t / cam.length) * plot;
  const y = (n: number) => T + (H - T - B) - (n / top) * (H - T - B);
  const root = svg('svg', {
    width, height: H, viewBox: `0 0 ${width} ${H}`, class: 'trend-svg', tabindex: 0, role: 'slider',
    'aria-label': `${METRICS[state.metric].name} on ${cam.source} over ${dur(cam.length)}${peak.n ? `, most at once ${peak.n} at ${at(peak.t)}` : ''}. Arrow keys move through time; Table view lists every interval.`,
    'aria-valuemin': 0, 'aria-valuemax': Math.round(cam.length), 'aria-valuenow': 0, 'aria-valuetext': 'Start of the run',
  });
  const defs = svg('defs');
  const hatch = svg('pattern', { id: 'trend-hatch', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  hatch.append(svg('line', { x1: 0.5, y1: 0, x2: 0.5, y2: 5, class: 'hatch-line' }));
  defs.append(hatch);
  root.append(defs);

  const grid = svg('g', { class: 'grid' });
  for (const n of ticks) {
    if (n > 0) grid.append(svg('line', { x1: PAD.l, x2: PAD.l + plot, y1: y(n), y2: y(n), class: 'rule' }));
    grid.append(svgText({ x: PAD.l - 8, y: y(n) + 4, 'text-anchor': 'end', class: 'axis-text' }, String(n)));
  }
  grid.append(svg('line', { x1: PAD.l, x2: PAD.l + plot, y1: y(0), y2: y(0), class: 'baseline' }));
  const xt = niceTicks(cam.length, Math.max(2, Math.floor(plot / 84)));
  xt.forEach((t, i) => {
    grid.append(svg('line', { x1: x(t), x2: x(t), y1: y(0), y2: y(0) + 5, class: 'tick' }));
    grid.append(svgText({ x: x(t), y: H - 4, 'text-anchor': i === 0 ? 'start' : x(t) > width - 30 ? 'end' : 'middle', class: 'axis-text' }, at(t, cam.length < 1200)));
  });
  root.append(grid);

  if (steps.length) {
    let d = `M${x(0)},${y(0)}`;
    let prev = 0;
    for (const [t, n] of steps) { d += ` L${x(t)},${y(prev)} L${x(t)},${y(n)}`; prev = n; }
    d += ` L${x(cam.length)},${y(prev)}`;
    root.append(svg('path', { d: `${d} L${x(cam.length)},${y(0)} Z`, class: 'trend-area' }));
    root.append(svg('path', { d, class: 'trend-line', pathLength: 1 }));
  } else {
    root.append(svgText({ x: PAD.l + plot / 2, y: T + (H - T - B) / 2, 'text-anchor': 'middle', class: 'chart-empty' }, `No one ${METRIC_PHRASE[state.metric]} on this camera yet`));
  }

  // the most at once, typed in the head of the plot with a leader line down to its mark
  if (peak.n) {
    const px = x(peak.t), py = y(peak.n);
    const g = svg('g', { class: 'peak' });
    g.append(svg('line', { x1: px, x2: px, y1: 15, y2: py - 5, class: 'leader' }));
    g.append(svg('rect', { x: px - 3, y: py - 3, width: 6, height: 6, class: 'peak-mark' }));
    const anchor = px > width - 80 ? 'end' : px < PAD.l + 50 ? 'start' : 'middle';
    g.append(svgText({ x: anchor === 'end' ? px + 3 : anchor === 'start' ? px - 3 : px, y: 11, 'text-anchor': anchor, class: 'peak-label' }, `${peak.n} at ${at(peak.t, false)}`));
    root.append(g);
  }

  // following a live run, the right edge is now
  if (state.origin === 'live') {
    const g = svg('g', { class: 'now-mark', 'aria-hidden': 'true' });
    g.append(svg('line', { class: 'now-line', x1: x(cam.length), x2: x(cam.length), y1: T - 4, y2: H - B }),
      svgText({ x: x(cam.length) - 4, y: T - 8, 'text-anchor': 'end', class: 'now-label' }, 'now'));
    root.append(g);
  }

  // crosshair: pointer or arrow keys; the tooltip reads every count at that time
  const hair = svg('line', { class: 'crosshair', y1: T - 6, y2: H - B, visibility: 'hidden' });
  const dot = svg('circle', { class: 'hair-dot', r: 4, visibility: 'hidden' });
  root.append(hair, dot);
  const readout = (t: number) => `${at(t)}: ` + METRIC_KEYS.map((m) => `${valueAt(series[m], t)} ${METRICS[m].short.toLowerCase()}`).join(', ');
  const show = (t: number, cx: number, cy: number) => {
    const n = valueAt(steps, t);
    root.setAttribute('aria-valuenow', String(Math.round(t)));
    root.setAttribute('aria-valuetext', readout(t));
    for (const node of [hair, dot]) node.setAttribute('visibility', 'visible');
    hair.setAttribute('x1', String(x(t)));
    hair.setAttribute('x2', String(x(t)));
    dot.setAttribute('cx', String(x(t)));
    dot.setAttribute('cy', String(y(n)));
    showTip(root, cx, cy, METRIC_KEYS.map((m) => [String(valueAt(series[m], t)), METRICS[m].short.toLowerCase()] as [string, string]), `${at(t)} · ${cam.source}`);
  };
  const hide = () => { for (const node of [hair, dot]) node.setAttribute('visibility', 'hidden'); hideTip(); };
  const hit = svg('rect', { x: PAD.l, y: 0, width: plot, height: H - B, fill: 'transparent' });
  hit.addEventListener('pointermove', (e) => {
    const ev = e as PointerEvent;
    const box = root.getBoundingClientRect();
    const t = Math.min(cam.length, Math.max(0, ((ev.clientX - box.left - PAD.l) / plot) * cam.length));
    show(t, ev.clientX, ev.clientY);
  });
  hit.addEventListener('pointerleave', hide);
  root.prepend(hit);
  const stepBy = bucketSize(cam.length);
  root.addEventListener('keydown', (e) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity };
    if (!(e.key in keys)) return;
    e.preventDefault();
    trendCursor = Math.min(cam.length, Math.max(0, (trendCursor < 0 ? 0 : trendCursor) + keys[e.key] * stepBy));
    const box = root.getBoundingClientRect();
    show(trendCursor, box.left + x(trendCursor), box.top + T);
  });
  const atCursor = () => {
    if (trendCursor < 0) trendCursor = 0;
    trendCursor = Math.min(trendCursor, cam.length);
    const box = root.getBoundingClientRect();
    show(trendCursor, box.left + x(trendCursor), box.top + T);
  };
  root.addEventListener('focus', atCursor);
  root.addEventListener('blur', (e) => {
    // a redraw replaces the node; keep the cursor then, reset it when focus really leaves
    if ((e as FocusEvent).relatedTarget) trendCursor = -1;
    hide();
  });
  // keep keyboard focus through a redraw (live updates, resize)
  const had = host.contains(document.activeElement) && document.activeElement !== host;
  host.replaceChildren(root);
  if (had) root.focus({ preventScroll: true });
}

/** Entries and exits typed on the run's rule: one ▶ above it per entry, one ◀ below per exit, stacked in
 *  their interval (a fifth and more are counted, not drawn), with the plot's ticks above. */
function drawFlow(host: HTMLElement, cam: Camera, flows: ReturnType<typeof flowOf>, size: number) {
  const width = host.clientWidth || fallbackWidth(host);
  if (!width) return;
  const STACK = 4, PITCH = 11, S = 4;
  const plot = width - PAD.l - PAD.r;
  const most = Math.max(1, ...flows.map((f) => Math.max(f.enter, f.exit)));
  const half = Math.min(STACK, most) * PITCH + 6;
  const H = half * 2, mid = half;
  const x = (t: number) => PAD.l + (t / cam.length) * plot;
  const root = svg('svg', { width, height: H, viewBox: `0 0 ${width} ${H}`, 'aria-hidden': 'true' });
  root.append(svg('line', { class: 'baseline', x1: PAD.l, x2: PAD.l + plot, y1: mid, y2: mid }));
  for (const t of niceTicks(cam.length, Math.max(2, Math.floor(plot / 84)))) root.append(svg('line', { class: 'tick', x1: x(t), x2: x(t), y1: mid - 3, y2: mid + 3 }));
  // no moments here: the note is HTML beside the chart, so it wraps on a phone and is read out
  const total = flows.reduce((n, f) => n + f.enter + f.exit, 0);
  $('#flow-empty').hidden = total > 0;
  flows.forEach((f, i) => {
    if (!f.enter && !f.exit) return;
    const slot = Math.max(2, x(Math.min(cam.length, f.t + size)) - x(f.t));
    const cx = x(f.t) + slot / 2;
    const g = svg('g', { class: 'flow-bucket' });
    g.style.setProperty('--i', String(i));
    g.append(svg('rect', { x: x(f.t), y: 0, width: slot, height: H, fill: 'transparent' }));
    const stack = (n: number, dir: number, kind: string) => {
      for (let k = 0; k < Math.min(n, STACK); k++) {
        const cy = mid + dir * (PITCH / 2 + 2 + k * PITCH);
        if (k === STACK - 1 && n > STACK) g.append(svgText({ x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'flow-more' }, `+${n - STACK + 1}`));
        else g.append(moment(kind, cx, cy, S));
      }
    };
    stack(f.enter, -1, 'enter');
    stack(f.exit, 1, 'exit');
    hoverable(g, () => [[String(f.enter), f.enter === 1 ? 'entry' : 'entries'], [String(f.exit), f.exit === 1 ? 'exit' : 'exits']],
      () => `${at(f.t)} – ${at(Math.min(cam.length, f.t + size))} · ${cam.source}`);
    root.append(g);
  });
  host.replaceChildren(root);
}

/* ------------------------------------------------------------------ the answers: each part of the sheet opens with one sentence */

/** A sentence made of plain parts and [strong] parts, written as text (never HTML), like the run's. */
type Part = string | [string];
function sentence(id: string, parts: Part[]) {
  $(id).replaceChildren(...parts.map((p) => (typeof p === 'string' ? document.createTextNode(p) : el('strong', {}, p[0]))));
}
/** "8 moments and 2 conversations": the non-zero counts of a list, joined in plain words. */
function counts(items: [number, string, string?][]): Part[] {
  const kept = items.filter(([n]) => n > 0).map(([n, one, many]) => [plural(n, one, many)] as [string]);
  return kept.flatMap((k, i) => (i === 0 ? [k] : i === kept.length - 1 ? [' and ', k] : [', ', k]));
}

/** How long a count stayed at k or more, from the start of the source to `length`. */
function timeAtLeast(steps: [number, number][], k: number, length: number) {
  let total = 0, prevT = 0, prevN = 0;
  for (const [t, n] of steps) { if (prevN >= k) total += t - prevT; prevT = t; prevN = n; }
  if (prevN >= k) total += Math.max(0, length - prevT);
  return total;
}

function renderRecordsAnswer(slice: Slice) {
  const among = counts([[slice.events.filter((e) => e.kind === 'change').length, 'moment'], [conversationsOf(slice.events).length, 'conversation']]);
  sentence('#records-answer', ['No frame is kept, only these ', [plural(slice.events.length, 'row')],
    ...(among.length ? [', with ', ...among, ' among them'] : []), '.']);
}

const METRIC_PHRASE: Record<Metric, string> = { inview: 'in view', sitting: 'seated', working: 'at a computer', phone: 'on the phone', talking: 'in conversation' };

/** The chart's answer: the most at once and when, then how long the count held near it. */
function trendAnswer(metric: Metric, steps: [number, number][], length: number, live: boolean): Part[] {
  const peak = peakOf(steps);
  const w = METRIC_PHRASE[metric];
  const whole = `${dur(length)}${live ? ' so far' : ''}`;
  if (!peak.n) return live ? [`No one ${w} so far.`] : [`No one was ${w} in the `, [dur(length)], ' recorded.'];
  if (peak.n === 1) return ['At most ', ['one person'], ` ${w}, for `, [dur(timeAtLeast(steps, 1, length))], ` of the ${whole}.`];
  // the most at once and when are printed beside it (the ledger, the plot's note): the answer is how long
  // the count held near it
  const k = peak.n > 2 ? peak.n - 1 : peak.n;
  return [[k === peak.n ? `${k} ${w}` : `${k} or more ${w}`], ' for ', [dur(timeAtLeast(steps, k, length))], ` of the ${whole}.`];
}

function renderFeedAnswer(slice: Slice) {
  const m = countMoments(slice.events);
  const sat = counts([[m['sit down'] ?? 0, 'sit-down'], [m['stand up'] ?? 0, 'stand-up']]);
  const doors = counts([[m.enter ?? 0, 'entry', 'entries'], [m.exit ?? 0, 'exit']]);
  const parts: Part[] = [];
  if (sat.length) parts.push(...sat);
  if (doors.length) parts.push(sat.length ? '; ' : '', ...doors);
  sentence('#feed-answer', parts.length ? [...parts, '.'] : ['No moments yet.']);
}

const POSTURE_WORD: Record<string, string> = { sitting: 'Seated', standing: 'standing', walking: 'walking' };
function renderSplitAnswer(slice: Slice) {
  const totals = sumLabels(slice.events);
  const known = POSTURES.reduce((n, k) => n + (totals[k] ?? 0), 0);
  if (!known) { sentence('#split-answer', ['No posture logged yet.']); return; }
  const order = [...POSTURES].sort((a, b) => (totals[b] ?? 0) - (totals[a] ?? 0)).filter((k) => (totals[k] ?? 0) > 0);
  const [top, ...rest] = order;
  const word = (k: string, first: boolean) => (first ? (k === 'sitting' ? 'Seated' : label(k)) : (own(POSTURE_WORD, k) ?? k).toLowerCase());
  sentence('#split-answer', [`${word(top, true)} for `, [pct(totals[top] ?? 0, known)], ' of the time posture was clear',
    ...rest.flatMap((k, i): Part[] => [i === 0 ? '; ' : ' and ', `${word(k, false)} `, [pct(totals[k] ?? 0, known)]]), '.']);
}

function renderStaysAnswer(slice: Slice) {
  const going = ongoing(slice);
  const visits = slice.presence;
  if (!visits.length) { sentence('#stays-answer', ['No visits yet.']); return; }
  const still = visits.filter((p) => !p.left).length;
  if (visits.length === 1) {
    sentence('#stays-answer', ['The one visit', going ? ' so far' : '', ' lasted ', [span(visits[0].end - visits[0].start)],
      still ? (going ? ' and is still going.' : ' and was still going at the end.') : '.']);
    return;
  }
  const stays = staysOf(visits);
  const top = stays.reduce((a, b) => (b.left + b.stayed > a.left + a.stayed ? b : a));
  sentence('#stays-answer', ['Visits most often lasted ', [top.name], ': ', [`${top.left + top.stayed} of ${visits.length}`], '.']);
}

/** Cameras side by side: the busier one, by visits, then by the most at once. */
function renderSourcesAnswer(slice: Slice) {
  const ranked = slice.sources.map((s) => ({ s, visits: slice.cameras.get(s)!.presence.length, peak: peakOf(slice.cameras.get(s)!.occupancy).n }))
    .sort((a, b) => b.visits - a.visits || b.peak - a.peak);
  const [a, b] = ranked;
  if (!a || !b) return;
  if (a.visits === b.visits && a.peak === b.peak) {
    sentence('#sources-answer', ['The cameras were as busy as each other: ', [plural(a.visits, 'visit')], ' and up to ', [String(a.peak)], ' at once on each.']);
    return;
  }
  sentence('#sources-answer', [[a.s], ranked.length > 2 ? ` was the busiest of ${ranked.length}: ` : ' was busier: ', [plural(a.visits, 'visit')],
    ' and up to ', [String(a.peak)], ' at once', ...(ranked.length > 2 ? [] : [`, against ${b.visits} and ${b.peak} on `, [b.s] as [string]]), '.']);
}

/* ------------------------------------------------------------------ render: how this was counted */

function renderCounted(slice: Slice) {
  const moments = countMoments(slice.events);
  const kinds = new Set(slice.events.map((e) => e.kind));
  const lengths = slice.scope.map((s) => `${s}: ${dur(slice.cameras.get(s)!.length)}`).join(' · ');
  const items: [string, string][] = [
    ['Visits', 'A visit runs from when someone comes into view until they leave it. Someone who leaves and comes back, or is hidden for more than about 5 s, counts as a new visit. The room cameras identify nobody.'],
    ['Arrivals and departures', moments.enter + moments.exit
      ? `${moments.enter} arrivals and ${moments.exit} departures were logged, through a marked door or the edge of the picture.`
      : 'None were logged in this run. On a live camera they are counted only once the doors are marked.'],
    ['Activities', kinds.has('activity')
      ? 'Phone use and calls were tested on public video. Computer work (seated with a computer at their hands) has not been tested yet, so treat its time as a guide.'
      : 'No activity was logged in this run.'],
    ['Conversations', kinds.has('conversation')
      ? `Two people ${TALKING.rule} count as in conversation. There is no sound, so it never knows who is speaking. On public test video, ${Math.round(TALKING.p * 100)}% of the time it named was really talking, and it found ${Math.round(TALKING.r * 100)}% of all talking time.`
      : 'No conversation was logged in this run.'],
    ['Recording', `${lengths}. ${base ? 'Times are clock times.' : 'Times count from the start of each video or live run.'}`],
    ['Privacy', `The room cameras give people anonymous numbers that reset for each video, and their log holds no images and no names.${
      state.door.rows.length ? ' The door check-in is different: it names people who were enrolled for it on purpose.' : ''
    } The charts are worked out in your browser. A video you process goes only to the monitor on this computer.`],
  ];
  const list = $('#counted-list');
  list.replaceChildren(...items.map(([t, d]) => { const div = el('div'); div.append(el('dt', {}, t), el('dd', {}, d)); return div; }));
}

/* ------------------------------------------------------------------ render: moments feed */

const VERBS: Record<string, string> = { enter: 'entered', exit: 'exited', 'sit down': 'sat down', 'stand up': 'stood up' };
const WHERE: Record<string, string> = { edge: ' at the edge or a door', inside: ' not at the edge or a door' };

function feedText(e: MonitorEvent): string {
  if (e.kind === 'appeared') return `appeared${own(WHERE, e.label) ?? ''}`;
  if (e.kind === 'left') return `left view${own(WHERE, e.label) ?? ''}`;
  return own(VERBS, e.label) ?? label(e.label);
}

function renderFeed(slice: Slice) {
  const live = state.origin === 'live';
  // an enter or exit moment already says the person appeared or left: show one line, not two
  const moments = new Set(slice.events.filter((e) => e.kind === 'change').map((e) => `${personKey(e)}|${e.label}|${e.start}`));
  const echo = (e: MonitorEvent) =>
    (e.kind === 'appeared' && moments.has(`${personKey(e)}|enter|${e.start}`)) || (e.kind === 'left' && moments.has(`${personKey(e)}|exit|${e.start}`));
  // a conversation has a row for each person; show it once, from the lower id's side
  const talkOnce = (e: MonitorEvent) => e.kind === 'conversation' && (partnerOf(e.label) ?? -1) > e.person;
  const rows = slice.events
    .filter((e) => ((e.kind === 'change' || e.kind === 'appeared' || e.kind === 'left') && !echo(e)) || talkOnce(e))
    .sort(live ? (a, b) => b.id - a.id : (a, b) => b.start - a.start || b.id - a.id)
    .slice(0, FEED);
  $('#feed-sub').textContent = live ? 'Newest first, as the monitor writes them' : 'Latest first';
  $('#feed-title').textContent = live ? 'Live moments' : 'Moments';
  const list = $('#feed');
  list.replaceChildren();
  const multi = slice.scope.length > 1;
  for (const [i, e] of rows.entries()) {
    const li = el('li', { class: `feed-item${state.fresh.has(e.id) ? ' is-new' : ''}` });
    if (i < 16) li.style.setProperty('--i', String(i));
    const icon = svg('svg', { width: 22, height: 22, viewBox: '0 0 22 22', 'aria-hidden': 'true', class: `feed-glyph k-${e.kind}` });
    if (e.kind === 'change') icon.append(moment(e.label, 11, 11, 5));
    else if (e.kind === 'conversation') icon.append(svg('circle', { cx: 6.5, cy: 11, r: 3.5 }), svg('circle', { cx: 15.5, cy: 11, r: 3.5 }));
    else icon.append(svg('circle', { cx: 11, cy: 11, r: 5 }));
    const text = el('p', { class: 'feed-text' });
    if (e.kind === 'conversation') {
      text.append(el('strong', {}, personName(e)), document.createTextNode(' and '), el('strong', {}, `P${partnerOf(e.label)}`),
        document.createTextNode(` were in conversation for ${dur(e.duration)}`));
    } else text.append(el('strong', {}, personName(e)), document.createTextNode(` ${feedText(e)}`));
    const meta = el('p', { class: 'feed-meta' }, multi ? `${e.source} · ${at(e.start)}` : at(e.start));
    const body = el('div');
    body.append(text, meta);
    li.append(icon, body);
    list.append(li);
  }
  $('#feed-empty').hidden = rows.length > 0;
  list.hidden = rows.length === 0;
}

/* ------------------------------------------------------------------ render: how time was spent */

const PART_NAMES: Record<string, string> = { unreadable: 'Posture not readable', none: 'No recognised activity', alone: 'Not in conversation' };
const partName = (k: string) => own(PART_NAMES, k) ?? label(k);

function renderSplit(slice: Slice) {
  const groups: { id: string; keys: string[]; rest: string }[] = [
    { id: 'split-posture', keys: [...POSTURES], rest: 'unreadable' },
    { id: 'split-activity', keys: [...ACTIVITIES], rest: 'none' },
    { id: 'split-talk', keys: ['conversation'], rest: 'alone' },
  ];
  const withTalk = (events: MonitorEvent[]) => {
    const totals = sumLabels(events);
    totals.conversation = [...talkTotalsOf(events).values()].reduce((n, v) => n + v, 0);
    return totals;
  };
  const partsOf = (g: (typeof groups)[number], totals: Record<string, number>, whole: number): [string, number][] => {
    const known = g.keys.reduce((n, k) => n + (totals[k] ?? 0), 0);
    return [...g.keys.map((k) => [k, totals[k] ?? 0] as [string, number]), [g.rest, Math.max(0, whole - known)]];
  };
  // the table twin keeps every camera's own lines
  const rows: [string, MonitorEvent[], Presence[]][] = [];
  if (slice.scope.length > 1) rows.push(['All cameras', slice.events, slice.presence]);
  for (const s of slice.scope.slice(0, SPLIT_ROWS)) rows.push([s, slice.cameras.get(s)!.events, slice.cameras.get(s)!.presence]);
  const tbody = $('#split-table tbody');
  tbody.replaceChildren();
  for (const g of groups) {
    for (const [name, events, presence] of rows) {
      const whole = presence.reduce((n, p) => n + (p.end - p.start), 0);
      for (const [key, value] of partsOf(g, withTalk(events), whole)) {
        const tr = el('tr');
        tr.append(el('td', {}, name), el('td', {}, partName(key)), el('td', { class: 'num' }, span(value)), el('td', { class: 'num' }, pct(value, whole)));
        tbody.append(tr);
      }
    }
  }
  // the figure: the cameras in view together, one printed line per label: a bar on a dotted leader,
  // the share and the time typed after it
  const totals = withTalk(slice.events);
  const whole = slice.presence.reduce((n, p) => n + (p.end - p.start), 0);
  for (const g of groups) {
    $('.split-rows', $(`#${g.id}`)).replaceChildren(...partsOf(g, totals, whole).map(([key, value], r) => {
      const row = el('div', { class: 'split-row' });
      row.style.setProperty('--k', String(r));
      const track = el('span', { class: 'split-track' });
      const fill = el('span', { class: `split-part c-${cls(key)}` });
      fill.style.width = `${whole ? (value / whole) * 100 : 0}%`;
      track.append(fill);
      hoverable(fill, () => [[pct(value, whole), partName(key)], [span(value), 'of time in view']], () => (slice.scope.length > 1 ? 'All cameras' : slice.scope[0] ?? ''));
      row.append(el('span', { class: 'split-name' }, partName(key)), track,
        el('span', { class: 'split-pct' }, whole ? pct(value, whole) : '–'), el('span', { class: 'split-time' }, value >= 1 ? span(value) : value > 0 ? '<1 s' : '–'));
      return row;
    }));
  }
}

/* ------------------------------------------------------------------ render: time in view */

function renderStays(slice: Slice) {
  const stays = staysOf(slice.presence);
  const body = $('#stays-table tbody');
  body.replaceChildren();
  for (const s of stays) {
    const tr = el('tr');
    tr.append(el('th', { scope: 'row' }, s.name), el('td', { class: 'num' }, String(s.left)), el('td', { class: 'num' }, String(s.stayed)));
    body.append(tr);
  }
  // drawn at once as well: inside the closed fold the observer reports nothing until it opens
  drawStays($('#stays-chart'), stays);
  observe($('#stays-chart'), () => drawStays($('#stays-chart'), stays));
}

/** Visit lengths as printed units: one square per visit in its range, filled when it ended, open when
 *  it was still going; a range with more visits than fit is drawn as a bar instead, its count typed. */
function drawStays(host: HTMLElement, stays: ReturnType<typeof staysOf>) {
  const width = host.clientWidth || fallbackWidth(host);
  if (!width) return;
  // the label column fits the longest range name (Fira Code at 14 px is 8.4 px a character)
  const ROWH = 26, U = 10, GAP = 3, COUNT = 34;
  const LABEL = Math.min(width * 0.34, Math.max(...stays.map((s) => s.name.length)) * 8.4 + 14);
  const room = Math.max(40, width - LABEL - COUNT);
  const fit = Math.floor((room + GAP) / (U + GAP));
  const most = Math.max(1, ...stays.map((s) => s.left + s.stayed));
  const asBars = most > fit;
  const H = stays.length * ROWH;
  const root = svg('svg', { width, height: H, viewBox: `0 0 ${width} ${H}`, 'aria-hidden': 'true' });
  stays.forEach((s, i) => {
    const y = i * ROWH + (ROWH - U) / 2;
    const n = s.left + s.stayed;
    const g = svg('g', { class: 'stay' });
    g.style.setProperty('--k', String(i));
    g.append(svg('rect', { x: 0, y: i * ROWH, width, height: ROWH, fill: 'transparent' }));
    g.append(svgText({ x: 0, y: y + U - 0.5, class: 'stay-row-label' }, s.name));
    let end = LABEL;
    if (!asBars) {
      for (let k = 0; k < n; k++) {
        const ux = LABEL + k * (U + GAP);
        g.append(k < s.left ? svg('rect', { x: ux, y, width: U, height: U, class: 'unit' })
          : svg('rect', { x: ux + 0.75, y: y + 0.75, width: U - 1.5, height: U - 1.5, class: 'unit unit--open' }));
      }
      if (!n) g.append(svg('line', { x1: LABEL, x2: LABEL + U, y1: y + U / 2, y2: y + U / 2, class: 'unit-none' }));
      end = LABEL + Math.max(1, n) * (U + GAP);
    } else {
      const wl = (s.left / most) * room, ws = (s.stayed / most) * room;
      if (s.left) g.append(svg('rect', { x: LABEL, y, width: Math.max(2, wl), height: U, class: 'unit' }));
      if (s.stayed) g.append(svg('rect', { x: LABEL + wl + 1.5, y: y + 0.75, width: Math.max(2, ws - 1.5), height: U - 1.5, class: 'unit unit--open' }));
      end = LABEL + wl + ws + GAP;
    }
    g.append(svgText({ x: end + 4, y: y + U - 0.5, class: 'bar-value' }, String(n)));
    hoverable(g, () => [[String(s.left), 'ended'], [String(s.stayed), 'still going, or the run stopped']], () => `Lasted ${s.name}`);
    root.append(g);
  });
  host.replaceChildren(root);
}

/* ------------------------------------------------------------------ render: cameras compared */

function renderSources(slice: Slice) {
  const section = $('#sources');
  section.hidden = slice.sources.length < 2 || state.source !== ALL;
  if (section.hidden) return;
  const cams = slice.sources.map((s) => slice.cameras.get(s)!);

  // heat strip: average people in view per interval, lined up by time into each video
  const longest = Math.max(...cams.map((c) => c.length));
  const size = [60, 120, 300, 600, 900, 1800, 3600].find((s) => longest / s <= 60) ?? 3600;
  const cols = Math.ceil(longest / size);
  const means = cams.map((c) => Array.from({ length: cols }, (_, i) =>
    i * size < c.length ? windowOf(c.occupancy, i * size, Math.min(c.length, (i + 1) * size)).mean : -1));
  const top = Math.max(0.001, ...means.flat());
  const busiestCell = means.flat().indexOf(Math.max(...means.flat()));
  const heat = $('#heat');
  heat.replaceChildren();
  heat.style.setProperty('--cols', String(cols));
  heat.setAttribute('role', 'img');
  heat.setAttribute('aria-label', `Average people in view per ${span(size)} for each camera; the table below lists each camera's figures.`);
  cams.forEach((c, r) => {
    const row = el('div', { class: 'heat-row' });
    row.append(el('span', { class: 'heat-name mono' }, c.source));
    const cells = el('div', { class: 'heat-cells' });
    means[r].forEach((m, i) => {
      const cell = el('span', { class: m < 0 ? 'heat-cell is-out' : r * cols + i === busiestCell ? 'heat-cell is-peak' : 'heat-cell' });
      cell.style.setProperty('--c', String(i));
      if (m >= 0) {
        // the dot's area, not its width, follows the average: a printed halftone
        cell.style.setProperty('--d', `${(2 + Math.sqrt(m / top) * 16).toFixed(1)}px`);
        hoverable(cell, () => [[m.toFixed(1), 'people in view on average']], () => `${c.source} · ${clock(i * size)} – ${clock(Math.min(c.length, (i + 1) * size))}`);
      }
      cells.append(cell);
    });
    row.append(cells);
    heat.append(row);
  });
  const axis = el('div', { class: 'heat-row heat-axis', 'aria-hidden': 'true' });
  axis.append(el('span'));
  const ticks = el('div', { class: 'heat-ticks' });
  for (const t of niceTicks(longest, 6)) {
    const tick = el('span', {}, clock(t));
    tick.style.left = `${(t / (cols * size)) * 100}%`;
    ticks.append(tick);
  }
  axis.append(ticks);
  const key = el('div', { class: 'heat-key', 'aria-hidden': 'true' });
  key.append(el('span', {}, `By time into each video, not clock time; one dot per ${span(size)}:`), el('i', { class: 'kdot kdot--s' }), el('span', {}, 'few'), el('i', { class: 'kdot' }), el('span', {}, `${top.toFixed(1)} people on average`));
  heat.append(axis, key);
  // the heat strip's table twin: one row per interval, one mean per camera
  const thead = $('#heat-table thead');
  const headRow = el('tr');
  headRow.append(el('th', { scope: 'col', class: 'num' }, 'From'), el('th', { scope: 'col', class: 'num' }, 'To'),
    ...cams.map((c) => el('th', { scope: 'col', class: 'num' }, c.source)));
  thead.replaceChildren(headRow);
  const heatBody = $('#heat-table tbody');
  heatBody.replaceChildren(...Array.from({ length: cols }, (_, i) => {
    const tr = el('tr');
    tr.append(el('td', { class: 'num' }, clock(i * size)), el('td', { class: 'num' }, clock((i + 1) * size)),
      ...means.map((row) => el('td', { class: 'num' }, row[i] < 0 ? '–' : row[i].toFixed(1))));
    return tr;
  }));
  $('#sources-sub').textContent = 'Pick a camera to filter.';

  const body = $('#sources-table tbody');
  body.replaceChildren();
  for (const c of cams) {
    const totals = sumLabels(c.events);
    const inView = c.presence.reduce((n, p) => n + (p.end - p.start), 0);
    const moments = countMoments(c.events);
    const peak = peakOf(c.occupancy);
    const tr = el('tr');
    const pick = el('button', { type: 'button', class: 'link-btn' }, c.source);
    pick.addEventListener('click', () => { state.source = c.source; render(); $('#f-source').focus(); });
    const name = el('th', { scope: 'row' });
    name.append(pick);
    tr.append(name, el('td', { class: 'num' }, dur(c.length)), el('td', { class: 'num' }, String(c.presence.length)),
      el('td', { class: 'num' }, `${peak.n}${peak.n ? ` at ${at(peak.t)}` : ''}`),
      el('td', { class: 'num' }, c.presence.length ? span(median(c.presence.map((p) => p.end - p.start))) : '–'),
      el('td', { class: 'num' }, pct(totals.sitting ?? 0, inView)), el('td', { class: 'num' }, pct(totals.working ?? 0, inView)),
      el('td', { class: 'num' }, `${moments.enter} · ${moments.exit}`));
    body.append(tr);
  }
}

/* ------------------------------------------------------------------ render: per-person timelines */

const ROW = 34;
const LANE_POSTURE = 14;
const LANE_ACTIVITY = 6;
const LANE_TALK = 27;
const GUTTER = 56;
const AXIS = 26;
const OCC = 56;

function renderCameras(slice: Slice) {
  const host = $('#cameras-host');
  // keep keyboard focus on the same toggle or person row through the re-render
  const active = document.activeElement as HTMLElement | null;
  const focusToggle = active?.closest('.camera-head button') ? (active as HTMLElement).dataset.source : undefined;
  const row = (active as Element | null)?.closest?.('.person-row');
  if (row && host.contains(row)) pendingRowFocus = row.getAttribute('data-key');
  host.replaceChildren();
  const shown = state.showAllCameras ? slice.scope : slice.scope.slice(0, CAMERA_CARDS);
  shown.forEach((s, i) => host.append(cameraCard(slice.cameras.get(s)!, i)));
  if (!host.offsetParent) for (const chart of host.querySelectorAll<HTMLElement>('.camera-chart')) firstDraw.get(chart)?.();
  if (focusToggle !== undefined) {
    [...host.querySelectorAll<HTMLButtonElement>('.camera-head button')].find((b) => b.dataset.source === focusToggle)?.focus({ preventScroll: true });
  }
  const more = $<HTMLButtonElement>('#cameras-more');
  more.hidden = slice.scope.length <= CAMERA_CARDS || state.showAllCameras;
  ($('.more__label', more) ?? more).textContent = `Show all ${slice.scope.length} cameras`;
  $('#cams-count').textContent = plural(slice.scope.length, 'camera');
}

function cameraCard(cam: Camera, index: number) {
  const { source, events, presence, length } = cam;
  const titleId = `cam-title-${index}`;
  const card = el('figure', { class: 'camera', 'aria-labelledby': titleId });
  card.style.setProperty('--k', String(index));
  const head = el('figcaption', { class: 'camera-head' });
  const title = el('h3', { id: titleId }, source);
  const meta = el('p', {},
    `${plural(presence.length, 'visit')} · ${dur(length)} ${state.origin === 'live' ? 'so far' : 'recorded'}`);
  const toggle = el('button', { class: 'btn btn-outline btn-sm lock-on', type: 'button', 'aria-pressed': 'false', 'aria-describedby': titleId, 'data-cursor': 'table' }, 'Table view');
  // every button says what happens with an icon too (the gate's rule for the static page)
  const icon = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  icon.append(svg('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }), svg('path', { d: 'M3 10h18M3 15h18M9 4v16' }));
  toggle.prepend(icon);
  toggle.dataset.source = source;
  head.append(title, meta, toggle);
  card.append(head);

  const chart = el('div', { class: 'camera-chart' });
  const tableWrap = el('div', { class: 'table-wrap twin-table', hidden: '', tabindex: '0', role: 'region', 'aria-label': `${source}: every event as a table` });
  card.append(chart, tableWrap);
  const setTable = (on: boolean) => {
    tableWrap.hidden = !on;
    chart.hidden = on;
    toggle.setAttribute('aria-pressed', String(on));
    if (on) state.cameraTables.add(source); else state.cameraTables.delete(source);
    if (on && !tableWrap.childElementCount) tableWrap.append(cameraTable(events, presence));
  };
  toggle.addEventListener('click', () => setTable(tableWrap.hidden !== false));
  if (state.cameraTables.has(source)) setTable(true);
  const draw = () => drawCamera(chart, events, presence, length);
  observe(chart, draw);
  firstDraw.set(chart, draw);
  return card;
}

/** ResizeObserver reports only boxes that are rendered: a chart in a closed tab is drawn once by hand. */
const firstDraw = new WeakMap<HTMLElement, () => void>();

/** A chart in a tab that is not showing yet is drawn at the width it will have, so it is there to
 *  read (and to count) the moment its tab opens; the tab's resize then redraws it exactly. */
function fallbackWidth(host: HTMLElement) {
  const box = host.closest<HTMLElement>('.dsec');
  if (!box || !box.clientWidth) return 0;
  const cs = getComputedStyle(box);
  return Math.max(0, Math.floor(box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
}

function drawCamera(host: HTMLElement, events: MonitorEvent[], presence: Presence[], length: number) {
  const width = host.clientWidth || fallbackWidth(host);
  if (!width) return;
  const plot = width - GUTTER - 8;
  const x = (t: number) => GUTTER + (t / length) * plot;
  const height = OCC + 12 + presence.length * ROW + AXIS;
  const root = svg('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'group',
    'aria-label': `People in view and what each did, over ${dur(length)}. Each person row can be focused; Table view lists every value.` });

  // grid + axis
  const ticks = niceTicks(length, Math.max(2, Math.floor(plot / 90)));
  const grid = svg('g', { class: 'grid' });
  for (const t of ticks) {
    grid.append(svg('line', { x1: x(t), x2: x(t), y1: 0, y2: height - AXIS }));
    grid.append(svgText({ x: x(t), y: height - 8, 'text-anchor': 'middle', class: 'axis-text' }, at(t, length < 1200)));
  }
  grid.append(svg('line', { class: 'baseline', x1: GUTTER, x2: GUTTER + plot, y1: height - AXIS, y2: height - AXIS }));
  root.append(grid);

  // occupancy strip: people in view over time, a single series, step area
  const steps = occupancyOf(presence);
  const peak = Math.max(1, ...steps.map(([, n]) => n));
  const y = (n: number) => OCC - 4 - (n / peak) * (OCC - 22); // peak sits below the lane label
  const occ = svg('g', { class: 'occupancy' });
  occ.append(svg('line', { class: 'baseline', x1: GUTTER, x2: GUTTER + plot, y1: y(0), y2: y(0) }),
    svgText({ x: GUTTER - 8, y: y(peak) + 4, 'text-anchor': 'end', class: 'axis-text' }, String(peak)),
    svgText({ x: GUTTER - 8, y: y(0) + 4, 'text-anchor': 'end', class: 'axis-text' }, '0'));
  if (steps.length) {
    let d = `M${x(0)},${y(0)}`;
    let prev = 0;
    for (const [t, n] of steps) { d += ` L${x(t)},${y(prev)} L${x(t)},${y(n)}`; prev = n; }
    d += ` L${x(length)},${y(prev)}`;
    occ.append(svg('path', { d: `${d} L${x(length)},${y(0)} Z`, class: 'occ-area' }));
    occ.append(svg('path', { d, class: 'occ-line' }));
  }
  occ.append(svgText({ x: GUTTER, y: 10, class: 'lane-label' }, 'People in view'));
  // crosshair: snaps to the pointer's time and reads the count there
  const hair = svg('line', { class: 'crosshair', y1: 14, y2: height - AXIS, visibility: 'hidden' });
  const hit = svg('rect', { x: GUTTER, y: 0, width: plot, height: OCC, fill: 'transparent' });
  hit.addEventListener('pointermove', (e) => {
    const ev = e as PointerEvent;
    const box = root.getBoundingClientRect();
    const t = Math.min(length, Math.max(0, ((ev.clientX - box.left - GUTTER) / plot) * length));
    const n = valueAt(steps, t);
    hair.setAttribute('x1', String(x(t)));
    hair.setAttribute('x2', String(x(t)));
    hair.setAttribute('visibility', 'visible');
    showTip(hit, ev.clientX, ev.clientY, [[String(n), n === 1 ? 'person in view' : 'people in view']], at(t));
  });
  hit.addEventListener('pointerleave', () => { hair.setAttribute('visibility', 'hidden'); hideTip(); });
  occ.append(hit);
  root.append(occ);

  // one row per person: posture lane, activity lane beneath, moments as glyphs
  const byPerson = new Map<string, MonitorEvent[]>();
  for (const e of events) byPerson.set(personKey(e), [...(byPerson.get(personKey(e)) ?? []), e]);
  const totals = totalsOf(events);

  presence.forEach((p, i) => {
    const top = OCC + 12 + i * ROW;
    const mine = byPerson.get(personKey(p)) ?? [];
    const t0 = totals.get(personKey(p)) ?? {};
    const talked = talkTotalsOf(mine).get(personKey(p)) ?? 0;
    const spoken = [`${personName(p)}, in view ${at(p.start)} to ${at(p.end)}`,
      ...[...POSTURES, ...ACTIVITIES].filter((k) => t0[k]).map((k) => `${label(k)} ${span(t0[k])}`),
      ...(talked ? [`in conversation ${span(talked)}`] : [])].join(', ');
    const row = svg('g', { class: 'person-row', tabindex: 0, role: 'img', 'aria-label': spoken, 'data-key': `${p.source}|${p.person}` });
    row.append(svg('rect', { class: 'row-hit', x: 0, y: top, width, height: ROW, fill: 'transparent' }));
    row.append(svgText({ x: GUTTER - 8, y: top + 12, 'text-anchor': 'end', class: 'row-label' }, personName(p)));
    // presence span as a hairline, so a gap in posture still shows they were there
    row.append(svg('line', { class: 'presence', x1: x(p.start), x2: x(p.end), y1: top + 1 + LANE_POSTURE / 2, y2: top + 1 + LANE_POSTURE / 2 }));

    for (const e of mine) {
      if (e.kind !== 'posture' && e.kind !== 'activity') continue;
      const isPosture = e.kind === 'posture';
      const w = Math.max(1.5, x(e.end) - x(e.start) - 1);
      const seg = svg('rect', {
        x: x(e.start) + 0.5, width: w, rx: isPosture ? 3 : 2,
        y: isPosture ? top + 1 : top + 3 + LANE_POSTURE, height: isPosture ? LANE_POSTURE : LANE_ACTIVITY,
        class: `seg-bar c-${cls(e.label)}`,
      });
      hoverable(seg, () => [[span(e.duration), label(e.label)], [`${at(e.start)} – ${at(e.end)}`, base ? 'clock time' : 'from the start of the video or live run']], () => `${personName(p)} · ${p.source}`);
      row.append(seg);
    }
    for (const [a, b] of talkSpansOf(mine).get(personKey(p)) ?? []) {
      const who = mine.filter((e) => e.kind === 'conversation' && e.start < b && e.end > a).map((e) => e.label.replace(/^with /, ''));
      const line = svg('line', { class: 'talk-seg', x1: x(a) + 2, x2: Math.max(x(a) + 2, x(b) - 2), y1: top + LANE_TALK, y2: top + LANE_TALK });
      const g = svg('g', { class: 'talk' });
      g.append(svg('rect', { x: x(a), y: top + LANE_TALK - 5, width: Math.max(4, x(b) - x(a)), height: 10, fill: 'transparent' }), line);
      hoverable(g, () => [[span(b - a), `in conversation with ${[...new Set(who)].join(', ')}`], [`${at(a)} – ${at(b)}`, base ? 'clock time' : 'from the start of the video or live run']], () => `${personName(p)} · ${p.source}`);
      row.append(g);
    }
    for (const e of mine) {
      if (e.kind !== 'change') continue;
      const g = moment(e.label, x(e.start), top + 1 + LANE_POSTURE / 2);
      hoverable(g, () => [[at(e.start), label(e.label)]], () => `${personName(p)} · ${p.source}`);
      row.append(g);
    }
    hoverable(row, () => [
      [`${at(p.start)} – ${at(p.end)}`, p.left ? 'in view' : state.origin === 'live' ? 'in view, still going (or the run stopped)' : 'in view until the recording ended'],
      ...[...POSTURES, ...ACTIVITIES].filter((k) => t0[k]).map((k) => [span(t0[k]), label(k)] as [string, string]),
      ...(talked ? [[span(talked), 'in conversation'] as [string, string]] : []),
    ], () => personName(p));
    root.append(row);
  });

  root.append(hair);
  // keep keyboard focus on the same person row through a redraw (a resize, or a re-render of the cards)
  const focused = (document.activeElement as Element | null)?.closest?.('.person-row')?.getAttribute('data-key');
  const want = focused && host.contains(document.activeElement) ? focused : pendingRowFocus;
  host.replaceChildren(root);
  const target = want ? (root.querySelector(`.person-row[data-key="${CSS.escape(want)}"]`) as SVGGElement | null) : null;
  if (target) { target.focus({ preventScroll: true }); pendingRowFocus = null; }
}

/** enter ▶, exit ◀ (outlined), sit down ▼, stand up ▲ -- shape carries identity, not colour */
function moment(kind: string, cx: number, cy: number, s = 5.5) {
  const g = svg('g', { class: `moment m-${cls(kind)}` });
  const points: Record<string, string> = {
    enter: `${cx - s},${cy - s} ${cx + s},${cy} ${cx - s},${cy + s}`,
    exit: `${cx + s},${cy - s} ${cx - s},${cy} ${cx + s},${cy + s}`,
    'sit down': `${cx - s},${cy - s} ${cx + s},${cy - s} ${cx},${cy + s}`,
    'stand up': `${cx - s},${cy + s} ${cx + s},${cy + s} ${cx},${cy - s}`,
  };
  g.append(svg('circle', { cx, cy, r: 12, fill: 'transparent' }));
  g.append(svg('polygon', { points: points[kind] ?? points.enter }));
  return g;
}

function cameraTable(events: MonitorEvent[], presence: Presence[]) {
  const table = el('table', { class: 'data' });
  table.append(el('caption', { class: 'sr-only' }, 'Every posture, activity and moment, per person'));
  const head = el('tr');
  for (const h of ['Person', 'In view', 'Event', 'From', 'To', 'Length']) head.append(el('th', { scope: 'col' }, h));
  const thead = el('thead');
  thead.append(head);
  table.append(thead);
  const body = el('tbody');
  for (const p of presence) {
    for (const e of events.filter((ev) => ev.person === p.person && ['posture', 'activity', 'change', 'conversation'].includes(ev.kind))) {
      const tr = el('tr');
      tr.append(
        el('td', {}, personName(p)), el('td', {}, `${at(p.start)} – ${at(p.end)}`), el('td', {}, e.kind === 'conversation' ? describe(e) : label(e.label)),
        el('td', { class: 'num' }, at(e.start)), el('td', { class: 'num' }, e.kind === 'change' ? '' : at(e.end)),
        el('td', { class: 'num' }, e.kind === 'change' ? '' : span(e.duration)));
      body.append(tr);
    }
  }
  table.append(body);
  return table;
}

/* ------------------------------------------------------------------ render: right now */

let stage: LiveStage | null = null;
let stageOn = true;
let stageRaf = 0;
let simStart = 0;
let sideAt = 0;
/** what the side panel last showed, so it follows the stage the moment a count changes */
let sideKey = '';
/** while Right now is paused: the clock its last frame was drawn at, and when the pause began */
let frozenAt = 0;
let pausedSince = 0;

const nowVisible = () => state.origin === 'sample' || (state.origin === 'live' && state.now.sources.length > 0);
/** Right now holds still: its own Pause, or the live log's "Pause updates" */
const nowFrozen = () => state.now.paused || (state.origin === 'live' && state.live.paused);

/** The source the live view shows: the camera picked, else the first fresh one. */
/** The sample's clock (s): under reduced motion it moves once a second instead of gliding; a pause
 *  stops it, and it carries on from the same moment afterwards. */
function simTime(at: number) {
  const t = ((state.now.paused ? pausedSince : at) - simStart) / 1000;
  return reduceMotion() ? Math.floor(t) : t;
}

function nowSource(at = performance.now()): LiveSource | null {
  if (state.origin === 'sample') return simulatedLive(simTime(at));
  const list = state.now.sources;
  return list.find((x) => x.source === state.now.pick) ?? list[0] ?? null;
}

/** The counts the stage and the side panel both show; when they change the side redraws at once. */
const countsKey = (src: LiveSource) => {
  const c = countsOf(src);
  return `${src.source}|${c.inView}|${c.arriving}|${c.sitting}|${c.standing}|${c.walking}|${c.unreadable}|${c.working}|${c.using_phone}|${c.on_call}|${c.talking}|${src.people.map((p) => `${p.id}${p.moment ?? ''}`).join(',')}`;
};

/** The log's context for Right now (most at once on that camera), worked out once per log change,
 *  not twice a second. */
let contextCache = { key: '', most: { t: 0, n: 0 } };
function nowContext(src: LiveSource) {
  const key = `${state.origin}|${state.events.length}|${src.source}|${src.session}`;
  if (contextCache.key !== key) {
    const cam = state.events.filter((e) => e.source === src.source && (state.origin === 'sample' || e.session === src.session));
    contextCache = { key, most: cam.length ? peakOf(occupancyOf(presenceFor(cam))) : { t: 0, n: 0 } };
  }
  return contextCache.most;
}

/** A video source counts as finished only when its last frame reached the end; a cancel, a crash
 *  or q stops it early, and then only the rows that had already ended are in the log. */
function videoFinished(src: LiveSource) {
  const job = state.job.job;
  if (job && job.source === src.source && job.status !== 'running' && job.status !== 'uploading') return job.status === 'done';
  return src.t !== null && src.duration !== null && src.t >= src.duration - 2;
}

function setNowPaused(paused: boolean) {
  const now = performance.now();
  if (paused === state.now.paused) return;
  if (paused) { pausedSince = now; frozenAt = now; }
  else if (state.origin === 'sample') simStart += now - pausedSince; // carry on from the same moment
  state.now.paused = paused;
  $('#now-pause').setAttribute('aria-pressed', String(paused));
  syncFrozen();
  if (!paused) {
    const src = nowSource();
    setStage(src, performance.now(), 1);
    renderNow(src);
  }
  stageLoop();
}

/** The dot and the arcs stop with the view: Right now's Pause, or Pause updates in live mode. */
function syncFrozen() {
  const frozen = nowFrozen();
  const section = $('#now');
  if (frozen) { section.dataset.paused = 'true'; if (!frozenAt) frozenAt = performance.now(); }
  else { delete section.dataset.paused; frozenAt = 0; }
}

const STAT_ROWS: { key: keyof ReturnType<typeof countsOf>; name: string; swatch: string; gap?: boolean }[] = [
  { key: 'working', name: 'At a computer', swatch: 'swatch c-working' },
  { key: 'using_phone', name: 'On the phone', swatch: 'swatch c-using-phone' },
  { key: 'on_call', name: 'On a call', swatch: 'swatch c-on-call' },
  { key: 'talking', name: 'In conversation', swatch: 'swatch swatch--talk', gap: true },
];

function nowState(src: LiveSource) {
  if (state.origin === 'sample') return 'sample';
  return !src.running ? 'stopped' : src.stale ? 'stale' : 'live';
}

function renderNow(src: LiveSource | null) {
  syncFrozen();
  const section = $('#now');
  section.hidden = !nowVisible() || !src;
  $('#nav-now').hidden = section.hidden;
  if (section.hidden || !src) return;
  const mode = nowState(src);
  section.dataset.state = mode;
  const counts = countsOf(src);

  // one tab per camera when the monitor runs on several
  const cams = $('#now-cams');
  const names = state.origin === 'live' ? state.now.sources.map((x) => x.source) : [];
  cams.hidden = names.length < 2;
  if (!cams.hidden && cams.dataset.names !== names.join('|')) {
    cams.dataset.names = names.join('|');
    cams.replaceChildren(...names.map((n) => {
      const b = el('button', { type: 'button', 'aria-pressed': 'false' }, n);
      b.addEventListener('click', () => {
        state.now.pick = n;
        const next = nowSource();
        setStage(next, performance.now(), 1);
        renderNow(next);
        announce(`Live view shows ${n}.`);
      });
      return b;
    }));
  }
  for (const b of cams.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.textContent === src.source));

  const age = src.age;
  const video = !src.camera && mode !== 'sample';
  // a video stopped before its end (Cancel, q, a crash) is not "finished": say where it stopped
  const finished = video && mode === 'stopped' && videoFinished(src);
  const stoppedAt = src.t !== null && src.duration ? `${clock(src.t)} of ${clock(src.duration)}` : src.t !== null ? clock(src.t) : '';
  const into = video && src.t !== null && src.duration ? ` · ${clock(src.t)} of ${clock(src.duration)} into the video` : '';
  const ago = `${age < 90 ? `${Math.round(age)} s` : span(age)} ago`;
  const meta = mode === 'sample' ? `${src.source} · simulated sample, not a recording`
    : mode === 'stopped' ? `${src.source} · ${finished ? 'finished' : video && stoppedAt ? `stopped at ${stoppedAt}` : 'stopped'} ${ago}`
    : mode === 'stale' ? `${src.source} · no update for ${span(age)}; the monitor may have stopped`
    : `${src.source}${into} · updated ${age < 1 ? 'just now' : `${Math.round(age)} s ago`}${src.fps ? ` · ${src.fps.toFixed(1)} frames a second` : ''}`;
  // the camera id is data (Fira Code); the words around it are not
  $('#now-meta').replaceChildren(el('span', { class: 'mono' }, src.source), document.createTextNode(meta.slice(src.source.length)));
  $('#now-chip').textContent = { sample: 'Simulated', live: video ? 'Video' : 'Live', stale: 'No update', stopped: finished ? 'Finished' : 'Stopped' }[mode];
  // the simulated people move with captured human motion: its credit sits beside "Simulated"
  const caption = $('#now-caption');
  const kind = mode === 'sample' ? 'sample' : 'monitor';
  if (caption.dataset.kind !== kind) {
    caption.dataset.kind = kind;
    if (kind === 'sample') {
      caption.replaceChildren('People posed from their body points in 3D. No image reaches this page. Motion from the ',
        el('a', { href: 'https://mocap.cs.cmu.edu/', target: '_blank', rel: 'noopener' }, 'CMU Graphics Lab Motion Capture Database'),
        '; 3D people by Quaternius (CC0).');
    } else caption.replaceChildren('Stick figures drawn from body points. No image reaches this page.');
  }
  const idle = $('#now-idle');
  idle.hidden = mode === 'live' || mode === 'sample' ? counts.inView + counts.arriving > 0 : false;
  const last = new Date(Date.now() - age * 1000);
  idle.textContent = finished ? 'The video was processed to its end. The log below holds the run.'
    : mode === 'stopped' && video ? `Stopped${stoppedAt ? ` at ${stoppedAt}` : ''}, before the end of the video. Rows for what had already ended are in the log; anything still going was not saved.`
    : mode === 'stopped' ? `The monitor stopped at ${hhmm(last)}. Start it again to see who is in view.`
    : mode === 'stale' ? `No update since ${hhmm(last)}:${two(last.getSeconds())}. Waiting for the monitor…` : 'Nobody in view right now';

  const big = $('#now-in');
  if (big.textContent !== String(counts.inView)) {
    big.textContent = String(counts.inView);
    if (!reduceMotion()) { big.classList.remove('is-rolling'); void big.offsetWidth; big.classList.add('is-rolling'); }
  }
  $('#now-unit').textContent = counts.inView === 1 ? 'person in view' : 'people in view';
  // the context comes from the log of the same camera: the most at once so far, and since when
  const most = nowContext(src);
  const since = state.origin === 'live' && src.camera ? sessionDate(src.session) : null;
  const context = $('#now-context');
  context.hidden = !most.n && !since;
  context.replaceChildren();
  if (most.n) {
    const start = since;
    const when = start ? (() => { const d = new Date(start.getTime() + most.t * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}`; })() : clock(most.t);
    context.append(document.createTextNode(`Most at once ${state.origin === 'live' ? 'so far' : 'in the run'}: ${most.n} at `), el('b', {}, when));
  }
  if (since) context.append(document.createTextNode(`${most.n ? ' · ' : ''}running since `), el('b', {}, `${two(since.getHours())}:${two(since.getMinutes())}`));
  const legend = $('#now-plegend');
  legend.replaceChildren(...(['sitting', 'standing', 'walking', 'unreadable'] as const)
    .filter((k) => k !== 'unreadable' || counts.unreadable)
    .map((k) => {
      const item = el('span', { class: counts[k] ? '' : 'is-zero', 'data-key': k });
      item.append(el('i', { class: `swatch c-${k}`, 'aria-hidden': 'true' }), el('b', {}, String(counts[k])),
        document.createTextNode(` ${k === 'unreadable' ? 'posture unclear' : k}`));
      return item;
    }));
  const arriving = $('#now-arriving');
  arriving.hidden = !counts.arriving;
  arriving.textContent = `+ ${counts.arriving} just arrived, counted once the monitor is sure`;
  for (const k of ['sitting', 'standing', 'walking', 'unreadable'] as const) {
    ($(`#now-bar-${k}`) as HTMLElement).style.flexGrow = String(counts[k]);
  }

  const stats = $('#now-stats');
  if (!stats.childElementCount) {
    for (const r of STAT_ROWS) {
      const row = el('div', { class: `now-stat${r.gap ? ' now-stat--gap' : ''}`, 'data-key': r.key });
      const dt = el('dt');
      dt.append(el('span', { class: r.swatch, 'aria-hidden': 'true' }), document.createTextNode(r.name));
      row.append(dt, el('dd', {}, '0'));
      stats.append(row);
    }
  }
  for (const r of STAT_ROWS) {
    const dd = $(`.now-stat[data-key="${r.key}"] dd`, stats);
    const n = counts[r.key];
    dd.textContent = r.key === 'talking' && n ? `${n} · ${plural(counts.conversations, 'pair')}` : String(n);
    dd.parentElement!.classList.toggle('is-zero', !n);
  }

  // who is in view, keyed by id so rows stay put between updates
  const list = $('#now-people');
  const people = [...src.people].sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || a.id - b.id);
  const rows = new Map([...list.children].map((li) => [(li as HTMLElement).dataset.id!, li as HTMLElement]));
  const keep = new Set<string>();
  for (const [i, p] of people.entries()) {
    const id = String(p.id);
    keep.add(id);
    let li = rows.get(id);
    if (!li) {
      li = el('li', { class: 'np', 'data-id': id });
      // the row and the figure light up together
      // the row and the figure light up together, and the figure's card opens in the stage; on a
      // touch screen a tap does it (and the next tap closes it)
      li.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') pickPerson(p.id); });
      li.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') pickPerson(null); });
      li.addEventListener('click', () => { if (matchMedia('(hover: none)').matches) pickPerson(stage?.hover === p.id ? null : p.id); });
    }
    fillPerson(li, p);
    // move a row only when the order changed, so a row under the pointer is not taken out and put back
    if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null);
  }
  for (const [id, li] of rows) if (!keep.has(id)) li.remove();
  $('#now-list-title').textContent = people.length ? 'Who is in view' : 'Nobody in view';
  updateTape(src);

  const said = `${mode}:${src.source}`;
  if (state.now.said && said !== state.now.said && mode !== 'sample') {
    announce(mode === 'live' ? `Live view: ${plural(counts.inView, 'person', 'people')} in view on ${src.source}.`
      : mode === 'stopped' ? `The monitor stopped on ${src.source}.` : `No update from ${src.source} for a while.`);
  }
  state.now.said = said;
}

function fillPerson(li: HTMLElement, p: LivePerson) {
  li.classList.toggle('is-new', !p.confirmed);
  const id = el('span', { class: 'np__id' }, `P${p.id}`);
  const body = el('span', { class: 'np__body' });
  const line = el('span', { class: 'np__line' });
  if (!p.confirmed) {
    line.append(el('strong', {}, 'Just arrived'), document.createTextNode(' · not counted yet'));
  } else {
    line.append(el('span', { class: `swatch c-${p.posture ?? 'unreadable'}`, 'aria-hidden': 'true' }),
      el('strong', {}, p.posture ? label(p.posture) : 'Posture unclear'), document.createTextNode(` for ${dur(p.postureS)}`));
  }
  const sub: string[] = [];
  if (p.activity) sub.push(`${label(p.activity)} · ${dur(p.activityS ?? 0)}`);
  if (p.with.length) sub.push(`with ${p.with.map((i) => `P${i}`).join(', ')}`);
  sub.push(`in view ${dur(p.inViewS)}`);
  body.append(line, el('span', { class: 'np__sub' }, sub.join(' · ')));
  li.replaceChildren(id, body);
  if (p.moment) li.append(el('span', { class: 'np__moment' }, p.moment === 'sit down' ? 'Sat down' : 'Stood up'));
  // the row is read as it is shown, durations included (no shorter label over it)
}

function litRow(id: number | null) {
  for (const li of document.querySelectorAll<HTMLElement>('#now-people .np')) li.classList.toggle('is-lit', li.dataset.id === String(id));
}

/* ------------------------------------------------------------------ the card in the stage */

/** what the stage was last given: the card reads the very snapshot the figures are drawn from */
let stageSrc: LiveSource | null = null;
function setStage(src: LiveSource | null, now: number, glide: number) {
  stageSrc = src;
  stage?.set(src, now, glide);
}

/** Point at someone (pointer over a figure or a row, or a tap): the figure gets the tracker's box,
 *  its row lights up, and their card opens beside them inside the stage. */
function pickPerson(id: number | null) {
  if (!stage || id === stage.hover) return;
  stage.hover = id;
  litRow(id);
  // a still stage (paused, reduced motion between steps) is drawn again for the box, and the card placed
  if (nowFrozen()) stageLoop(); else placeCard(performance.now());
}

const CARD_ACTIVITY: Record<string, string> = { working: 'At a computer', using_phone: 'On the phone', on_call: 'On a call' };

/** The card's words, written only when one of them changes (the sample updates many times a second). */
function fillCard(card: HTMLElement, p: LivePerson) {
  // a new person: the corners lock on again (CSS, not under reduced motion)
  if (card.dataset.id !== String(p.id)) {
    card.dataset.id = String(p.id);
    card.classList.remove('is-new');
    void card.offsetWidth;
    card.classList.add('is-new');
  }
  const key = [p.id, p.confirmed, p.posture, dur(p.postureS), p.activity, dur(p.activityS ?? 0), p.with.join(','), dur(p.inViewS), p.moment].join('|');
  if (card.dataset.key === key) return;
  card.dataset.key = key;
  card.style.setProperty('--card-c', p.confirmed && p.posture ? `var(--c-${p.posture})` : 'var(--c-neutral)');
  $('.now-card__id', card).textContent = `P${p.id}`;
  $('.now-card__posture', card).textContent = !p.confirmed ? 'Just arrived'
    : `${p.posture ? label(p.posture) : 'Posture unclear'} · ${dur(p.postureS)}`;
  $('.now-card__activity', card).textContent = !p.confirmed ? 'Counted once the monitor is sure'
    : p.activity ? `${own(CARD_ACTIVITY, p.activity) ?? label(p.activity)} · ${dur(p.activityS ?? 0)}` : 'No activity marked';
  $('.now-card__with', card).textContent = p.with.length ? `In conversation with ${p.with.map((i) => `P${i}`).join(', ')}` : '';
  $('.now-card__time', card).textContent = `in view ${dur(p.inViewS)}`;
  $('.now-card__moment', card).textContent = p.moment === 'sit down' ? '▼ Sat down' : p.moment === 'stand up' ? '▲ Stood up' : '';
}

/** Put the card beside its person, inside the stage: right of them, else left, else above their
 *  label, else under their feet; whichever covers them least and covers the fewest others. */
function placeCard(now: number) {
  const card = $('#now-card');
  const id = stage?.hover ?? null;
  const p = id === null || !stageSrc ? null : stageSrc.people.find((x) => x.id === id) ?? null;
  const boxes = p && stage ? stage.boxesAt(now) : null;
  const box = p && boxes ? boxes.get(p.id) : undefined;
  if (!p || !box || !boxes || $('#now').hidden) {
    if (!card.hidden) { card.hidden = true; card.dataset.key = ''; card.dataset.id = ''; }
    return;
  }
  fillCard(card, p);
  card.hidden = false;
  const canvas = $<HTMLCanvasElement>('#now-canvas');
  const W = canvas.clientWidth, H = canvas.clientHeight;
  // a phone-sized stage has no room beside anyone: the card docks along its foot instead
  const docked = W < 560;
  card.classList.toggle('is-docked', docked);
  if (docked) {
    card.style.transform = `translate(6px, ${Math.round(Math.max(6, H - card.offsetHeight - 6))}px)`;
    return;
  }
  const w = card.offsetWidth, h = card.offsetHeight;
  // the top 40 px carry the camera's name and the count
  const top = Math.min(40, Math.max(6, H - h - 6));
  const clampX = (x: number) => Math.min(Math.max(6, x), Math.max(6, W - w - 6));
  const clampY = (y: number) => Math.min(Math.max(top, y), Math.max(top, H - h - 6));
  type B = { x1: number; y1: number; x2: number; y2: number };
  const cover = (x: number, y: number, b: B) => Math.max(0, Math.min(x + w, b.x2) - Math.max(x, b.x1)) * Math.max(0, Math.min(y + h, b.y2) - Math.max(y, b.y1));
  const others = [...boxes].filter(([k]) => k !== p.id).map(([, b]) => b);
  const gap = Math.max(10, Math.min(18, W * 0.015));
  const tries: [number, number][] = [
    [box.x2 + gap, box.y1 + 4],
    [box.x1 - gap - w, box.y1 + 4],
    [(box.x1 + box.x2 - w) / 2, box.y1 - h - 34],
    [(box.x1 + box.x2 - w) / 2, box.y2 + gap],
  ];
  let best: [number, number] = [clampX(tries[0][0]), clampY(tries[0][1])];
  let score = Infinity;
  tries.forEach(([tx, ty], i) => {
    const x = clampX(tx), y = clampY(ty);
    const s = cover(x, y, box) * 6 + others.reduce((n, b) => n + cover(x, y, b), 0) + i * 60;
    if (s < score) { score = s; best = [x, y]; }
  });
  card.style.transform = `translate(${Math.round(best[0])}px, ${Math.round(best[1])}px)`;
}

/** The sample in 3D (stage3d.ts) under the stage: loaded the first time the sample is drawn, where
 *  WebGL works and the reader has not asked to save data. Real monitor data stays 2D. */
let room3d: import('./stage3d').Room3D | null = null;
let room3dTried = false;
function prep3d() {
  if (!stage) return;
  const gl = $<HTMLCanvasElement>('#now-gl');
  const sample = state.origin === 'sample';
  if (sample && !room3dTried) {
    room3dTried = true;
    let ok = false;
    try { const c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') ?? c.getContext('webgl')); } catch { ok = false; }
    const saving = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (ok && !saving) {
      import('./stage3d').then((m) => m.Room3D.load(gl)).then((r) => { room3d = r; stageLoop(); }, () => { /* the 2D figures stay */ });
    }
  }
  const use = sample && !!room3d;
  stage.external = use;
  gl.hidden = !use;
}
/** after the stage has drawn (its mapping is this frame's): the room under it */
function render3d(at: number) {
  if (stage?.external && room3d && stageSrc) room3d.render(simTime(at), simTime(at), stageSrc, stage.mapping(), stage.focus, at, reduceMotion());
}

/** Draw while the panel is on screen and the tab is visible; the sample is computed per frame. */
function stageLoop() {
  cancelAnimationFrame(stageRaf);
  if (!stage || $('#now').hidden || !stageOn || document.hidden) return;
  if (nowFrozen()) {
    // paused: the last frame stays (drawn again only to fit a new size), nothing moves
    const at = frozenAt || performance.now();
    prep3d();
    stage.draw(at);
    render3d(at);
    placeCard(at);
    return;
  }
  const t = performance.now();
  if (state.origin === 'sample') {
    const src = nowSource(t);
    setStage(src, t, 1);
    // the side panel follows the stage the moment a count changes, and refreshes its times twice a second
    const key = src ? countsKey(src) : '';
    if (key !== sideKey || t - sideAt > 500) { sideAt = t; sideKey = key; renderNow(src); }
  }
  prep3d();
  stage.draw(t);
  render3d(t);
  placeCard(t);
  stageRaf = requestAnimationFrame(stageLoop);
}

function setupStage() {
  const canvas = $<HTMLCanvasElement>('#now-canvas');
  stage = new LiveStage(canvas);
  stage.reduceMotion = reduceMotion();
  const at = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return stage!.personAt(e.clientX - box.left, e.clientY - box.top);
  };
  // a mouse or pen: the card follows the pointer from figure to figure
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const id = at(e);
    pickPerson(id);
    canvas.style.cursor = id === null ? '' : 'pointer';
  });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') pickPerson(null); });
  // a finger: a tap on a figure opens its card, a tap on it again or on the floor closes it
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return;
    const id = at(e);
    pickPerson(id !== null && id === stage!.hover ? null : id);
  });
  new IntersectionObserver(([entry]) => { stageOn = entry.isIntersecting; if (stageOn) stageLoop(); }).observe($('#now'));
  // a paused stage keeps its frame through a resize
  new ResizeObserver(() => { if (nowFrozen()) stageLoop(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stageLoop(); });
  $('#now-pause').addEventListener('click', () => {
    setNowPaused(!state.now.paused);
    announce(state.now.paused ? 'Right now paused. It stays on this moment until you resume it.' : 'Right now is moving again.');
  });
}

async function pollNow() {
  clearTimeout(state.now.timer);
  if (state.origin !== 'live') return;
  // either pause holds Right now still: no new snapshot is read until it is resumed
  if (!state.live.paused && !state.now.paused && !document.hidden) {
    try {
      const had = nowVisible();
      state.now.sources = parseLive(await fetchJson('/api/live'));
      if (state.origin !== 'live') return;
      const src = nowSource();
      setStage(src, performance.now(), NOW_POLL_MS + 60);
      if (had !== nowVisible()) render(); else renderNow(src);
      stageLoop();
      renderJob();
    } catch {
      // an older server without /api/live, or the server stopped: the log view carries on
    }
  }
  if (state.origin === 'live') state.now.timer = window.setTimeout(pollNow, NOW_POLL_MS);
}

/* ------------------------------------------------------------------ a video, processed here */

const VIDEO_NAME = /\.(avi|m4v|mkv|mov|mp4|webm)$/i;
const isVideo = (f: File) => VIDEO_NAME.test(f.name) || f.type.startsWith('video/');
const megabytes = (bytes: number) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(bytes < 104857600 ? 1 : 0)} MB`);

/** A file that cannot be read says so in the band, and the band is brought into view: an error
 *  shown off-screen (dropped files while scrolled down) is an error nobody sees. */
function showLoadError(message: string) {
  const error = $('#load-error');
  error.textContent = message;
  error.hidden = false;
  requestAnimationFrame(() => {
    const r = error.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) {
      error.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
      error.focus({ preventScroll: true });
    }
  });
}

/** The "Process a video" choices follow what the server says it can do. */
function renderUploads() {
  const u = state.uploads;
  const why = !u ? '' : u.enabled ? 'choose the video and what to look for'
    : u.state === 'checking' ? 'checking that this computer can run the monitor…' : u.reason ?? 'not available here';
  for (const b of document.querySelectorAll<HTMLButtonElement>('.upload-option')) { b.hidden = !u; b.disabled = !u?.enabled; }
  for (const li of document.querySelectorAll<HTMLElement>('.upload-way')) li.hidden = !u;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.upload-way button')) b.disabled = !u?.enabled;
  for (const n of document.querySelectorAll('.upload-option .upload-why')) n.textContent = why;
  for (const n of document.querySelectorAll('.ways__why')) n.textContent = u?.enabled ? '' : why;
  $('#empty-title').textContent = u ? 'Four ways to see a run' : 'Three ways to see a run';
  $('#drop-text').textContent = u?.enabled ? 'Drop a video to process it, or events.csv and checkins.csv to open them' : 'Drop events.csv or checkins.csv to open them';
  if ($<HTMLDialogElement>('#upload-dialog').open) renderProcess();
}

/** Ask the server again while it is still checking whether this computer can run the monitor, or the
 *  face model the check-in by name needs. */
const uploadsChecking = () => state.uploads?.state === 'checking' || !!state.uploads?.checkin?.checking;
async function refreshUploads() {
  try {
    const status = await fetchJson('/api/status');
    state.uploads = status.uploads ?? null;
  } catch { /* the server went away: keep what we had */ }
  renderUploads();
  if (uploadsChecking()) window.setTimeout(refreshUploads, 2500);
}

const jobActive = () => !!state.job.xhr || !!state.job.refs || ['uploading', 'running'].includes(state.job.job?.status ?? '');

/* ------------------------------------------------------------------ process a video: the choices come first */

/** what a video can be read for (office_monitor.py --features); posture is what they all build on */
const MONITOR_FEATURES = ['moments', 'enter_exit', 'computer', 'phone', 'calls', 'conversations'] as const;
/** a name for the check-in, the server's own rule: a letter first, then letters, digits, spaces, dots,
 *  dashes or apostrophes, 40 at most, and no dot or space at the end */
const REF_NAME = /^\p{L}[\p{L}\p{N}_ .'-]{0,39}$/u;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
interface RefPerson { key: number; name: string; photos: { file: File; url: string }[]; skipped: number }
const proc = { file: null as File | null, videoProblem: '', people: [] as RefPerson[], next: 1, opener: null as HTMLElement | null };
const refLimits = () => {
  const c = state.uploads?.checkin;
  return { min: c?.min_photos ?? 3, max: c?.max_photos ?? 10, people: c?.max_people ?? 8, mb: c?.max_mb ?? 12 };
};
const featureBox = (value: string) => $<HTMLInputElement>(`#upload-features input[value="${value}"]`);
const tickedFeatures = () => [...document.querySelectorAll<HTMLInputElement>('#upload-features input[name="feature"]')].filter((b) => b.checked).map((b) => b.value);

/** Open the choices. From the Open menu the file picker opens with them at once (cancelling it leaves
 *  the choices open); a dropped video comes in already chosen. */
function openProcess(opener: HTMLElement | null, file?: File) {
  const u = state.uploads;
  if (!u) return;
  $('#load-error').hidden = true;
  if (!u.enabled) { showLoadError(u.reason ?? 'Processing a video is not available here.'); return; }
  if (jobActive()) { showLoadError('A video is already being processed. Wait for it or cancel it first.'); return; }
  proc.opener = opener;
  const dialog = $<HTMLDialogElement>('#upload-dialog');
  if (!dialog.open) dialog.showModal();
  renderProcess();
  if (file) setVideo(file);
  else if (!proc.file) $<HTMLInputElement>('#video-file').click();
  if (uploadsChecking()) window.setTimeout(refreshUploads, 1500);
}

function setVideo(file: File) {
  const u = state.uploads;
  proc.file = null;
  proc.videoProblem = !u ? 'Processing a video needs serve_dashboard.py on this computer.'
    : !VIDEO_NAME.test(file.name) ? `${file.name} is not a video the monitor reads (${u.types.join(', ')}).`
    : file.size > u.max_mb * 1048576 ? `${file.name} is larger than ${u.max_mb} MB, the most this server takes (--max-upload-mb).`
    : '';
  if (!proc.videoProblem) proc.file = file;
  $('#upload-name').textContent = proc.file ? file.name : 'No video chosen';
  $('#upload-size').textContent = proc.file ? `· ${megabytes(file.size)}` : '';
  $('#upload-choose').lastChild!.textContent = proc.file ? ' Choose another' : ' Choose a video';
  validateProcess();
}

/** What the server allows, the posture lock, and the people the check-in needs. */
function renderProcess() {
  const u = state.uploads;
  const c = u?.checkin;
  $('#upload-limits').textContent = u ? `Up to ${u.max_mb} MB · ${u.types.join(', ')}` : '';
  const checkin = featureBox('checkin');
  const ok = !!c?.available;
  checkin.disabled = !ok;
  if (!ok) checkin.checked = false;
  const why = $('#checkin-why');
  why.hidden = ok;
  const reason = c?.checking ? 'Checking that this computer can run the face model…'
    : c?.reason ?? 'This server cannot check people in by name: update serve_dashboard.py.';
  // the install command inside the reason is set as code, the sentence around it as prose
  why.replaceChildren(...reason.split(/(\S*python\S*(?: [^\s,;]+)+)/).map((s, i) => (i % 2 ? el('code', {}, s) : document.createTextNode(s))));
  $('.feat--names').classList.toggle('is-off', !ok);
  // posture is what every other feature builds on: locked on while any of them is ticked
  const builds = MONITOR_FEATURES.some((f) => featureBox(f).checked);
  const posture = featureBox('posture');
  if (builds) posture.checked = true;
  posture.disabled = builds;
  $('#posture-note').textContent = builds ? 'Every feature below builds on it, so it stays on while any of them is ticked.'
    : 'Untick it to look only for check-ins: then no pose model runs.';
  const people = $('#upload-people');
  people.hidden = !checkin.checked;
  if (checkin.checked && !proc.people.length) addPerson(false);
  const lim = refLimits();
  $('#refs-hint').textContent = `At least ${lim.min} photos of each person, ${lim.min + 1} is better: a clear face, one person per photo. Up to ${lim.people} people, ${lim.max} photos each.`;
  $<HTMLButtonElement>('#refs-add').disabled = proc.people.length >= lim.people;
  validateProcess();
}

function addPerson(focus: boolean) {
  if (proc.people.length >= refLimits().people) return;
  const p: RefPerson = { key: proc.next++, name: '', photos: [], skipped: 0 };
  proc.people.push(p);
  $('#refs-list').append(personRow(p));
  $<HTMLButtonElement>('#refs-add').disabled = proc.people.length >= refLimits().people;
  numberPeople();
  if (focus) $<HTMLInputElement>(`.ref[data-key="${p.key}"] .ref__name`).focus();
  validateProcess();
}

function removePerson(p: RefPerson) {
  for (const ph of p.photos) URL.revokeObjectURL(ph.url);
  proc.people = proc.people.filter((x) => x !== p);
  document.querySelector(`.ref[data-key="${p.key}"]`)?.remove();
  $<HTMLButtonElement>('#refs-add').disabled = false;
  numberPeople();
  $<HTMLButtonElement>('#refs-add').focus();
  validateProcess();
}

function numberPeople() {
  proc.people.forEach((p, i) => {
    const row = document.querySelector<HTMLElement>(`.ref[data-key="${p.key}"]`);
    if (!row) return;
    $('.ref__n', row).textContent = `Person ${i + 1}`;
    $('.ref__name', row).setAttribute('aria-label', `Name of person ${i + 1}`);
    $('.ref__remove', row).setAttribute('aria-label', `Remove person ${i + 1}`);
  });
}

const iconPath = (d: string) => {
  const s = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  s.append(svg('path', { d }));
  return s;
};

/** One person to recognise: a name, their photos as thumbnails, and how many more they need. */
function personRow(p: RefPerson) {
  const row = el('li', { class: 'ref', 'data-key': String(p.key) });
  const head = el('div', { class: 'ref__head' });
  const field = el('label', { class: 'field ref__field' });
  const name = el('input', { type: 'text', class: 'ref__name', maxlength: '40', autocomplete: 'off', spellcheck: 'false' });
  name.addEventListener('input', () => { p.name = name.value.trim(); validateProcess(); });
  field.append(el('span', { class: 'field__label ref__n' }), name);
  const remove = el('button', { type: 'button', class: 'ref__remove' });
  remove.append(iconPath('M6 6l12 12M18 6L6 18'), el('span', {}, 'Remove'));
  remove.addEventListener('click', () => removePerson(p));
  head.append(field, remove);
  const photos = el('ul', { class: 'ref__photos' });
  const input = el('input', { type: 'file', accept: PHOTO_TYPES.join(','), multiple: '', hidden: '' });
  const add = el('button', { type: 'button', class: 'btn btn-outline btn-sm lock-on ref__add' });
  add.append(iconPath('M12 5v14M5 12h14'), el('span', {}, 'Add photos'));
  add.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const lim = refLimits();
    p.skipped = 0;
    for (const file of input.files ?? []) {
      if (p.photos.length >= lim.max || !PHOTO_TYPES.includes(file.type) || file.size > lim.mb * 1048576) { p.skipped++; continue; }
      p.photos.push({ file, url: URL.createObjectURL(file) });
    }
    input.value = '';
    fillPhotos(p);
    validateProcess();
  });
  const count = el('p', { class: 'ref__count', 'aria-live': 'polite' });
  const foot = el('div', { class: 'ref__foot' });
  foot.append(add, input, count);
  row.append(head, photos, foot);
  fillPhotos(p, row);
  return row;
}

function fillPhotos(p: RefPerson, root: ParentNode = document) {
  const row = root instanceof HTMLElement && root.matches('.ref') ? root : document.querySelector<HTMLElement>(`.ref[data-key="${p.key}"]`);
  if (!row) return;
  const lim = refLimits();
  const who = p.name || 'this person';
  $('.ref__photos', row).replaceChildren(...p.photos.map((ph, i) => {
    const li = el('li', { class: 'ref__photo' });
    const img = el('img', { src: ph.url, alt: `Photo ${i + 1} of ${who}`, width: '64', height: '64' });
    const x = el('button', { type: 'button', class: 'ref__drop', 'aria-label': `Remove photo ${i + 1} of ${who}` });
    x.append(iconPath('M6 6l12 12M18 6L6 18'));
    x.addEventListener('click', () => {
      URL.revokeObjectURL(ph.url);
      p.photos.splice(p.photos.indexOf(ph), 1);
      fillPhotos(p);
      validateProcess();
      $<HTMLButtonElement>('.ref__add', row).focus();
    });
    li.append(img, x);
    return li;
  }));
  const n = p.photos.length;
  $('.ref__count', row).textContent = `${n} of at least ${lim.min} photos${n >= lim.max ? ', the most' : ''}`
    + (p.skipped ? ` · ${plural(p.skipped, 'file')} left out: JPEG, PNG or WebP up to ${lim.mb} MB, ${lim.max} at most` : '');
  row.classList.toggle('is-short', n < lim.min);
  $<HTMLButtonElement>('.ref__add', row).disabled = n >= lim.max;
}

/** The first thing missing, in plain words; Process video waits until there is none. */
function processProblem(): string {
  if (proc.videoProblem) return proc.videoProblem;
  if (!proc.file) return 'Choose a video to process.';
  const ticked = tickedFeatures();
  if (!ticked.length) return 'Tick at least one thing to look for.';
  if (!ticked.includes('checkin')) return '';
  const lim = refLimits();
  if (!proc.people.length) return 'Add at least one person to recognise, or untick the check-in.';
  const seen = new Set<string>();
  for (const [i, p] of proc.people.entries()) {
    if (!p.name) return `Give person ${i + 1} a name.`;
    if (!REF_NAME.test(p.name) || /[. ]$/.test(p.name)) return `“${p.name}”: a name starts with a letter and uses letters, digits, spaces, dots, dashes or apostrophes, 40 at most.`;
    if (seen.has(p.name.toLowerCase())) return `Two people are called ${p.name}: give each their own name.`;
    seen.add(p.name.toLowerCase());
    if (p.photos.length < lim.min) return `${p.name} needs at least ${lim.min} photos (${p.photos.length} so far).`;
  }
  return '';
}

function validateProcess() {
  const problem = processProblem();
  $('#upload-problem').textContent = problem;
  $<HTMLButtonElement>('#upload-start').disabled = !!problem;
}

/** After the dialog: what was chosen goes, then the choices are cleared (the photos are only ever for
 *  one video). Cancel keeps the choices and drops only the video. */
function closeProcess(start: boolean) {
  const file = proc.file;
  proc.file = null;
  proc.videoProblem = '';
  $('#upload-name').textContent = 'No video chosen';
  $('#upload-size').textContent = '';
  $('#upload-choose').lastChild!.textContent = ' Choose a video';
  if (!start || !file) return false;
  const features = tickedFeatures();
  const pace = ($<HTMLInputElement>('#upload-dialog input[name="pace"]:checked')?.value ?? '1') !== '0';
  const people = features.includes('checkin') ? proc.people.map((p) => ({ name: p.name, files: p.photos.map((ph) => ph.file) })) : [];
  for (const p of [...proc.people]) for (const ph of p.photos) URL.revokeObjectURL(ph.url);
  proc.people = [];
  $('#refs-list').replaceChildren();
  featureBox('checkin').checked = false;
  startProcessing(file, pace, features, people);
  return true;
}

const randomBatch = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The photos first (one request each, in order), then the video. Any refusal stops it, with the reason. */
async function startProcessing(file: File, pace: boolean, features: string[], people: { name: string; files: File[] }[]) {
  clearTimeout(state.job.timer);
  state.job = { job: null, xhr: null, sent: 0, total: file.size, name: file.name, timer: undefined, refs: null };
  let batch = '';
  if (features.includes('checkin')) {
    batch = randomBatch();
    const photos = people.flatMap((p) => p.files.map((f, n) => ({ person: p.name, n, file: f })));
    const refs: RefsUpload = { done: 0, total: photos.length, people: people.length, abort: new AbortController() };
    state.job.refs = refs;
    renderJob();
    announce(`Sending ${plural(photos.length, 'photo')} of ${plural(people.length, 'person', 'people')}.`);
    for (const ph of photos) {
      let res: Response;
      try {
        res = await fetch(`/api/refs?batch=${batch}&person=${encodeURIComponent(ph.person)}&n=${ph.n}`, {
          method: 'POST', headers: { 'X-Roomlog': '1', 'Content-Type': ph.file.type || 'application/octet-stream' }, body: ph.file, signal: refs.abort.signal,
        });
      } catch {
        state.job.refs = null;
        if (refs.abort.signal.aborted) localJob('cancelled', null);
        else localJob('failed', 'A photo could not be sent. Is serve_dashboard.py still running?');
        return;
      }
      if (res.status !== 201) {
        let body: { error?: string } = {};
        try { body = await res.json(); } catch { /* not JSON */ }
        state.job.refs = null;
        localJob('failed', `A photo of ${ph.person} was not taken: ${(body.error ?? `HTTP ${res.status}`).replace(/[.\s]+$/, '')}.`);
        return;
      }
      refs.done++;
      renderJob();
    }
    state.job.refs = null;
  }
  sendVideo(file, pace, features, batch);
}

function sendVideo(file: File, pace: boolean, features: string[], batch: string) {
  const xhr = new XMLHttpRequest();
  state.job.xhr = xhr;
  state.job.sent = 0;
  state.job.total = file.size;
  renderJob();
  xhr.open('POST', `/api/videos?name=${encodeURIComponent(file.name)}&pace=${pace ? 1 : 0}&features=${features.join(',')}${batch ? `&refs=${batch}` : ''}`);
  // a header other sites cannot send without asking first: the server takes uploads only from here
  xhr.setRequestHeader('X-Roomlog', '1');
  xhr.setRequestHeader('Content-Type', 'application/octet-stream');
  xhr.upload.addEventListener('progress', (e) => {
    state.job.sent = e.loaded;
    if (e.lengthComputable) state.job.total = e.total;
    renderJob();
  });
  xhr.addEventListener('load', () => {
    state.job.xhr = null;
    let body: { error?: string } & Partial<Job> = {};
    try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
    if (xhr.status === 202 && body.id) {
      state.job.job = body as Job;
      followJob();
    } else localJob('failed', body.error ? asSentence(body.error) : `The upload failed (HTTP ${xhr.status}).`);
  });
  xhr.addEventListener('error', () => { state.job.xhr = null; localJob('failed', 'The upload stopped. Is serve_dashboard.py still running?'); });
  xhr.addEventListener('abort', () => { state.job.xhr = null; localJob('cancelled', null); });
  xhr.send(file);
  announce(`Uploading ${file.name}.`);
}

/** A server message as a sentence: a capital first letter and one full stop. */
const asSentence = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1).replace(/[.\s]+$/, '')}.`;

/** A job that ended before the server had one: a refused or interrupted upload. */
function localJob(status: string, error: string | null) {
  state.job.job = { id: '', name: state.job.name, source: '', size: state.job.total, pace: false, status, stage: status, error, code: null, log: [] };
  renderJob();
  announce(status === 'cancelled' ? 'Upload cancelled.' : `Could not process ${state.job.name}. ${error ?? ''}`);
}

/** Show the video's run as it is processed: live mode, the latest run, its camera in Right now. */
function followJob() {
  const job = state.job.job!;
  state.session = LATEST;
  state.source = ALL;
  state.now.pick = job.source;
  if (state.origin !== 'live') {
    state.live.paused = false;
    $('#live-pause').setAttribute('aria-pressed', 'false');
    startLive();
  }
  announce(`Processing ${job.name}. The dashboard fills in as it goes.`);
  pollJob();
}

async function pollJob() {
  clearTimeout(state.job.timer);
  const job = state.job.job;
  if (!job?.id) return;
  try {
    const list = await fetchJson('/api/jobs');
    const now = (list.jobs as Job[]).find((j) => j.id === job.id);
    if (now) state.job.job = now;
  } catch { /* the server is not answering: keep the last state and try again */ }
  renderJob();
  const status = state.job.job?.status;
  if (status === 'uploading' || status === 'running') state.job.timer = window.setTimeout(pollJob, 1000);
  else {
    announce(status === 'done' ? `${job.name} is processed. The whole video is in the log.` : status === 'cancelled' ? `Stopped processing ${job.name}.` : `Could not process ${job.name}.`);
    render();
  }
}

/** The job bar in the stage's own words: sending photos, uploading, learning faces, looking for them,
 *  watching the video, then done, stopped or failed. A server without stages reads from its status. */
function renderJob() {
  const host = $('#job');
  const { job, xhr, sent, total, name, refs } = state.job;
  host.hidden = !job && !xhr && !refs;
  if (host.hidden) return;
  const status = refs || xhr ? 'uploading' : job!.status;
  const stage = refs ? 'photos' : xhr ? 'uploading' : job!.stage ?? (job!.status === 'running' ? 'processing' : job!.status);
  host.dataset.status = status;
  const live = job?.source ? state.now.sources.find((x) => x.source === job.source) : undefined;
  let title: string, text: string, pct: number | null = null;
  if (stage === 'photos') {
    title = `Sending photos of ${plural(refs!.people, 'person', 'people')}`;
    pct = refs!.total ? refs!.done / refs!.total : 0;
    text = `${refs!.done} of ${plural(refs!.total, 'photo')} · then ${name}`;
  } else if (stage === 'uploading') {
    title = `Uploading ${name}`;
    pct = xhr && total ? sent / total : null;
    text = xhr ? `${megabytes(sent)} of ${megabytes(total)}` : 'The video is arriving…';
  } else if (stage === 'enrolling') {
    title = `Learning ${plural(job!.people?.length ?? 0, 'face')}…`;
    text = `${job!.name} · from the photos you added`;
  } else if (stage === 'checking in') {
    title = 'Looking for them in the video…';
    text = `${job!.name} · names land in Door check-in below`;
  } else if (stage === 'processing' || status === 'running') {
    title = 'Watching the video…';
    if (live && live.t !== null && live.duration) {
      pct = Math.min(1, live.t / live.duration);
      text = `${job!.name} · ${clock(live.t)} of ${clock(live.duration)} into the video${live.fps ? ` · ${live.fps.toFixed(1)} frames a second` : ''}${job!.pace ? ' · paced, never ahead of the video' : ''}`;
    } else text = `${job!.name} · starting the model…`;
  } else if (status === 'done') {
    title = `Done: ${job!.name}`;
    const f = job!.features;
    const checkin = !!f?.includes('checkin');
    const watched = !f || f.some((x) => x !== 'checkin');
    text = !watched ? 'Its check-ins are in Door check-in below. No pose model ran, so the log has no rows from it.'
      : checkin ? 'The whole video is in the log below, its check-ins in Door check-in.'
      : 'The whole video is in the log below.';
    pct = 1;
  } else if (status === 'cancelled') {
    title = `Stopped: ${job!.name}`;
    text = job!.id ? 'Rows for what had already ended stay in the log. Anything still going when you stopped it, and summary.csv, were not saved.' : 'Cancelled before the video was sent; nothing was processed.';
  } else {
    title = `Could not process ${job!.name}`;
    text = job!.error ?? 'The monitor stopped with an error.';
  }
  $('#job-title').textContent = title;
  $('#job-state').textContent = text;
  const bar = $('#job-bar');
  const running = status === 'uploading' || status === 'running';
  bar.hidden = pct === null && !running;
  bar.classList.toggle('is-waiting', pct === null);
  bar.style.setProperty('--p', String(Math.min(1, Math.max(0, pct ?? 0))));
  if (pct === null) bar.removeAttribute('aria-valuenow');
  else bar.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
  // Cancel turns into Dismiss when the job ends: focus moves with it instead of falling to the page
  const cancelHadFocus = document.activeElement === $('#job-cancel');
  $('#job-cancel').hidden = !running;
  $('#job-dismiss').hidden = running;
  if (cancelHadFocus && !running) $('#job-dismiss').focus();
  const log = $<HTMLDetailsElement>('#job-log');
  log.hidden = status !== 'failed' || !job?.log?.length;
  if (!log.hidden) $('#job-log-text').textContent = job!.log.join('\n');
}

async function cancelJob() {
  if (state.job.refs) { state.job.refs.abort.abort(); return; }
  if (state.job.xhr) { state.job.xhr.abort(); return; }
  const job = state.job.job;
  if (!job?.id) return;
  try {
    await fetch(`/api/jobs/${job.id}/cancel`, { method: 'POST', headers: { 'X-Roomlog': '1' } });
  } catch { /* the next poll says what happened */ }
  pollJob();
}

/** After a reload, pick up a video the server is still working on. */
async function resumeJob() {
  try {
    const list = await fetchJson('/api/jobs');
    const running = (list.jobs as Job[]).filter((j) => j.status === 'running' || j.status === 'uploading').pop();
    if (running) { state.job = { job: running, xhr: null, sent: 0, total: running.size, name: running.name, timer: undefined, refs: null }; state.now.pick = running.source; pollJob(); }
  } catch { /* an older server without jobs */ }
}

/* ------------------------------------------------------------------ render: door check-in */

const hhmm = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const dayName = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};

function renderDoor() {
  const section = $('#door');
  const rows = state.door.rows;
  section.hidden = !rows.length;
  $('#nav-door').hidden = section.hidden;
  if (section.hidden) return;
  // a re-render (live data, the clock, a resize) rebuilds the bars: the one with focus gets it back
  const focusKey = (document.activeElement as HTMLElement | null)?.closest?.('#door-chart [data-key]')?.getAttribute('data-key') ?? null;
  const sample = state.origin === 'sample';
  const live = state.origin === 'live';
  let day = attendanceOf(rows, state.door.day || undefined);
  const today = live && day.day === dayOf(new Date());
  if (today) day = attendanceOf(rows, day.day, new Date());

  const pick = $<HTMLSelectElement>('#door-day');
  $('#door-day-field').hidden = day.days.length < 2;
  pick.replaceChildren(...day.days.map((d) => el('option', { value: d }, dayName(d))));
  pick.value = day.day;

  $('#door-sub').textContent = sample
    ? 'Simulated sample: placeholder names, not a record of anyone'
    : `Names only for people enrolled on purpose · ${today ? 'today' : dayName(day.day)}`;
  renderDoorAnswer(day, today);

  const chart = $('#door-chart');
  const stats = $('#door-stats');
  const stat = (name: string, value: string, sub = '') => {
    const div = el('div', { class: 'door-stat' });
    div.append(el('dt', {}, name), el('dd', {}, value));
    if (sub) div.append(el('dd', { class: 'door-stat__sub' }, sub));
    return div;
  };
  const ring = el('div', { class: 'door-stat door-ring' });
  const share = day.people.length ? day.present / day.people.length : 0;
  const C = 2 * Math.PI * 26;
  const art = svg('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' });
  art.append(svg('circle', { class: 'track', cx: 32, cy: 32, r: 26 }),
    svg('circle', { class: 'arc', cx: 32, cy: 32, r: 26, 'stroke-dasharray': `${C}`, 'stroke-dashoffset': `${C * (1 - share)}`, ...(share ? {} : { visibility: 'hidden' }) }));
  // dt / dd only, so the figure stays a valid description list; the ring sits in its own dd
  const n = el('dd');
  n.append(document.createTextNode(String(day.present)), el('span', { class: 'door-ring__of' }, ` of ${day.people.length}`));
  const artCell = el('dd', { class: 'door-ring__art', 'aria-hidden': 'true' });
  artCell.append(art);
  ring.append(el('dt', {}, today ? 'In now' : 'Still in at the end'), n, artCell);
  stats.replaceChildren(
    ring,
    stat('Checked in', String(day.people.length), plural(day.people.reduce((n, p) => n + p.visits.length, 0), 'visit')),
    stat('Unknown visitors', String(day.unknown), live && state.door.snapshots ? `${state.door.snapshots} snapshots on disk` : ''),
    stat('Last event', day.latest ? hhmm(day.latest) : '–', dayName(day.day)),
  );

  // the day as a timeline: one row per person, each visit a bar, still-in visits open-ended
  const ends = day.people.flatMap((p) => p.visits.flatMap((v) => [v.from.getTime(), (v.to ?? (today ? new Date() : day.latest ?? v.from)).getTime()]));
  const unknowns = rows.filter((r) => r.day === day.day && r.kind === 'unknown');
  ends.push(...unknowns.map((u) => u.at.getTime()));
  const first = new Date(Math.min(...ends));
  const t0 = new Date(first.getFullYear(), first.getMonth(), first.getDate(), first.getHours()).getTime();
  const t1 = Math.max(t0 + 4 * 3600e3, Math.ceil(Math.max(...ends) / 3600e3) * 3600e3);
  const pos = (ms: number) => `${((ms - t0) / (t1 - t0)) * 100}%`;
  const lines = el('div', { class: 'door-grid', 'aria-hidden': 'true' });
  const axis = el('div', { class: 'door-axis', 'aria-hidden': 'true' });
  const hours = (t1 - t0) / 3600e3;
  // the tick step comes from the room the axis has: at least 56 px per time label (390 px phones
  // get every third or fourth hour, a wide screen every hour)
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const nameW = (parseFloat(getComputedStyle(chart).getPropertyValue('--name-w')) || 13) * rem;
  const trackW = Math.max(120, chart.clientWidth - nameW - 1.5 * rem);
  const every = [1, 2, 3, 4, 6, 12].find((h) => trackW / (hours / h) >= 64) ?? 12;
  for (let t = t0; t <= t1 + 1; t += every * 3600e3) {
    const tick = el('span', {}, hhmm(new Date(t)));
    tick.style.left = pos(t);
    axis.append(tick);
    const line = el('i');
    line.style.left = pos(t);
    lines.append(line);
  }
  const body = el('div', { class: 'door-rows', role: 'list' });
  for (const [k, p] of day.people.entries()) {
    const row = el('div', { class: `door-row${p.present ? ' is-in' : ''}`, role: 'listitem' });
    row.style.setProperty('--k', String(k));
    const name = el('span', { class: 'door-name' });
    const initials = p.name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const who = el('span', { class: 'door-who' });
    // check-out is inferred (not seen for a while), so its time is "about"
    const status = p.present ? (today ? `In since ${hhmm(p.visits[p.visits.length - 1].from)}` : 'Still in')
      : p.last ? `Left about ${hhmm(p.last)}` : 'Out';
    who.append(el('span', { class: 'door-name__text' }, p.name), el('span', { class: 'door-status' }, status));
    name.append(el('span', { class: 'door-initials', 'aria-hidden': 'true' }, initials), who);
    const track = el('span', { class: 'door-track' });
    for (const v of p.visits) {
      const to = v.to ?? (today ? new Date() : day.latest ?? v.from);
      const bar = el('span', { class: `door-bar${v.to ? '' : ' is-open'}`, tabindex: '0', role: 'img', 'data-key': `${p.name}|${v.from.getTime()}`, 'data-cursor': 'visit' });
      bar.style.left = pos(v.from.getTime());
      bar.style.width = `max(6px, ${((to.getTime() - v.from.getTime()) / (t1 - t0)) * 100}%)`;
      const spoken = `${p.name}: in ${hhmm(v.from)}, ${v.to ? `out ${hhmm(v.to)}` : today ? 'still in' : 'no check-out logged'}, ${dur((to.getTime() - v.from.getTime()) / 1000)}`;
      bar.setAttribute('aria-label', spoken);
      hoverable(bar, () => [[`${hhmm(v.from)} – ${v.to ? hhmm(v.to) : today ? 'now' : '…'}`, v.to ? 'checked in, then out' : today ? 'still in' : 'no check-out logged'], [dur((to.getTime() - v.from.getTime()) / 1000), 'inside']], () => p.name);
      track.append(bar);
    }
    row.append(name, track);
    body.append(row);
  }
  if (unknowns.length) {
    const row = el('div', { class: 'door-row door-row--unknown', role: 'listitem' });
    row.style.setProperty('--k', String(day.people.length));
    row.append(el('span', { class: 'door-name' }, 'Unknown'));
    const track = el('span', { class: 'door-track' });
    for (const u of unknowns) {
      const mark = el('span', { class: 'door-unknown', tabindex: '0', role: 'img', 'aria-label': `Unknown visitor at ${hhmm(u.at)}`, 'data-key': `?|${u.at.getTime()}|${u.id}`, 'data-cursor': 'unknown visitor' });
      mark.style.left = pos(u.at.getTime());
      hoverable(mark, () => [[hhmm(u.at), 'a face that matched nobody enrolled'], ...(u.similarity !== null ? [[u.similarity.toFixed(2), 'closest match'] as [string, string]] : [])], () => 'Unknown visitor');
      track.append(mark);
    }
    row.append(track);
    body.append(row);
  }
  if (today) {
    const now = el('span', { class: 'door-now', 'aria-hidden': 'true' });
    now.style.left = pos(Date.now());
    lines.append(now);
  }
  chart.replaceChildren(lines, body, axis);
  if (focusKey) chart.querySelector<HTMLElement>(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  chart.dataset.w = String(chart.clientWidth);

  const tbody = $('#door-table tbody');
  tbody.replaceChildren(...day.people.map((p) => {
    const tr = el('tr');
    tr.append(el('th', { scope: 'row' }, p.name), el('td', {}, p.present ? (today ? 'In' : 'In at end') : p.last ? `Left about ${hhmm(p.last)}` : 'Out'),
      el('td', { class: 'num' }, hhmm(p.first)), el('td', { class: 'num' }, p.last ? hhmm(p.last) : '–'),
      el('td', { class: 'num' }, dur(p.inside)), el('td', { class: 'num' }, String(p.visits.length)),
      el('td', { class: 'num' }, p.similarity !== null ? p.similarity.toFixed(2) : '–'));
    return tr;
  }));

  $('#door-note').textContent = `How it decides: a face followed across frames is named after ${CHECKIN.matchesToName} matches to one enrolled person, each at a face-match score of at least ${CHECKIN.match.toFixed(2)} (0 to 1); `
    + `one that matches nobody for ${CHECKIN.unknownAfterS} s is an unknown visitor. With one door camera, check-out is inferred: `
    + `not seen for --away-s seconds (${CHECKIN.awayS} by default) means checked out when last seen. `
    + 'Snapshots of unknown visitors (the whole camera picture) stay where checkin.py saves them, in an unknown/ folder beside checkins.csv, and are never shown here. '
    + 'The face models come from InsightFace; check their licence before any commercial use.';
}

/** The door's answer: how many were in at once, and when, then who is still in. */
function renderDoorAnswer(day: ReturnType<typeof attendanceOf>, today: boolean) {
  const n = day.people.length;
  if (!n) {
    sentence('#door-answer', [today ? 'No one has checked in yet today' : 'No one checked in that day', ...(day.unknown ? ['; ', [plural(day.unknown, 'face')], ' matched nobody.'] as Part[] : ['.'])]);
    return;
  }
  const end = (v: { from: Date; to: Date | null }) => (v.to ?? (today ? new Date() : day.latest ?? v.from)).getTime();
  // arrivals and departures in time order (a departure first when both fall on the same second)
  const edges = day.people.flatMap((p) => p.visits.flatMap((v) => [[v.from.getTime(), 1], [end(v), -1]] as [number, number][]))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0, most = 0, from = 0, to = 0;
  edges.forEach(([t, step], i) => {
    cur += step;
    if (cur > most) { most = cur; from = t; to = edges[i + 1]?.[0] ?? t; }
  });
  const still: Part[] = [[String(day.present)], today ? ' in now.' : ' still in at the end.'];
  if (n === 1) { sentence('#door-answer', ['One person checked in, at ', [hhmm(day.people[0].first)], '; ', ...still]); return; }
  if (most <= 1) { sentence('#door-answer', ['One at a time: never two of the ', [String(n)], ' in at once; ', ...still]); return; }
  sentence('#door-answer', [most === n ? 'All ' : 'Up to ', [most === n ? String(n) : `${most} of the ${n}`], ' were in at once, ', [`${hhmm(new Date(from))}–${hhmm(new Date(to))}`], '; ', ...still]);
}

async function pullDoor(): Promise<boolean> {
  const page = await fetchJson(`/api/checkins?after=${state.door.last}`);
  if (page.reset) state.door.rows = [];
  const rows = fromCheckinRows(Array.isArray(page.rows) ? page.rows : [], page.reset ? 0 : state.door.last);
  state.door.rows.push(...rows);
  state.door.last = Number(page.last) || 0;
  state.door.snapshots = Number(page.unknown_snapshots) || 0;
  state.door.path = String(page.path ?? '');
  return rows.length > 0 || !!page.reset;
}

/* ------------------------------------------------------------------ render: tables */

type PersonRow = Presence & { t: Record<string, number>; moments: number };

function renderPeople(slice: Slice) {
  const totals = totalsOf(slice.events);
  const talk = talkTotalsOf(slice.events);
  const moments = new Map<string, number>();
  for (const e of slice.events) if (e.kind === 'change') moments.set(personKey(e), (moments.get(personKey(e)) ?? 0) + 1);
  const rows: PersonRow[] = slice.presence.map((p) => ({ ...p, t: { ...totals.get(personKey(p)), talk: talk.get(personKey(p)) ?? 0 }, moments: moments.get(personKey(p)) ?? 0 }));

  const { key, dir } = state.peopleSort;
  const value = (r: PersonRow): number | string =>
    key === 'person' ? r.person : key === 'source' ? r.source : key === 'start' ? r.start
      : key === 'inview' ? r.end - r.start : key === 'moments' ? r.moments : r.t[key] ?? 0;
  rows.sort((a, b) => {
    const va = value(a); const vb = value(b);
    return (typeof va === 'string' ? va.localeCompare(String(vb), 'en', { numeric: true }) : va - (vb as number)) * dir;
  });

  for (const th of document.querySelectorAll<HTMLElement>('#people th[data-sort]')) {
    th.setAttribute('aria-sort', th.dataset.sort === key ? (dir > 0 ? 'ascending' : 'descending') : 'none');
  }

  const body = $('#people tbody');
  body.replaceChildren();
  for (const r of rows.slice(0, state.peopleLimit)) {
    const tr = el('tr');
    const whole = r.end - r.start;
    const mini = el('div', { class: 'mini-bar', role: 'img',
      'aria-label': POSTURES.map((k) => `${label(k)} ${pct(r.t[k] ?? 0, whole)}`).join(', ') });
    for (const k of POSTURES) {
      if (!r.t[k]) continue;
      const part = el('span', { class: `c-${cls(k)}` });
      part.style.flexGrow = String(r.t[k] / Math.max(whole, 1e-6));
      mini.append(part);
    }
    const gap = Math.max(0, whole - POSTURES.reduce((n, k) => n + (r.t[k] ?? 0), 0));
    if (gap > 0) { const g = el('span', { class: 'c-unreadable' }); g.style.flexGrow = String(gap / Math.max(whole, 1e-6)); mini.append(g); }

    const cell = (v: number) => el('td', { class: 'num' }, v ? span(v) : '–');
    const split = el('td');
    split.append(mini);
    tr.append(
      el('th', { scope: 'row' }, personName(r)), el('td', {}, r.source),
      el('td', { class: 'num' }, `${at(r.start)} – ${at(r.end)}`), el('td', { class: 'num' }, dur(whole)), split,
      ...POSTURES.map((k) => cell(r.t[k] ?? 0)), ...ACTIVITIES.map((k) => cell(r.t[k] ?? 0)), cell(r.t.talk ?? 0),
      el('td', { class: 'num' }, String(r.moments)));
    body.append(tr);
  }
  const more = $<HTMLButtonElement>('#people-more');
  more.hidden = rows.length <= state.peopleLimit;
  ($('.more__label', more) ?? more).textContent = `Show ${Math.min(PAGE, rows.length - state.peopleLimit)} more of ${rows.length}`;
  $('#people-count').textContent = plural(rows.length, 'visit');
}

const KIND_GROUPS: Record<string, (e: MonitorEvent) => boolean> = {
  all: () => true,
  moments: (e) => e.kind === 'change',
  posture: (e) => e.kind === 'posture',
  activity: (e) => e.kind === 'activity',
  presence: (e) => e.kind === 'appeared' || e.kind === 'left',
  conversation: (e) => e.kind === 'conversation',
};

/** the log's own short words for where someone appeared or left (the moments feed spells them out) */
const WHERE_LOG: Record<string, string> = { edge: 'at a door or edge', inside: 'mid-room' };
function describe(e: MonitorEvent): string {
  const where = own(WHERE_LOG, e.label);
  if (e.kind === 'appeared') return where ? `Appeared ${where}` : 'Appeared';
  if (e.kind === 'left') return where ? `Left view ${where}` : 'Left view';
  if (e.kind === 'conversation') return partnerOf(e.label) !== null ? `In conversation ${e.label}` : 'In conversation';
  if (e.kind === 'activity' && e.label === 'working') return 'At a computer';
  return label(e.label);
}
const KIND_WORD: Record<string, string> = { change: 'moment', appeared: 'arrived', left: 'left', posture: 'posture', activity: 'activity', conversation: 'conversation' };

function renderLog(slice: Slice) {
  const query = state.logQuery.trim().toLowerCase();
  const rows = slice.events
    .filter(own(KIND_GROUPS, state.logKind) ?? KIND_GROUPS.all)
    .filter((e) => !query || `p${e.person} ${e.source} ${e.label} ${describe(e)}`.toLowerCase().includes(query))
    .sort((a, b) => a.source.localeCompare(b.source, 'en', { numeric: true }) || a.start - b.start || a.id - b.id);

  const body = $('#log tbody');
  body.replaceChildren();
  // a value repeated from the row above prints as a ditto mark, as in a ledger; the cell still holds it
  const ditto = (text: string, c = '') => { const td = el('td', { class: `${c} is-ditto`.trim() }); td.append(el('span', { class: 'sr-only' }, text)); return td; };
  let prevSource = '', prevTime = '';
  for (const [i, e] of rows.slice(0, state.logLimit).entries()) {
    const time = at(e.start);
    const sameCam = e.source === prevSource, sameTime = sameCam && time === prevTime;
    prevSource = e.source; prevTime = time;
    const tr = el('tr');
    if (i < LOG_PAGE) tr.style.setProperty('--i', String(i));
    // the kind prints as the monitor's glyph (the chips above are its legend); the word stays in the cell
    const word = own(KIND_WORD, e.kind) ?? e.kind;
    const kind = el('td', { class: 'kind-cell' });
    const mark = el('span', { class: `kind kind-${cls(e.kind)}`, title: word });
    mark.append(el('span', { class: 'sr-only' }, word));
    kind.append(mark);
    const what = el('td');
    if (e.kind === 'posture' || e.kind === 'activity') what.append(el('span', { class: `swatch c-${cls(e.label)}`, 'aria-hidden': 'true' }));
    if (e.kind === 'conversation') what.append(el('span', { class: 'swatch swatch--talk', 'aria-hidden': 'true' }));
    if (e.kind === 'change') {
      const icon = svg('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', class: 'glyph' });
      icon.append(moment(e.label, 7, 7));
      what.append(icon);
    }
    what.append(document.createTextNode(describe(e)));
    tr.append(sameTime ? ditto(time, 'num') : el('td', { class: 'num' }, time), sameCam ? ditto(e.source) : el('td', {}, e.source), el('th', { scope: 'row' }, `P${e.person}`),
      kind, what, el('td', { class: 'num' }, e.end > e.start ? span(e.duration) : ''));
    body.append(tr);
  }
  $('#log-count').textContent = plural(rows.length, 'event');
  const more = $<HTMLButtonElement>('#log-more');
  more.hidden = rows.length <= state.logLimit;
  ($('.more__label', more) ?? more).textContent = `Show ${Math.min(LOG_PAGE, rows.length - state.logLimit)} more of ${rows.length}`;
  $('#log-empty').hidden = rows.length > 0;
}

/* ------------------------------------------------------------------ export */

/** The rows the page shows (run + camera filter), in the monitor's own columns. */
function exportCsv() {
  const slice = currentSlice();
  const cell = (v: string | number) => {
    let s = String(v);
    // a text cell a spreadsheet would read as a formula (=, +, -, @, tab, return) is kept as text;
    // numbers are written by this page and stay numbers
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [COLUMNS.join(','), ...slice.events
    .slice().sort((a, b) => a.id - b.id)
    .map((e) => [e.session, e.source, e.person, e.kind, e.label, e.start, e.end, e.duration].map(cell).join(','))];
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const name = `events-${slice.session}${state.source !== ALL ? `-${state.source}` : ''}.csv`.replace(/[^\w.-]+/g, '_');
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  announce(`Downloaded ${plural(slice.events.length, 'event')} as ${name}.`);
}

/** The receipt's head: which run, which cameras, when printed. Filled by Print report and by the
 *  browser's own print command (beforeprint), so Cmd+P never prints an empty head. */
function fillPrintHead() {
  if (!state.events.length && !state.door.rows.length) { $('#print-meta').textContent = 'No log loaded'; return; }
  const printed = `printed ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  if (!state.events.length) { $('#print-meta').textContent = `Door check-ins · ${printed}`; return; }
  const slice = currentSlice();
  const run = slice.session === SAMPLE_SESSION ? 'Sample session (simulated data)' : `${sessionName(slice.session)} · run ${slice.session}`;
  const cams = state.source === ALL ? plural(slice.sources.length, 'camera') : state.source;
  $('#print-meta').textContent = `${run} · ${cams} · ${printed}`;
}

/** A printable report: the same page, laid out for paper as a receipt (dashboard.css @media print). */
function printReport() {
  fillPrintHead();
  // draw every chart at paper width before the print snapshot
  document.documentElement.classList.add('printing');
  $<HTMLDetailsElement>('#counted').open = true;
  for (const d of document.querySelectorAll<HTMLDetailsElement>('#board details.fold')) d.open = true;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.print();
    document.documentElement.classList.remove('printing');
  }));
}

/* ------------------------------------------------------------------ render */

/** The view lives in the URL, so a link opens the same run, camera and chart. */
function syncUrl() {
  const parts: string[] = [];
  if (state.origin === 'sample') parts.push('sample');
  if (state.session !== LATEST) parts.push(`run=${encodeURIComponent(state.session)}`);
  if (state.source !== ALL) parts.push(`camera=${encodeURIComponent(state.source)}`);
  if (state.metric !== 'inview') parts.push(`metric=${state.metric}`);
  if (state.timeMode !== 'clock') parts.push('time=run');
  const next = `${location.pathname}${parts.length ? `?${parts.join('&')}` : ''}${location.hash}`;
  if (next !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, '', next);
}

let frame = 0;
let framePending = false;
/** what the board was last drawn from: a poll that brings nothing new does not rebuild it */
let drawnSig = '';
/** work to do once the next render has drawn its charts: focus, scroll, announcements */
const after: (() => void)[] = [];
function afterRender(fn: () => void) {
  after.push(fn);
  if (!framePending) render();
}
/** the hash a page was opened with (#people-title, #counted…), honoured once the board is drawn */
let hashPending = true;

function render() {
  cancelAnimationFrame(frame);
  framePending = true;
  frame = requestAnimationFrame(() => {
    framePending = false;
    renderOrigin();
    const has = state.events.length > 0;
    const door = state.door.rows.length > 0;
    $('#empty').hidden = has || door || nowVisible();
    $('#empty-live').hidden = state.origin !== 'live';
    $('#board').hidden = !(has || door);
    for (const node of document.querySelectorAll<HTMLElement>('[data-needs="events"]')) node.hidden = !has;
    $('#filters').hidden = !has;
    $('#insight').hidden = !has;
    if (!has) { $('#nav-cameras').hidden = true; $('#small-log').hidden = true; }
    $('#privacy').hidden = !(has || door);
    $('#live-note').hidden = !has || state.origin !== 'live';
    // what the log is made of, in words the code backs: the room log holds anonymous numbers and no
    // images; the door check-in (checkin.py) is the one part that names people
    $('#privacy-text').textContent = door
      ? 'Room cameras: anonymous numbers, no images · door: names of enrolled people'
      : 'Room cameras: anonymous numbers, no images';
    renderNow(nowSource());
    stageLoop();
    renderDoor();
    delete $('#dash').dataset.boot;
    const sig = [state.origin, state.events.length, state.door.rows.length, state.session, state.source, state.metric, state.timeMode,
      state.chartSource, state.logKind, state.logQuery, state.logLimit, state.peopleLimit, state.peopleSort.key,
      state.peopleSort.dir, state.showAllCameras, state.now.sources.map((x) => `${x.source}:${x.running}`).join(',')].join('|');
    if (!has || sig !== drawnSig) {
      while (observers.length) observers.pop()!.disconnect();
      if (has) drawBoard();
      drawnSig = has ? sig : '';
    }
    syncUrl();
    $('#board').classList.remove('is-stale');
    if (hashPending && (has || door)) { hashPending = false; after.unshift(jumpToHash); }
    if (after.length) {
      const queue = after.splice(0);
      // a frame later the charts (drawn by their ResizeObservers) are in place
      requestAnimationFrame(() => { for (const fn of queue) fn(); });
    }
  });
}

function drawBoard() {
  const slice = currentSlice();
  // clock time only where it is real: live webcam runs, whose session id is their start time
  const start = sessionDate(slice.session);
  const clockable = !!start && slice.scope.length > 0 && slice.scope.every(isLiveSource);
  base = clockable && state.timeMode === 'clock' ? start : null;
  $('#time-mode-field').hidden = !clockable;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#time-mode button')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.timeMode));
  renderFilters(slice);
  renderInsight(slice);
  renderSmallLog(slice);
  renderTiles(slice);
  // every part of the sheet opens with its answer, worked out from the same slice as its figure
  renderRecordsAnswer(slice);
  renderTrend(slice);
  renderFeed(slice);
  renderFeedAnswer(slice);
  renderCounted(slice);
  renderSplit(slice);
  renderSplitAnswer(slice);
  renderStays(slice);
  renderStaysAnswer(slice);
  renderSources(slice);
  if (!$('#sources').hidden) renderSourcesAnswer(slice);
  $('#nav-cameras').hidden = $('#sources').hidden;
  renderCameras(slice);
  renderPeople(slice);
  renderLog(slice);
}

/** A link with a #section opens on it once the board is drawn: the rows' tab, the notes, or the block. */
function jumpToHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return;
  const tab = TAB_OF[id];
  if (tab) { showTab(tab, false); $('#records').scrollIntoView({ block: 'start' }); return; }
  if (id === 'counted') $<HTMLDetailsElement>('#counted').open = true;
  const target = document.getElementById(id);
  if (target && !target.closest('[hidden]')) target.scrollIntoView({ block: 'start' });
}

/* ------------------------------------------------------------------ the rows, behind one set of tabs */

type Tab = 'log' | 'people' | 'cams';
const TABS: Tab[] = ['log', 'people', 'cams'];
/** the section bar's anchors (and old links) that point into a tab */
const TAB_OF: Record<string, Tab> = { 'log-title': 'log', 'people-title': 'people', 'cams-title': 'cams', 'tab-log': 'log', 'tab-people': 'people', 'tab-cams': 'cams' };
let activeTab: Tab = 'log';

function showTab(tab: Tab, focus: boolean, scroll = focus) {
  activeTab = tab;
  for (const t of TABS) {
    const b = $<HTMLButtonElement>(`#tab-${t}`);
    b.setAttribute('aria-selected', String(t === tab));
    b.tabIndex = t === tab ? 0 : -1;
    $(`#panel-${t}`).hidden = t !== tab;
  }
  if (scroll) $('#records').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  if (focus) { $(`#tab-${tab}`).focus({ preventScroll: true }); holdHeaderAway(); }
  markSection();
}

/* ------------------------------------------------------------------ the tape: the log's newest rows beside the stage */

/** Right now's strip of paper: the newest rows the log kept for the camera the stage shows, printed
 *  on top as they are written, in the event log's own words (describe). The sample prints the rows
 *  the monitor's rules write for the simulated story (ROWS in lib/sim/story.ts) on the stage's own
 *  clock; a live run prints the log's rows for this camera's run, as they arrive. Rows sit at fixed
 *  places and move by transform only (components/proof/printer.ts): printing never shifts the page. */
const TAPE_ROWS = 5;
let tape: Printer | null = null;
let tapeSource = '';
let tapeKey = '';
/** the simulated sample's time into its run at story second 0 (the stage shows src.t = this + t) */
let sampleT0: number | null = null;

function resetTape() {
  tape = null;
  tapeSource = '';
  tapeKey = '';
  $('#now-tape').replaceChildren();
}

/** A live row's time as the log shows it: clock time for a live webcam run, else time into the video. */
function tapeClock(e: MonitorEvent) {
  const start = state.timeMode === 'clock' && isLiveSource(e.source) ? sessionDate(e.session) : null;
  if (!start) return clock(e.start);
  const d = new Date(start.getTime() + e.start * 1000);
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** The rows to show, newest first: the sample story's up to the moment the stage shows, or the live
 *  log's newest for this camera (its rows arrive in write order, so the newest are at the end). */
function tapeLines(src: LiveSource): Line[] {
  if (state.origin === 'sample') {
    sampleT0 ??= simulatedStates(0).t ?? 0;
    const t = (src.t ?? sampleT0) - sampleT0;
    return latest(ROWS, LOOP, t, TAPE_ROWS).map((w) => ({ ...lineOf(w, LOOP, sampleT0!), words: describe(w.row as unknown as MonitorEvent) }));
  }
  const out: Line[] = [];
  for (let i = state.events.length - 1; i >= 0 && out.length < TAPE_ROWS; i--) {
    const e = state.events[i];
    if (e.source !== src.source || (src.session && e.session !== src.session)) continue;
    out.push({ key: `e${e.id}`, time: tapeClock(e), person: e.person, words: describe(e), length: e.end > e.start ? span(e.duration) : '', mark: markOf(e), moment: e.kind === 'change' });
  }
  return out;
}

function updateTape(src: LiveSource) {
  const lines = tapeLines(src);
  const key = `${src.source}|${lines.map((l) => `${l.key}:${l.time}`).join('|')}`;
  if (key === tapeKey) return;
  const list = $('#now-tape');
  tape ??= new Printer(list, { max: TAPE_ROWS, motion: () => !reduceMotion() });
  // new rows on top of the ones already printed print in; anything else (another camera, a pause
  // that moved the clock, a reload) is laid out again at once
  const have = tape.keys;
  const fresh = lines.filter((l) => !have.includes(l.key));
  const onTop = src.source === tapeSource && have.length > 0 && fresh.length > 0
    && lines.slice(fresh.length).every((l, i) => l.key === have[i]);
  if (onTop) tape.print(fresh); else tape.reset(lines);
  // the time column fits the longest time (a clock time has seconds)
  const tw = `${Math.max(5, ...lines.map((l) => l.time.length))}ch`;
  if (list.style.getPropertyValue('--tw') !== tw) list.style.setProperty('--tw', tw);
  $('#now-tape-cam').textContent = src.source;
  tapeSource = src.source;
  tapeKey = key;
}

/* ------------------------------------------------------------------ data in */

function load(events: MonitorEvent[], origin: Origin, fileName = '', door: Checkin[] = []) {
  stopLive();
  state.events = events;
  state.door = { rows: door, last: 0, snapshots: 0, path: '', day: '' };
  state.now.sources = [];
  state.now.said = '';
  if (origin === 'sample') simStart = performance.now();
  state.now.paused = false;
  $('#now-pause').setAttribute('aria-pressed', 'false');
  state.origin = origin;
  state.fileName = fileName;
  state.session = LATEST;
  state.source = ALL;
  state.chartSource = '';
  state.logLimit = LOG_PAGE;
  state.peopleLimit = PAGE;
  state.showAllCameras = false;
  state.fresh = new Set();
  drawnSig = '';
  resetTape();
  render();
  const doorPart = door.length ? ` and ${plural(door.length, 'door check-in row')}` : '';
  announce(origin === 'sample'
    ? `Loaded the simulated sample: ${events.length} events${doorPart}.`
    : `Loaded ${events.length.toLocaleString('en')} events${doorPart} from ${fileName}.`);
}

/** events.csv and checkins.csv, one or both, told apart by their header. */
async function loadFiles(files: File[]) {
  const error = $('#load-error');
  error.hidden = true;
  let events: MonitorEvent[] = [];
  let door: Checkin[] = [];
  let current = '';
  try {
    for (const file of files) {
      current = file.name;
      const text = await file.text();
      if (isCheckinsCsv(text)) door = door.concat(parseCheckinsCsv(text));
      else events = events.concat(parseEventsCsv(text));
    }
    // two logs both number their rows from 1
    load(events.map((e, i) => ({ ...e, id: i + 1 })), 'file', files.map((f) => f.name).join(' + '), door.map((r, i) => ({ ...r, id: i + 1 })));
  } catch (err) {
    showLoadError(err instanceof LogFormatError ? `${current}: ${err.message}` : `Could not read ${current}.`);
  }
}

function announce(text: string) {
  $('#announce').textContent = text;
}

/* ------------------------------------------------------------------ live */

async function fetchJson(url: string) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(String(res.status));
  return res.json();
}

async function pullLive(): Promise<MonitorEvent[]> {
  const added: MonitorEvent[] = [];
  for (;;) {
    const page = await fetchJson(`/api/events?after=${state.live.last}`);
    const rows = fromApiRows(page.rows);
    state.events.push(...rows);
    state.live.last = page.last;
    added.push(...rows);
    if (!page.more) return added;
  }
}

async function startLive() {
  state.origin = 'live';
  state.now.paused = false;
  $('#now-pause').setAttribute('aria-pressed', 'false');
  state.events = [];
  state.door = { rows: [], last: 0, snapshots: 0, path: '', day: '' };
  state.now.sources = [];
  state.now.said = '';
  state.live.last = 0;
  state.live.lastNew = Date.now();
  state.fresh = new Set();
  drawnSig = '';
  resetTape();
  let first = true;
  const tick = async () => {
    // paused by the user, or the tab is in the background: skip this poll
    if (state.live.paused || document.hidden) {
      if (state.origin === 'live') state.live.timer = window.setTimeout(tick, POLL_MS);
      return;
    }
    const slow = window.setTimeout(() => $('#board').classList.add('is-stale'), 400);
    try {
      const added = await pullLive();
      const doorNew = await pullDoor().catch(() => false);
      state.live.ok = true;
      state.live.updated = Date.now();
      if (doorNew && !added.length) render();
      if (added.length) {
        state.live.lastNew = Date.now();
        state.fresh = first ? new Set() : new Set(added.map((e) => e.id));
        render();
      } else renderOrigin();
    } catch {
      state.live.ok = false;
      renderOrigin();
    } finally {
      first = false;
      clearTimeout(slow);
      if (!state.events.length) render();
      $('#board').classList.remove('is-stale');
    }
    if (state.origin === 'live') state.live.timer = window.setTimeout(tick, POLL_MS);
  };
  pollNow();
  await tick();
  render();
}

function stopLive() {
  clearTimeout(state.live.timer);
  state.live.timer = undefined;
  clearTimeout(state.now.timer);
  state.now.timer = undefined;
}

async function detectLive(): Promise<boolean> {
  try {
    const status = await fetchJson('/api/status');
    $('#live-path').textContent = status.runs;
    state.uploads = status.uploads ?? null;
    renderUploads();
    if (uploadsChecking()) window.setTimeout(refreshUploads, 2500);
    resumeJob();
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ wiring */

/* ------------------------------------------------------------------ the sticky stack: site bar + section bar */

const root = document.documentElement;
let holdUntil = 0;
/** Keep the site bar away for a moment: a jump or a keyboard move down the page must not land
 *  under it when it would slide back in. */
function holdHeaderAway() {
  if (scrollY > 120) root.classList.add('header-away');
  holdUntil = Date.now() + 1200;
}

/** The stack's height, measured, so focus and jumps always land below it (WCAG 2.4.11): the site
 *  bar (when it shows) plus the section bar, whatever their height at this width. */
function syncStack() {
  const header = document.querySelector<HTMLElement>('.site-header');
  const hb = header ? Math.round(header.getBoundingClientRect().height) : 62;
  root.style.setProperty('--hdr-bottom', `${hb}px`);
  const bar = document.querySelector<HTMLElement>('.dash-nav');
  const barH = bar && !bar.closest('[hidden]') ? Math.round(bar.getBoundingClientRect().height) : 0;
  const away = root.classList.contains('header-away');
  // padding for the header's worst case: it can come back after the scroll that a focus move starts
  root.style.scrollPaddingTop = `${(away ? 0 : hb) + barH + 20}px`;
}

/** The section bar marks where you are (aria-current="location"). */
let spyIds: string[] = [];
let spyAt = '';
/** the section the bar's link last went to: it wins a tie, as the chart beside the rows starts level with them */
let navPick = '';
function markSection() {
  const line = (parseFloat(root.style.scrollPaddingTop) || 140) + 8;
  // the section whose top is nearest above the line (not the last in page order: with the rows across
  // the whole sheet, the chart sits below them)
  const above = spyIds.map((id) => [id, document.getElementById(id)] as const)
    .filter(([, node]) => node && !node.closest('[hidden]'))
    .map(([id, node]) => [id, node!.getBoundingClientRect().top] as const)
    .filter(([, top]) => top <= line);
  const nearest = Math.max(...above.map(([, top]) => top));
  const level = above.filter(([, top]) => top >= nearest - 1).map(([id]) => id);
  const current = level.includes(navPick) ? navPick : level.includes('records') ? 'records' : level[level.length - 1] ?? '';
  const key = current === 'records' ? `records:${activeTab}` : current;
  if (key === spyAt) return;
  spyAt = key;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.dash-nav a')) {
    const href = a.getAttribute('href')!.slice(1);
    const on = current === 'records' ? a.dataset.tabLink === activeTab : href === current;
    if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
  }
}

/** Blocks lock on once when they arrive: charts draw, numbers roll, rows print. Their resting
 *  state is always the finished one, so nothing is hidden before it is reached. */
function watchArrivals() {
  if (reduceMotion() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const node = e.target as HTMLElement;
      io.unobserve(node);
      node.classList.add('is-entering');
      window.setTimeout(() => node.classList.remove('is-entering'), 2200);
    }
  }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  for (const node of document.querySelectorAll('[data-enter]')) io.observe(node);
}

function wire() {
  // the Open menu: a choice closes it and leaves focus on it, not on the page; Escape closes it from
  // anywhere; Tab out of it closes it; a click elsewhere closes it
  const menu = $<HTMLDetailsElement>('#open-menu');
  const summary = $<HTMLElement>('summary', menu);
  for (const b of menu.querySelectorAll('button')) b.addEventListener('click', () => { menu.open = false; summary.focus({ preventScroll: true }); });
  document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target as Node)) menu.open = false; });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    const inside = menu.contains(document.activeElement);
    menu.open = false;
    if (inside) summary.focus();
  });
  menu.addEventListener('focusout', (e) => {
    const next = (e as FocusEvent).relatedTarget as Node | null;
    if (menu.open && next && !menu.contains(next)) menu.open = false;
  });
  // the notes open when the section bar points at them, and on paper (Print report or Cmd+P)
  const notes = $<HTMLDetailsElement>('#counted');
  addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (id === 'counted') notes.open = true;
    const tab = TAB_OF[id];
    if (tab) showTab(tab, false, false);
  });
  document.querySelector('.dash-nav a[href="#counted"]')?.addEventListener('click', () => { notes.open = true; });
  // on paper nothing is folded: the notes and every folded figure print
  const unfold = () => { notes.open = true; for (const d of document.querySelectorAll<HTMLDetailsElement>('#board details.fold')) d.open = true; };
  addEventListener('beforeprint', () => { unfold(); fillPrintHead(); });
  // the section bar's links into the rows open their tab and put focus on it
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.dash-nav a[data-tab-link]')) {
    a.addEventListener('click', () => {
      const tab = a.dataset.tabLink as Tab;
      showTab(tab, false, false);
      requestAnimationFrame(() => $(`#tab-${tab}`).focus({ preventScroll: true }));
    });
  }
  // the tabs: click or arrow keys (automatic activation), Home and End
  const tablist = $('#records [role="tablist"]');
  for (const b of tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')) {
    b.addEventListener('click', () => { showTab(b.dataset.tab as Tab, false); announce(`${b.textContent?.trim()}.`); });
  }
  tablist.addEventListener('keydown', (e) => {
    const i = TABS.indexOf(activeTab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    showTab(TABS[(next + TABS.length) % TABS.length], true, false);
  });

  // one sticky stack: the site bar slides away on the way down and back on the way up; a jump from the
  // section bar, a tile or "Show", and every keyboard move inside the page keep it away, so what you
  // land on is never under it. Focus that moves into the site bar brings it back.
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (Date.now() > holdUntil) {
      if (y < 160) root.classList.remove('header-away');
      else if (y > lastY + 6) root.classList.add('header-away');
      else if (y < lastY - 6) root.classList.remove('header-away');
    }
    lastY = y;
  }, { passive: true });
  let spyQueued = false;
  addEventListener('scroll', () => {
    if (spyQueued) return;
    spyQueued = true;
    requestAnimationFrame(() => { spyQueued = false; syncStack(); markSection(); });
  }, { passive: true });
  for (const a of document.querySelectorAll<HTMLAnchorElement>('.dash-nav a')) {
    a.addEventListener('click', () => { holdHeaderAway(); navPick = a.dataset.tabLink ? 'records' : a.getAttribute('href')!.slice(1); spyAt = ''; });
  }
  document.getElementById('main-content')?.addEventListener('focusin', (e) => {
    if ((e.target as Element).closest('.dash-nav')) return;
    holdHeaderAway();
  });
  document.querySelector('.site-header')?.addEventListener('focusin', () => { root.classList.remove('header-away'); holdUntil = 0; });
  new MutationObserver(syncStack).observe(root, { attributes: true, attributeFilter: ['class'] });
  const header = document.querySelector<HTMLElement>('.site-header');
  const sized = new ResizeObserver(() => syncStack());
  if (header) sized.observe(header);
  sized.observe($('#dash-nav'));
  spyIds = ['now', 'trend', 'records', 'split', 'door', 'sources', 'counted'];
  syncStack();
  // keyboard focus in the scrolling section bar on phones stays in view
  document.querySelector('.dash-nav ul')?.addEventListener('focusin', (e) => (e.target as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  watchArrivals();
  const input = $<HTMLInputElement>('#file');
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="open"]')) btn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { if (input.files?.length) loadFiles([...input.files]); input.value = ''; });
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="sample"]')) btn.addEventListener('click', () => load(sampleEvents(), 'sample', '', sampleCheckins()));
  // processing a video: the choices first (the video, what to look for, the people to recognise)
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="upload"]')) btn.addEventListener('click', () => openProcess(btn));
  const videoInput = $<HTMLInputElement>('#video-file');
  videoInput.addEventListener('change', () => { if (videoInput.files?.[0]) setVideo(videoInput.files[0]); videoInput.value = ''; });
  $('#upload-choose').addEventListener('click', () => videoInput.click());
  for (const b of document.querySelectorAll<HTMLInputElement>('#upload-features input[name="feature"]')) b.addEventListener('change', renderProcess);
  $('#refs-add').addEventListener('click', () => addPerson(true));
  const dialog = $<HTMLDialogElement>('#upload-dialog');
  // Enter in a name field would submit the form with its first button (Cancel): it does nothing instead
  dialog.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).matches('input[type="text"]')) e.preventDefault(); });
  dialog.addEventListener('close', () => {
    const start = closeProcess(dialog.returnValue === 'start' && !processProblem());
    dialog.returnValue = '';
    // focus goes to what comes next: the job's Cancel, or back to what opened the choices
    const back = proc.opener && proc.opener.isConnected && !proc.opener.closest('[hidden], details:not([open])') ? proc.opener : summary;
    requestAnimationFrame(() => (start && !$('#job').hidden ? $('#job-cancel') : back).focus());
  });
  $('#job-cancel').addEventListener('click', cancelJob);
  $('#job-dismiss').addEventListener('click', () => {
    clearTimeout(state.job.timer);
    state.job = { job: null, xhr: null, sent: 0, total: 0, name: '', timer: undefined, refs: null };
    renderJob();
    summary.focus();
  });
  $<HTMLSelectElement>('#door-day').addEventListener('change', (e) => { state.door.day = (e.target as HTMLSelectElement).value; renderDoor(); announce(`Door check-ins for ${dayName(state.door.day)}.`); });
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="live"]')) btn.addEventListener('click', () => {
    state.live.paused = false;
    const p = $<HTMLButtonElement>('#live-pause');
    p.setAttribute('aria-pressed', 'false');
    startLive();
  });
  for (const b of document.querySelectorAll('[data-action="export"]')) b.addEventListener('click', exportCsv);
  for (const b of document.querySelectorAll('[data-action="print"]')) b.addEventListener('click', printReport);
  const pause = $<HTMLButtonElement>('#live-pause');
  pause.addEventListener('click', () => {
    state.live.paused = !state.live.paused;
    pause.setAttribute('aria-pressed', String(state.live.paused));
    renderOrigin();
    // Right now holds still with the log: its dot and its arcs stop too
    syncFrozen();
    stageLoop();
    if (!state.live.paused) pollNow();
    announce(state.live.paused ? 'Live updates paused.' : 'Live updates resumed.');
  });

  // after a filter change, say what is shown now (the summary sentence is the answer)
  const announceView = (lead: string) => requestAnimationFrame(() => requestAnimationFrame(() => announce(`${lead} ${$('#insight').textContent ?? ''}`)));
  $<HTMLSelectElement>('#f-session').addEventListener('change', (e) => { state.session = (e.target as HTMLSelectElement).value; state.source = ALL; render(); announceView('Showing the selected run.'); });
  $<HTMLSelectElement>('#f-source').addEventListener('change', (e) => {
    state.source = (e.target as HTMLSelectElement).value; state.showAllCameras = false; render();
    announceView(state.source === ALL ? 'Showing all cameras.' : `Showing ${state.source}.`);
  });
  $<HTMLSelectElement>('#trend-cam').addEventListener('change', (e) => { state.chartSource = (e.target as HTMLSelectElement).value; render(); announce(`Chart shows ${state.chartSource}.`); });
  for (const b of document.querySelectorAll<HTMLButtonElement>('#time-mode button')) {
    b.addEventListener('click', () => {
      state.timeMode = b.dataset.mode as 'clock' | 'run';
      render();
      announce(state.timeMode === 'clock' ? 'Times shown as clock time.' : 'Times shown as time into the run.');
    });
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('#metric-tabs button')) {
    b.addEventListener('click', () => {
      state.metric = b.dataset.metric as Metric;
      render();
      announce(`Chart shows ${METRICS[state.metric].name.toLowerCase()}.`);
    });
  }
  for (const toggle of document.querySelectorAll<HTMLButtonElement>('[data-twin]')) {
    const host = document.getElementById(toggle.dataset.twin!)!;
    toggle.addEventListener('click', () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(on));
      $('.twin-table', host).hidden = !on;
      $('.twin-chart', host).hidden = on;
      if (host.id === 'trend') $('#metric-tabs').hidden = on;
      // a figure folded away opens with its table: Table view always shows something
      const fold = $('.twin-table', host).closest<HTMLDetailsElement>('details.fold');
      if (fold && on) fold.open = true;
    });
  }
  $('#cameras-more').addEventListener('click', () => { state.showAllCameras = true; render(); });
  // after "show more", focus the first new row so keyboard users are not dropped to <body>
  const focusRow = (tbody: string, index: number) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const row = document.querySelectorAll<HTMLTableRowElement>(`${tbody} tr`)[index];
    if (row) { row.tabIndex = -1; row.focus(); }
  }));
  $('#people-more').addEventListener('click', () => { const n = state.peopleLimit; state.peopleLimit += PAGE; render(); focusRow('#people tbody', n); });
  $('#log-more').addEventListener('click', () => { const n = state.logLimit; state.logLimit += LOG_PAGE; render(); focusRow('#log tbody', n); });

  for (const chip of document.querySelectorAll<HTMLButtonElement>('#log-kinds button')) {
    chip.addEventListener('click', () => {
      state.logKind = chip.dataset.kind ?? 'all';
      state.logLimit = LOG_PAGE;
      for (const c of document.querySelectorAll('#log-kinds button')) c.setAttribute('aria-pressed', String(c === chip));
      render();
      requestAnimationFrame(() => requestAnimationFrame(() => announce($('#log-count').textContent ?? '')));
    });
  }
  let debounce = 0;
  $<HTMLInputElement>('#log-search').addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      state.logQuery = (e.target as HTMLInputElement).value; state.logLimit = LOG_PAGE; render();
      requestAnimationFrame(() => requestAnimationFrame(() => announce(`${$('#log-count').textContent} match`)));
    }, 250);
  });
  for (const th of document.querySelectorAll<HTMLElement>('#people th[data-sort] button')) {
    th.addEventListener('click', () => {
      const key = th.parentElement!.dataset.sort!;
      state.peopleSort = { key, dir: state.peopleSort.key === key ? -state.peopleSort.dir : key === 'start' || key === 'person' || key === 'source' ? 1 : -1 };
      render();
      announce(`People sorted by ${th.textContent?.trim().toLowerCase()}, ${state.peopleSort.dir > 0 ? 'ascending' : 'descending'}.`);
    });
  }

  // drop a CSV anywhere on the page
  const overlay = $('#drop');
  let depth = 0;
  addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { depth++; overlay.hidden = false; } });
  addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; overlay.hidden = true; } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    overlay.hidden = true;
    const files = [...(e.dataTransfer?.files ?? [])];
    const video = files.find(isVideo);
    if (video) openProcess(null, video);
    else if (files.length) loadFiles(files);
  });
  addEventListener('scroll', followTip, { passive: true });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

  // keep the "checked N s ago" honest without re-rendering the charts; the door's "now" line moves,
  // but never under the reader's pointer or keyboard focus (a rebuilt bar would drop both)
  setInterval(() => {
    if (state.origin !== 'live') return;
    renderOrigin();
    const chart = $('#door-chart');
    if (!chart.contains(document.activeElement) && !chart.matches(':hover')) renderDoor();
  }, 5000);
  if (reduceMotion()) document.documentElement.classList.add('reduce-motion');
  // the door's time labels are spaced for the room they have: a resize redraws the chart (not under focus)
  const doorChart = $('#door-chart');
  new ResizeObserver(() => {
    if ($('#door').hidden || doorChart.contains(document.activeElement)) return;
    if (Math.abs(doorChart.clientWidth - Number(doorChart.dataset.w || 0)) > 40) renderDoor();
  }).observe(doorChart);
}

/** Restore run, camera and chart from a shared link, after the data is in. */
function applyUrl(params: URLSearchParams) {
  const run = params.get('run');
  const camera = params.get('camera');
  const metric = params.get('metric') as Metric | null;
  if (run) state.session = run;
  if (camera) state.source = camera;
  // own keys only: ?metric=constructor (or any Object.prototype name) is not a metric
  if (metric && Object.hasOwn(METRICS, metric)) state.metric = metric;
  if (params.get('time') === 'run') state.timeMode = 'run';
  render();
}

/** One frame for the page's shell (the ink band under the intro) before the board is built. Built
 *  before the first frame, the board kept the browser waiting on the way in from another page:
 *  paint holding ran out and a blank frame showed between the two pages. In a background tab, where
 *  frames don't come, the timeout goes on without one. */
const firstPaint = () => new Promise<void>((done) => {
  const t = window.setTimeout(done, 150);
  requestAnimationFrame(() => window.setTimeout(() => { clearTimeout(t); done(); }, 0));
});

async function boot() {
  wire();
  setupStage();
  await firstPaint();
  const params = new URLSearchParams(location.search);
  if (params.has('sample')) {
    load(sampleEvents(), 'sample', '', sampleCheckins());
    applyUrl(params);
    // a server behind the sample still offers its live log and video processing
    if (await detectLive()) { state.live.available = true; renderOrigin(); }
    return;
  }
  if (await detectLive()) {
    state.live.available = true;
    await startLive();
    applyUrl(params);
    return;
  }
  render();
}

boot();
