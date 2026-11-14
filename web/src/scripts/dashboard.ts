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
  ACTIVITIES, bucketSize, clock, COLUMNS, countMoments, extendOpen, flowOf, fromApiRows, label, LogFormatError, median,
  METRICS, metricSteps, occupancyOf, parseEventsCsv, pct, peakOf, personKey, POSTURES, presenceOf,
  sessionDate, sessionName, sessionsOf, sourcesOf, span, staysOf, sumLabels, totalsOf, valueAt, windowOf,
  type Metric, type MonitorEvent, type Presence,
} from '../lib/events';
import { SAMPLE_SESSION, sampleEvents } from '../lib/sample';

type Origin = 'none' | 'live' | 'file' | 'sample';

const LATEST = '__latest';
const ALL = '__all';
const POLL_MS = 3000;
const QUIET_S = 45;
const CAMERA_CARDS = 6;
const SPLIT_ROWS = 6;
const FEED = 60;
const PAGE = 100;
const LOG_PAGE = 25;
const METRIC_KEYS = Object.keys(METRICS) as Metric[];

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
  /** the side panel: highlights for a finished run, moments while following live (user can switch) */
  side: '' as '' | 'highlights' | 'moments',
  /** cameras whose Table view is open, kept across re-renders */
  cameraTables: new Set<string>(),
  live: { last: 0, timer: 0 as number | undefined, ok: false, updated: 0, lastNew: 0, available: false, paused: false },
};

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
  if (!best.n) {
    add(state.origin === 'live' ? 'Watching. People appear here once their first activity ends.' : 'No one was in view in this run.');
    return;
  }
  add(state.origin === 'live' ? 'So far, busiest ' : 'Busiest ');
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

function meter(share: number, series: string) {
  const bar = el('div', { class: `meter c-${series}`, 'aria-hidden': 'true' });
  const fill = el('span');
  fill.style.width = `${Math.min(100, Math.max(0, share * 100))}%`;
  bar.append(fill);
  return bar;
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

  const wrap = $('#tiles');
  wrap.replaceChildren();
  const tile = (name: string, value: string, sub: string, viz?: Element, extra = '') => {
    const t = el('article', { class: `kpi ${extra}`.trim() });
    t.append(el('h3', { class: 'kpi__label' }, name), el('p', { class: 'kpi__value' }, value), el('p', { class: 'kpi__sub' }, sub));
    if (viz) t.append(viz);
    wrap.append(t);
    return t;
  };

  const seen = tile('Visits', presence.length.toLocaleString('en'),
    `${plural(slice.scope.length, 'camera')} · ${state.origin === 'live' ? `${still} still here` : `${still} still in view at the end`}`, undefined, 'kpi--hero');
  seen.append(el('p', { class: 'kpi__foot' }, `${moments.enter} came in · ${moments.exit} left. See how visits are counted, below.`));

  tile('Busiest moment', best.n.toLocaleString('en'),
    best.n ? `${best.n === 1 ? 'person' : 'people'} at once, at ${at(best.t)}${multi ? ` on ${best.source}` : ''} · average ${windowOf(slice.cameras.get(best.source)!.occupancy, 0, slice.cameras.get(best.source)!.length).mean.toFixed(1)}` : 'no one in view yet',
    best.n ? sparkline(slice.cameras.get(best.source)!.occupancy, slice.cameras.get(best.source)!.length, best) : undefined);

  const hist = el('div', { class: 'mini-hist', 'aria-hidden': 'true' });
  const most = Math.max(1, ...stays.map((s) => s.left + s.stayed));
  for (const s of stays) {
    const bar = el('span');
    bar.style.height = `${Math.max(4, ((s.left + s.stayed) / most) * 100)}%`;
    hist.append(bar);
  }
  tile('Typical visit', presence.length ? span(median(presence.map((p) => p.end - p.start))) : '–',
    'half of all visits lasted longer', presence.length ? hist : undefined);

  tile('At a computer', working ? pct(working, inView) : '–', working ? `${dur(working)} of ${dur(inView)} in view` : `not seen yet · ${dur(inView)} in view`, meter(inView ? working / inView : 0, 'working'));
  tile('On the phone', phone ? dur(phone) : '–', phone ? `${pct(phone, inView)} of time in view · ${dur(totals.on_call ?? 0)} on calls` : `not seen yet · ${dur(inView)} in view`, meter(inView ? phone / inView : 0, 'using-phone'));
}

/* ------------------------------------------------------------------ render: the run ribbon */

/** The band's ribbon: each camera's people in view across the run as a silhouette, one lane per
 *  camera on a shared scale (videos of a folder run are lined up by time into each video, so
 *  they are never added together), ▶ arrivals and ◀ departures marked under each lane
 *  (user, 2026-11-14: unique visuals). */
function renderRibbon(slice: Slice) {
  const host = $('#ribbon');
  const cams = slice.scope.map((s) => slice.cameras.get(s)!).filter((c) => c && c.presence.length);
  host.hidden = !cams.length;
  if (host.hidden) return;
  const length = Math.max(1, ...cams.map((c) => c.length));
  const top = Math.max(1, ...cams.map((c) => peakOf(c.occupancy).n));
  const W = 1000, H = cams.length > 1 ? 40 : 64;
  const x = (t: number) => (t / length) * W;
  const y = (n: number) => H - 1 - (n / top) * (H - 7);
  const still = host.dataset.drawn === '1';
  host.dataset.drawn = '1';
  host.style.setProperty('--lane-h', `${H}px`);
  const lanes = cams.map((cam, k) => {
    let d = `M0,${y(0)}`;
    let prev = 0;
    for (const [t, n] of cam.occupancy) { d += ` L${x(t)},${y(prev)} L${x(t)},${y(n)}`; prev = n; }
    d += ` L${x(cam.length)},${y(prev)}`;
    const root = svg('svg', { class: `ribbon__svg${still ? ' ribbon__svg--still' : ''}`, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    root.style.setProperty('--k', String(k));
    root.append(svg('path', { d: `${d} L${x(cam.length)},${H} L0,${H} Z`, class: 'ribbon__area' }), svg('path', { d, class: 'ribbon__line' }));
    const plot = el('div', { class: 'ribbon__lane-plot' });
    plot.append(root);
    const peak = peakOf(cam.occupancy);
    if (peak.n) {
      const dot = el('span', { class: 'ribbon__peak' });
      dot.style.left = `${(x(peak.t) / W) * 100}%`;
      dot.style.top = `${(y(peak.n) / H) * 100}%`;
      plot.append(dot);
    }
    const marks = el('div', { class: 'ribbon__marks' });
    for (const e of cam.events) {
      if (e.kind !== 'change' || (e.label !== 'enter' && e.label !== 'exit')) continue;
      const m = el('i', { class: `rib-g rib-g--${e.label}` });
      m.style.left = `${(e.start / length) * 100}%`;
      marks.append(m);
    }
    plot.append(marks);
    const lane = el('div', { class: 'ribbon__lane' });
    lane.append(el('span', { class: 'ribbon__name' }, cams.length > 1 ? cam.source : ''), plot);
    return lane;
  });
  $('#ribbon-plot').replaceChildren(...lanes);
  const best = busiest(slice);
  $('#ribbon-start').textContent = at(0, false);
  $('#ribbon-peak').textContent = best.n ? `most at once: ${best.n}${cams.length > 1 ? ` on ${best.source}` : ''}` : '';
  $('#ribbon-end').textContent = at(length, false);
  $('#ribbon-cap').textContent = cams.length > 1 ? 'People in view, camera by camera' : 'People in view across the run';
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

  for (const b of document.querySelectorAll<HTMLButtonElement>('#side-tabs button')) {
    b.addEventListener('click', () => { state.side = b.dataset.side as 'highlights' | 'moments'; render(); });
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('#time-mode button')) {
    b.addEventListener('click', () => {
      state.timeMode = b.dataset.mode as 'clock' | 'run';
      render();
      announce(state.timeMode === 'clock' ? 'Times shown as clock time.' : 'Times shown as time into the run.');
    });
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('#metric-tabs button')) {
    b.setAttribute('aria-pressed', String(b.dataset.metric === state.metric));
  }
  const series = Object.fromEntries(METRIC_KEYS.map((m) => [m, metricSteps(m, cam.events, cam.presence)])) as Record<Metric, [number, number][]>;
  const steps = series[state.metric];
  const peak = peakOf(steps);
  $('#trend-title').textContent = METRICS[state.metric].name;
  $('#trend-sub').textContent = `${source} · ${dur(cam.length)} ${state.origin === 'live' ? 'so far' : 'recorded'}${peak.n ? ` · most at once: ${peak.n} at ${at(peak.t)}` : ''}`;

  const size = bucketSize(cam.length);
  const flows = flowOf(cam.events, size, cam.length);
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

const PAD = { l: 40, r: 14 };
/** the trend chart's keyboard cursor survives redraws (live updates, resize) */
let trendCursor = -1;
/** a person row that had focus before a re-render; refocused once its new row is drawn */
let pendingRowFocus: string | null = null;

function drawTrend(host: HTMLElement, cam: Camera, series: Record<Metric, [number, number][]>, peak: { t: number; n: number }) {
  const width = host.clientWidth;
  if (!width) return;
  const H = width < 520 ? 210 : 260, T = 22, B = 28;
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
  const grad = svg('linearGradient', { id: 'trend-fill', x1: 0, x2: 0, y1: 0, y2: 1 });
  grad.append(svg('stop', { offset: '0%', class: 'trend-stop-a' }), svg('stop', { offset: '100%', class: 'trend-stop-b' }));
  defs.append(grad);
  root.append(defs);

  const grid = svg('g', { class: 'grid' });
  for (const n of ticks) {
    grid.append(svg('line', { x1: PAD.l, x2: PAD.l + plot, y1: y(n), y2: y(n), class: n === 0 ? 'baseline' : 'hline' }));
    grid.append(svgText({ x: PAD.l - 10, y: y(n) + 4, 'text-anchor': 'end', class: 'axis-text' }, String(n)));
  }
  const xt = niceTicks(cam.length, Math.max(2, Math.floor(plot / 96)));
  xt.forEach((t, i) => grid.append(svgText({ x: x(t), y: H - 8, 'text-anchor': i === 0 ? 'start' : x(t) > width - 30 ? 'end' : 'middle', class: 'axis-text' }, at(t, cam.length < 1200))));
  root.append(grid);

  if (steps.length) {
    let d = `M${x(0)},${y(0)}`;
    let prev = 0;
    for (const [t, n] of steps) { d += ` L${x(t)},${y(prev)} L${x(t)},${y(n)}`; prev = n; }
    d += ` L${x(cam.length)},${y(prev)}`;
    root.append(svg('path', { d: `${d} L${x(cam.length)},${y(0)} Z`, class: 'trend-area' }));
    root.append(svg('path', { d, class: 'trend-line', pathLength: 1 }));
  } else {
    root.append(svgText({ x: PAD.l + plot / 2, y: T + (H - T - B) / 2, 'text-anchor': 'middle', class: 'chart-empty' }, `No one ${state.metric === 'inview' ? 'in view' : METRICS[state.metric].short.toLowerCase()} on this camera yet`));
  }

  // the peak, labelled on the chart
  if (peak.n) {
    const px = x(peak.t), py = y(peak.n);
    const g = svg('g', { class: 'peak' });
    g.append(svg('circle', { cx: px, cy: py, r: 4.5 }));
    const text = `Most at once: ${peak.n} · ${at(peak.t)}`;
    const anchor = px > width - 150 ? 'end' : px < PAD.l + 80 ? 'start' : 'middle';
    g.append(svgText({ x: px, y: Math.max(12, py - 11), 'text-anchor': anchor, class: 'peak-label' }, text));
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

function drawFlow(host: HTMLElement, cam: Camera, flows: ReturnType<typeof flowOf>, size: number) {
  const width = host.clientWidth;
  if (!width) return;
  const H = 92, mid = H / 2;
  const plot = width - PAD.l - PAD.r;
  const most = Math.max(1, ...flows.map((f) => Math.max(f.enter, f.exit)));
  const x = (t: number) => PAD.l + (t / cam.length) * plot;
  const h = (n: number) => (n / most) * (mid - 12);
  const root = svg('svg', { width, height: H, viewBox: `0 0 ${width} ${H}`, 'aria-hidden': 'true' });
  root.append(svg('line', { class: 'baseline', x1: PAD.l, x2: PAD.l + plot, y1: mid, y2: mid }));
  root.append(svgText({ x: PAD.l - 10, y: 14, 'text-anchor': 'end', class: 'axis-text' }, String(most)));
  root.append(svgText({ x: PAD.l - 10, y: H - 4, 'text-anchor': 'end', class: 'axis-text' }, String(most)));
  const total = flows.reduce((n, f) => n + f.enter + f.exit, 0);
  if (!total) {
    root.append(svgText({ x: PAD.l + plot / 2, y: mid - 10, 'text-anchor': 'middle', class: 'chart-empty' }, 'No arrivals or departures logged here.'));
    root.append(svgText({ x: PAD.l + plot / 2, y: mid + 10, 'text-anchor': 'middle', class: 'chart-empty' }, 'On a live camera, mark the doors once to count them (see Get started).'));
  }
  for (const f of flows) {
    const x0 = x(f.t) + 1;
    const w = Math.max(2, x(Math.min(cam.length, f.t + size)) - x(f.t) - 2);
    const g = svg('g', { class: 'flow-bucket' });
    g.append(svg('rect', { x: x0 - 1, y: 0, width: w + 2, height: H, fill: 'transparent' }));
    if (f.enter) g.append(svg('rect', { class: 'flow-in', x: x0, y: mid - 1 - h(f.enter), width: w, height: h(f.enter), rx: Math.min(3, w / 2) }));
    if (f.exit) g.append(svg('rect', { class: 'flow-out', x: x0, y: mid + 1, width: w, height: h(f.exit), rx: Math.min(3, w / 2) }));
    if (f.enter || f.exit) {
      hoverable(g, () => [[String(f.enter), f.enter === 1 ? 'entry' : 'entries'], [String(f.exit), f.exit === 1 ? 'exit' : 'exits']],
        () => `${at(f.t)} – ${at(Math.min(cam.length, f.t + size))} · ${cam.source}`);
    }
    root.append(g);
  }
  host.replaceChildren(root);
}

/* ------------------------------------------------------------------ render: highlights */

const ICON: Record<string, string> = {
  peak: 'M3 20h18M6 16l4-6 3 3 5-8',
  empty: 'M4 7h16v10H4zM9 12h6',
  door: 'M6 21V4h9l3 2v15M13 12h.01M3 21h18',
  desk: 'M3 18h18M6 18v-6h12v6M9 12V7h6v5',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  seat: 'M7 4v8h10M7 12l-1 8M17 12v8M5 12h14',
  cams: 'M3 7h12v10H3zM15 10l6-3v10l-6-3',
};
const iconSvg = (name: string) => {
  const s = svg('svg', { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  s.append(svg('path', { d: ICON[name] }));
  return s;
};

interface Highlight { icon: string; parts: (string | [string])[]; show?: { label: string; go: () => void } }

/** Room-level facts worked out from the log, in plain words. Never ranks a person. */
function highlights(slice: Slice): Highlight[] {
  const out: Highlight[] = [];
  const multi = slice.scope.length > 1;
  const on = (s: string) => (multi ? ` on ${s}` : '');
  const showChart = (source: string, metric: Metric) => () => {
    state.chartSource = source; state.metric = metric; render();
    document.getElementById('trend')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  };
  // busiest moment and how long it lasted
  const best = busiest(slice);
  if (best.n) {
    const steps = slice.cameras.get(best.source)!.occupancy;
    const after = steps.find(([t, n]) => t > best.t && n < best.n);
    const held = (after ? after[0] : slice.cameras.get(best.source)!.length) - best.t;
    out.push({ icon: 'peak', parts: ['Busiest ', [when(best.t)], `${on(best.source)}: `, [plural(best.n, 'person', 'people')], ` in view for ${dur(held)}.`], show: { label: 'Show', go: showChart(best.source, 'inview') } });
  }
  // the longest stretch with nobody in view (30 s or more)
  let gap = { source: '', from: 0, len: 0 };
  for (const s of slice.scope) {
    const cam = slice.cameras.get(s)!;
    let prevT = 0, prevN = 0;
    for (const [t, n] of [...cam.occupancy, [cam.length, -1] as [number, number]]) {
      if (prevN === 0 && t - prevT > gap.len) gap = { source: s, from: prevT, len: t - prevT };
      prevT = t; prevN = n;
    }
  }
  if (gap.len >= 30) out.push({ icon: 'empty', parts: ['Empty for ', [dur(gap.len)], `, from ${when(gap.from)}${on(gap.source)}.`], show: { label: 'Show', go: showChart(gap.source, 'inview') } });
  else if (slice.presence.length) out.push({ icon: 'empty', parts: ['Never empty for ', ['more than 30 s'], ' once someone arrived.'] });
  // when most people came in
  let arrivals = { source: '', t: 0, n: 0, size: 30 };
  for (const s of slice.scope) {
    const cam = slice.cameras.get(s)!;
    const size = cam.length <= 600 ? 60 : cam.length <= 7200 ? 300 : 900; // whole minutes, 5 or 15 min: readable
    for (const f of flowOf(cam.events, size, cam.length)) if (f.enter > arrivals.n) arrivals = { source: s, t: f.t, n: f.enter, size };
  }
  if (arrivals.n) out.push({ icon: 'door', parts: ['Most arrivals: ', [`${plural(arrivals.n, 'person', 'people')} in ${dur(arrivals.size)}`], `, ${base ? `from ${at(arrivals.t, false)}` : `from ${clock(arrivals.t)} into the run`}${on(arrivals.source)}.`], show: { label: 'Show', go: showChart(arrivals.source, 'inview') } });
  else out.push({ icon: 'door', parts: ['No arrivals or departures were logged. ', ['Mark the doors'], ' to count them.'] });
  // where the time went
  const totals = sumLabels(slice.events);
  const inView = slice.presence.reduce((n, p) => n + (p.end - p.start), 0);
  if (inView > 0) {
    const working = totals.working ?? 0, phone = (totals.using_phone ?? 0) + (totals.on_call ?? 0);
    out.push({ icon: 'desk', parts: [[pct(working, inView)], ' of the time in view was marked as computer work.'], show: working ? { label: 'Show', go: showChart(trendCamera(slice), 'working') } : undefined });
    if (phone) out.push({ icon: 'phone', parts: [[dur(phone)], ' on the phone', totals.on_call ? `, ${dur(totals.on_call)} of it on calls.` : '.'], show: { label: 'Show', go: showChart(trendCamera(slice), 'phone') } });
    const posture = POSTURES.reduce((n, k) => n + (totals[k] ?? 0), 0);
    if (posture) out.push({ icon: 'seat', parts: ['People were seated for ', [pct(totals.sitting ?? 0, posture)], ' of the time their posture was clear.'], show: { label: 'Show', go: showChart(trendCamera(slice), 'sitting') } });
  }
  // cameras side by side
  if (multi) {
    const ranked = slice.scope.map((s) => ({ s, visits: slice.cameras.get(s)!.presence.length, peak: peakOf(slice.cameras.get(s)!.occupancy).n }))
      .sort((a, b) => b.visits - a.visits || b.peak - a.peak);
    const [a, b] = ranked;
    if (a && b && (a.visits !== b.visits || a.peak !== b.peak)) out.push({ icon: 'cams', parts: [[a.s], ` was busier: ${plural(a.visits, 'visit')}, up to ${a.peak} at once, against ${b.visits} and ${b.peak} on ${b.s}.`] });
  }
  return out;
}

function renderHighlights(slice: Slice) {
  const list = $('#insights');
  list.replaceChildren();
  for (const h of highlights(slice)) {
    const li = el('li', { class: 'insight-item' });
    const ic = el('span', { class: `insight-item__icon i-${h.icon}` });
    ic.append(iconSvg(h.icon));
    const p = el('p');
    for (const part of h.parts) p.append(typeof part === 'string' ? document.createTextNode(part) : el('strong', {}, part[0]));
    li.append(ic, p);
    if (h.show) {
      const b = el('button', { type: 'button', class: 'insight-item__show' }, h.show.label);
      b.setAttribute('aria-label', `${h.show.label} on the chart: ${p.textContent}`);
      b.addEventListener('click', h.show.go);
      li.append(b);
    }
    list.append(li);
  }
  // which side is showing: the user's choice, else moments while live, highlights otherwise
  const side = state.side || (state.origin === 'live' ? 'moments' : 'highlights');
  $('#side-highlights').hidden = side !== 'highlights';
  $('#side-moments').hidden = side !== 'moments';
  for (const b of document.querySelectorAll<HTMLButtonElement>('#side-tabs button')) b.setAttribute('aria-pressed', String(b.dataset.side === side));
}

/* ------------------------------------------------------------------ render: how this was counted */

function renderCounted(slice: Slice) {
  const moments = countMoments(slice.events);
  const kinds = new Set(slice.events.map((e) => e.kind));
  const lengths = slice.scope.map((s) => `${s}: ${dur(slice.cameras.get(s)!.length)}`).join(' · ');
  const items: [string, string][] = [
    ['Visits', 'A visit runs from when someone comes into view until they leave it. Someone who leaves and comes back, or is hidden for more than about 5 s, counts as a new visit. Nobody is identified.'],
    ['Arrivals and departures', moments.enter + moments.exit
      ? `${moments.enter} arrivals and ${moments.exit} departures were logged, through a marked door or the edge of the picture.`
      : 'None were logged in this run. On a live camera they are counted only once the doors are marked.'],
    ['Activities', kinds.has('activity')
      ? 'Phone use and calls were tested on public video. Computer work (seated with a computer within reach) has not been tested yet, so treat its time as a guide.'
      : 'No activity was logged in this run.'],
    ['Recording', `${lengths}. ${base ? 'Times are clock times.' : 'Times count from the start of each video or live run.'}`],
    ['Privacy', 'People get anonymous numbers that reset for each video. This list holds no images and no names. Everything here is worked out in your browser; nothing is uploaded.'],
  ];
  const list = $('#counted-list');
  list.replaceChildren(...items.map(([t, d]) => { const div = el('div'); div.append(el('dt', {}, t), el('dd', {}, d)); return div; }));
}

/* ------------------------------------------------------------------ render: moments feed */

const VERBS: Record<string, string> = { enter: 'entered', exit: 'exited', 'sit down': 'sat down', 'stand up': 'stood up' };
const WHERE: Record<string, string> = { edge: ' at the edge or a door', inside: ' not at the edge or a door' };

function feedText(e: MonitorEvent): string {
  if (e.kind === 'appeared') return `appeared${WHERE[e.label] ?? ''}`;
  if (e.kind === 'left') return `left view${WHERE[e.label] ?? ''}`;
  return VERBS[e.label] ?? label(e.label);
}

function renderFeed(slice: Slice) {
  const live = state.origin === 'live';
  // an enter or exit moment already says the person appeared or left: show one line, not two
  const moments = new Set(slice.events.filter((e) => e.kind === 'change').map((e) => `${personKey(e)}|${e.label}|${e.start}`));
  const echo = (e: MonitorEvent) =>
    (e.kind === 'appeared' && moments.has(`${personKey(e)}|enter|${e.start}`)) || (e.kind === 'left' && moments.has(`${personKey(e)}|exit|${e.start}`));
  const rows = slice.events
    .filter((e) => (e.kind === 'change' || e.kind === 'appeared' || e.kind === 'left') && !echo(e))
    .sort(live ? (a, b) => b.id - a.id : (a, b) => b.start - a.start || b.id - a.id)
    .slice(0, FEED);
  $('#feed-sub').textContent = live
    ? 'Newest first, as the monitor writes them'
    : `Latest first, by time into ${slice.scope.length > 1 ? 'each video or live run' : 'the video or live run'}`;
  $('#feed-title').textContent = live ? 'Live moments' : 'Moments';
  const list = $('#feed');
  list.replaceChildren();
  const multi = slice.scope.length > 1;
  for (const e of rows) {
    const li = el('li', { class: `feed-item${state.fresh.has(e.id) ? ' is-new' : ''}` });
    const icon = svg('svg', { width: 22, height: 22, viewBox: '0 0 22 22', 'aria-hidden': 'true', class: `feed-glyph k-${e.kind}` });
    if (e.kind === 'change') icon.append(moment(e.label, 11, 11, 5));
    else icon.append(svg('circle', { cx: 11, cy: 11, r: 5 }));
    const text = el('p', { class: 'feed-text' });
    text.append(el('strong', {}, personName(e)), document.createTextNode(` ${feedText(e)}`));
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

const PART_NAMES: Record<string, string> = { unreadable: 'Posture not readable', none: 'No recognised activity' };
const partName = (k: string) => PART_NAMES[k] ?? label(k);

function renderSplit(slice: Slice) {
  const groups: { id: string; keys: string[]; rest: string }[] = [
    { id: 'split-posture', keys: [...POSTURES], rest: 'unreadable' },
    { id: 'split-activity', keys: [...ACTIVITIES], rest: 'none' },
  ];
  const rows: [string, MonitorEvent[], Presence[]][] = [];
  if (slice.scope.length > 1) rows.push(['All cameras', slice.events, slice.presence]);
  for (const s of slice.scope.slice(0, SPLIT_ROWS)) {
    const cam = slice.cameras.get(s)!;
    rows.push([s, cam.events, cam.presence]);
  }
  const tbody = $('#split-table tbody');
  tbody.replaceChildren();
  for (const g of groups) {
    const host = $(`#${g.id}`);
    const legend = $('.split-legend', host);
    legend.replaceChildren(...[...g.keys, g.rest].map((k) => {
      const li = el('li');
      li.append(el('span', { class: `swatch c-${cls(k)}`, 'aria-hidden': 'true' }), document.createTextNode(partName(k)));
      return li;
    }));
    const wrap = $('.split-rows', host);
    wrap.replaceChildren();
    for (const [name, events, presence] of rows) {
      const totals = sumLabels(events);
      const whole = presence.reduce((n, p) => n + (p.end - p.start), 0);
      const known = g.keys.reduce((n, k) => n + (totals[k] ?? 0), 0);
      const parts: [string, number][] = [...g.keys.map((k) => [k, totals[k] ?? 0] as [string, number]), [g.rest, Math.max(0, whole - known)]];
      const row = el('div', { class: 'split-row' });
      row.append(el('p', { class: `split-name${name === 'All cameras' ? '' : ' mono'}` }, name));
      const bar = el('div', { class: 'split-bar', role: 'img',
        'aria-label': `${name}: ` + parts.map(([k, v]) => `${partName(k)} ${pct(v, whole)}`).join(', ') });
      for (const [key, value] of parts) {
        const tr = el('tr');
        tr.append(el('td', {}, name), el('td', {}, partName(key)), el('td', { class: 'num' }, span(value)), el('td', { class: 'num' }, pct(value, whole)));
        tbody.append(tr);
        if (!whole || value <= 0) continue;
        const block = el('div', { class: `split-part c-${cls(key)}` });
        block.style.flexGrow = String(value / whole);
        const text = el('span', {}, pct(value, whole));
        block.append(text);
        bar.append(block);
        hoverable(block, () => [[pct(value, whole), partName(key)], [span(value), 'of time in view']], () => name);
        // only label a block the label fits in, with padding; the table keeps the value
        requestAnimationFrame(() => { if (text.offsetWidth + 14 > block.clientWidth) text.remove(); });
      }
      if (!whole) bar.append(el('span', { class: 'split-empty' }, 'Nothing in view yet'));
      row.append(bar);
      wrap.append(row);
    }
  }
}

/* ------------------------------------------------------------------ render: time in view */

function renderStays(slice: Slice) {
  const stays = staysOf(slice.presence);
  const med = median(slice.presence.map((p) => p.end - p.start));
  $('#stays-sub').textContent = slice.presence.length
    ? `${plural(slice.presence.length, 'visit')} · typical ${span(med)}`
    : 'No one in view yet';
  const body = $('#stays-table tbody');
  body.replaceChildren();
  for (const s of stays) {
    const tr = el('tr');
    tr.append(el('th', { scope: 'row' }, s.name), el('td', { class: 'num' }, String(s.left)), el('td', { class: 'num' }, String(s.stayed)));
    body.append(tr);
  }
  observe($('#stays-chart'), () => drawStays($('#stays-chart'), stays));
}

function drawStays(host: HTMLElement, stays: ReturnType<typeof staysOf>) {
  const width = host.clientWidth;
  if (!width) return;
  const H = 236, T = 22, B = 30, L = 4;
  const most = Math.max(1, ...stays.map((s) => s.left + s.stayed));
  const slot = (width - L) / stays.length;
  const w = Math.min(64, slot * 0.62);
  const y = (n: number) => (n / most) * (H - T - B);
  const root = svg('svg', { width, height: H, viewBox: `0 0 ${width} ${H}`, 'aria-hidden': 'true' });
  root.append(svg('line', { class: 'baseline', x1: 0, x2: width, y1: H - B, y2: H - B }));
  stays.forEach((s, i) => {
    const cx = L + slot * i + slot / 2;
    const g = svg('g', { class: 'stay' });
    g.append(svg('rect', { x: cx - slot / 2, y: 0, width: slot, height: H, fill: 'transparent' }));
    const hl = y(s.left), hs = y(s.stayed);
    if (s.left) g.append(svg('rect', { class: 'stay-left', x: cx - w / 2, y: H - B - hl, width: w, height: hl, rx: 3 }));
    if (s.stayed) g.append(svg('rect', { class: 'stay-stayed', x: cx - w / 2 + 0.75, y: H - B - hl - hs + 0.75, width: w - 1.5, height: Math.max(0, hs - 1.5), rx: 3 }));
    const n = s.left + s.stayed;
    g.append(svgText({ x: cx, y: H - B - hl - hs - 7, 'text-anchor': 'middle', class: 'bar-value' }, String(n)));
    g.append(svgText({ x: cx, y: H - 9, 'text-anchor': 'middle', class: 'axis-text' }, s.name));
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
      const cell = el('span', { class: m < 0 ? 'heat-cell is-out' : 'heat-cell' });
      if (m >= 0) {
        cell.style.setProperty('--v', String(Math.round((m / top) * 100)));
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
  key.append(el('span', {}, '0'), el('i'), el('span', {}, `${top.toFixed(1)} people on average`));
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
  $('#sources .panel__sub').textContent =
    `Average people in view per ${span(size)}, lined up by time into each video, not by clock time. Each video of a folder run counts as a camera here. Pick a camera to filter the page.`;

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
    const spark = el('td', { class: 'spark-cell' });
    spark.append(sparkline(c.occupancy, c.length, peak), el('span', { class: 'sr-only' }, peak.n ? `Rises to ${peak.n} at ${at(peak.t)}` : 'No one in view'));
    tr.append(name, spark, el('td', { class: 'num' }, dur(c.length)), el('td', { class: 'num' }, String(c.presence.length)),
      el('td', { class: 'num' }, `${peak.n}${peak.n ? ` at ${at(peak.t)}` : ''}`),
      el('td', { class: 'num' }, c.presence.length ? span(median(c.presence.map((p) => p.end - p.start))) : '–'),
      el('td', { class: 'num' }, pct(totals.sitting ?? 0, inView)), el('td', { class: 'num' }, pct(totals.working ?? 0, inView)),
      el('td', { class: 'num' }, `${moments.enter} · ${moments.exit}`));
    body.append(tr);
  }
}

/* ------------------------------------------------------------------ render: per-person timelines */

const ROW = 30;
const LANE_POSTURE = 14;
const LANE_ACTIVITY = 6;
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
  if (focusToggle !== undefined) {
    [...host.querySelectorAll<HTMLButtonElement>('.camera-head button')].find((b) => b.dataset.source === focusToggle)?.focus({ preventScroll: true });
  }
  const more = $<HTMLButtonElement>('#cameras-more');
  more.hidden = slice.scope.length <= CAMERA_CARDS || state.showAllCameras;
  more.textContent = `Show all ${slice.scope.length} cameras`;
}

function cameraCard(cam: Camera, index: number) {
  const { source, events, presence, length } = cam;
  const titleId = `cam-title-${index}`;
  const card = el('figure', { class: 'panel camera', 'aria-labelledby': titleId });
  const head = el('figcaption', { class: 'camera-head' });
  const title = el('h3', { id: titleId }, source);
  const meta = el('p', { class: 'muted' },
    `${plural(presence.length, 'visit')} · ${dur(length)} ${state.origin === 'live' ? 'so far' : 'recorded'}`);
  const toggle = el('button', { class: 'btn-ghost btn-sm', type: 'button', 'aria-pressed': 'false', 'aria-describedby': titleId }, 'Table view');
  toggle.dataset.source = source;
  head.append(title, meta, toggle);
  card.append(head);

  const chart = el('div', { class: 'camera-chart' });
  const tableWrap = el('div', { class: 'table-wrap', hidden: '', tabindex: '0', role: 'region', 'aria-label': `${source}: every event as a table` });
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
  observe(chart, () => drawCamera(chart, events, presence, length));
  return card;
}

function drawCamera(host: HTMLElement, events: MonitorEvent[], presence: Presence[], length: number) {
  const width = host.clientWidth;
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
    const spoken = [`${personName(p)}, in view ${at(p.start)} to ${at(p.end)}`,
      ...[...POSTURES, ...ACTIVITIES].filter((k) => t0[k]).map((k) => `${label(k)} ${span(t0[k])}`)].join(', ');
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
        class: `seg c-${cls(e.label)}`,
      });
      hoverable(seg, () => [[span(e.duration), label(e.label)], [`${at(e.start)} – ${at(e.end)}`, base ? 'clock time' : 'from the start of the video or live run']], () => `${personName(p)} · ${p.source}`);
      row.append(seg);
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
    for (const e of events.filter((ev) => ev.person === p.person && (ev.kind === 'posture' || ev.kind === 'activity' || ev.kind === 'change'))) {
      const tr = el('tr');
      tr.append(
        el('td', {}, personName(p)), el('td', {}, `${at(p.start)} – ${at(p.end)}`), el('td', {}, label(e.label)),
        el('td', { class: 'num' }, at(e.start)), el('td', { class: 'num' }, e.kind === 'change' ? '' : at(e.end)),
        el('td', { class: 'num' }, e.kind === 'change' ? '' : span(e.duration)));
      body.append(tr);
    }
  }
  table.append(body);
  return table;
}

/* ------------------------------------------------------------------ render: tables */

type PersonRow = Presence & { t: Record<string, number>; moments: number };

function renderPeople(slice: Slice) {
  const totals = totalsOf(slice.events);
  const moments = new Map<string, number>();
  for (const e of slice.events) if (e.kind === 'change') moments.set(personKey(e), (moments.get(personKey(e)) ?? 0) + 1);
  const rows: PersonRow[] = slice.presence.map((p) => ({ ...p, t: totals.get(personKey(p)) ?? {}, moments: moments.get(personKey(p)) ?? 0 }));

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
      ...POSTURES.map((k) => cell(r.t[k] ?? 0)), ...ACTIVITIES.map((k) => cell(r.t[k] ?? 0)),
      el('td', { class: 'num' }, String(r.moments)));
    body.append(tr);
  }
  const more = $<HTMLButtonElement>('#people-more');
  more.hidden = rows.length <= state.peopleLimit;
  more.textContent = `Show ${Math.min(PAGE, rows.length - state.peopleLimit)} more of ${rows.length}`;
  $('#people-count').textContent = plural(rows.length, 'track');
}

const KIND_GROUPS: Record<string, (e: MonitorEvent) => boolean> = {
  all: () => true,
  moments: (e) => e.kind === 'change',
  posture: (e) => e.kind === 'posture',
  activity: (e) => e.kind === 'activity',
  presence: (e) => e.kind === 'appeared' || e.kind === 'left',
};

const WHERE_LOG: Record<string, string> = { edge: 'at the edge or a door', inside: 'away from doors and edges' };
function describe(e: MonitorEvent): string {
  if (e.kind === 'appeared') return e.label in WHERE_LOG ? `Appeared ${WHERE_LOG[e.label]}` : 'Appeared';
  if (e.kind === 'left') return e.label in WHERE_LOG ? `Left view ${WHERE_LOG[e.label]}` : 'Left view';
  return label(e.label);
}
const KIND_WORD: Record<string, string> = { change: 'moment', appeared: 'arrived', left: 'left', posture: 'posture', activity: 'activity' };

function renderLog(slice: Slice) {
  const query = state.logQuery.trim().toLowerCase();
  const rows = slice.events
    .filter(KIND_GROUPS[state.logKind])
    .filter((e) => !query || `p${e.person} ${e.source} ${e.label} ${describe(e)}`.toLowerCase().includes(query))
    .sort((a, b) => a.source.localeCompare(b.source, 'en', { numeric: true }) || a.start - b.start || a.id - b.id);

  const body = $('#log tbody');
  body.replaceChildren();
  for (const e of rows.slice(0, state.logLimit)) {
    const tr = el('tr');
    const kind = el('td');
    kind.append(el('span', { class: `kind kind-${e.kind}` }, KIND_WORD[e.kind] ?? e.kind));
    const what = el('td');
    if (e.kind === 'posture' || e.kind === 'activity') what.append(el('span', { class: `swatch c-${cls(e.label)}`, 'aria-hidden': 'true' }));
    if (e.kind === 'change') {
      const icon = svg('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', class: 'glyph' });
      icon.append(moment(e.label, 7, 7));
      what.append(icon);
    }
    what.append(document.createTextNode(describe(e)));
    tr.append(el('td', { class: 'num' }, at(e.start)), el('td', {}, e.source), el('th', { scope: 'row' }, `P${e.person}`),
      kind, what, el('td', { class: 'num' }, e.end > e.start ? span(e.duration) : ''));
    body.append(tr);
  }
  $('#log-count').textContent = plural(rows.length, 'event');
  const more = $<HTMLButtonElement>('#log-more');
  more.hidden = rows.length <= state.logLimit;
  more.textContent = `Show ${Math.min(LOG_PAGE, rows.length - state.logLimit)} more · ${Math.min(state.logLimit, rows.length)} of ${rows.length} shown`;
  $('#log-empty').hidden = rows.length > 0;
}

/* ------------------------------------------------------------------ export */

/** The rows the page shows (run + camera filter), in the monitor's own columns. */
function exportCsv() {
  const slice = currentSlice();
  const cell = (v: string | number) => {
    const s = String(v);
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

/** A printable report: the same page, laid out for paper (dashboard.css @media print). */
function printReport() {
  const slice = currentSlice();
  const run = slice.session === SAMPLE_SESSION ? 'Sample session (simulated data)' : `${sessionName(slice.session)} · run ${slice.session}`;
  const cams = state.source === ALL ? plural(slice.sources.length, 'camera') : state.source;
  $('#print-meta').textContent = `${run} · ${cams} · printed ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  // draw every chart at paper width before the print snapshot
  document.documentElement.classList.add('printing');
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
function render() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    renderOrigin();
    const has = state.events.length > 0;
    $('#empty').hidden = has;
    $('#empty-live').hidden = state.origin !== 'live';
    $('#board').hidden = !has;
    $('#filters').hidden = !has;
    $('#insight').hidden = !has;
    if (!has) $('#ribbon').hidden = true;
    $('#export-group').hidden = !has;
    $('#live-note').hidden = !has || state.origin !== 'live';
    while (observers.length) observers.pop()!.disconnect();
    if (!has) return;
    const slice = currentSlice();
    // clock time only where it is real: live webcam runs, whose session id is their start time
    const start = sessionDate(slice.session);
    const clockable = !!start && slice.scope.length > 0 && slice.scope.every(isLiveSource);
    base = clockable && state.timeMode === 'clock' ? start : null;
    $('#time-mode-field').hidden = !clockable;
    for (const b of document.querySelectorAll<HTMLButtonElement>('#time-mode button')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.timeMode));
    renderFilters(slice);
    renderInsight(slice);
    renderRibbon(slice);
    renderTiles(slice);
    renderTrend(slice);
    renderFeed(slice);
    renderHighlights(slice);
    renderCounted(slice);
    renderSplit(slice);
    renderStays(slice);
    renderSources(slice);
    $('#nav-cameras').hidden = $('#sources').hidden;
    renderCameras(slice);
    renderPeople(slice);
    renderLog(slice);
    syncUrl();
    $('#board').classList.remove('is-stale');
  });
}

/* ------------------------------------------------------------------ data in */

function load(events: MonitorEvent[], origin: Origin, fileName = '') {
  stopLive();
  state.events = events;
  state.origin = origin;
  state.fileName = fileName;
  state.session = LATEST;
  state.source = ALL;
  state.chartSource = '';
  state.logLimit = LOG_PAGE;
  state.peopleLimit = PAGE;
  state.showAllCameras = false;
  state.fresh = new Set();
  render();
  announce(origin === 'sample'
    ? `Loaded the simulated sample: ${events.length} events.`
    : `Loaded ${events.length.toLocaleString('en')} events from ${fileName}.`);
}

async function loadFile(file: File) {
  const error = $('#load-error');
  error.hidden = true;
  try {
    load(parseEventsCsv(await file.text()), 'file', file.name);
  } catch (err) {
    error.textContent = err instanceof LogFormatError ? err.message : `Could not read ${file.name}.`;
    error.hidden = false;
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
  state.events = [];
  state.live.last = 0;
  state.live.lastNew = Date.now();
  state.fresh = new Set();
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
      state.live.ok = true;
      state.live.updated = Date.now();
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
  await tick();
  render();
}

function stopLive() {
  clearTimeout(state.live.timer);
  state.live.timer = undefined;
}

async function detectLive(): Promise<boolean> {
  try {
    const status = await fetchJson('/api/status');
    $('#live-path').textContent = status.runs;
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ wiring */

function wire() {
  // keyboard focus in the scrolling section bar on phones stays in view
  document.querySelector('.dash-nav ul')?.addEventListener('focusin', (e) => (e.target as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  const input = $<HTMLInputElement>('#file');
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="open"]')) btn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { if (input.files?.[0]) loadFile(input.files[0]); input.value = ''; });
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="sample"]')) btn.addEventListener('click', () => load(sampleEvents(), 'sample'));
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
  for (const b of document.querySelectorAll<HTMLButtonElement>('#side-tabs button')) {
    b.addEventListener('click', () => { state.side = b.dataset.side as 'highlights' | 'moments'; render(); });
  }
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
    const file = e.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  });
  addEventListener('scroll', followTip, { passive: true });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

  // keep the "checked N s ago" honest without re-rendering the charts
  setInterval(() => { if (state.origin === 'live') renderOrigin(); }, 5000);
  if (reduceMotion()) document.documentElement.classList.add('reduce-motion');
}

/** Restore run, camera and chart from a shared link, after the data is in. */
function applyUrl(params: URLSearchParams) {
  const run = params.get('run');
  const camera = params.get('camera');
  const metric = params.get('metric') as Metric | null;
  if (run) state.session = run;
  if (camera) state.source = camera;
  if (metric && metric in METRICS) state.metric = metric;
  if (params.get('time') === 'run') state.timeMode = 'run';
  render();
}

async function boot() {
  wire();
  const params = new URLSearchParams(location.search);
  if (params.has('sample')) { load(sampleEvents(), 'sample'); applyUrl(params); return; }
  if (await detectLive()) {
    state.live.available = true;
    await startLive();
    applyUrl(params);
    return;
  }
  render();
}

boot();
