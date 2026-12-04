/**
 * The office monitor's event log, as the dashboard reads it.
 *
 * Mirrors office/events.py: one row per event, written by EventStore to events.db and
 * events.csv with the columns below. Times are seconds from the start of each source
 * (video time for files, wall time for a live camera), so two sources never share a
 * clock and every time axis here is per source.
 *
 *   appeared  a new person id (label: "edge" | "inside" | "")
 *   posture   sitting / standing / walking, start..end
 *   activity  on_call / using_phone / working, start..end, in parallel with posture
 *   change    a moment: "sit down" | "stand up" | "enter" | "exit"
 *   left      the id was lost (label: "edge" | "inside" | ""), timed at the last sighting
 *   conversation  a stretch in conversation, label "with P5"; one row for each of the two
 *             people (office/talking.py: close together, facing, not walking, for seconds)
 */

export const COLUMNS = ['session', 'source', 'person', 'kind', 'label', 'start', 'end', 'duration'] as const;

export const POSTURES = ['sitting', 'standing', 'walking'] as const;
export const ACTIVITIES = ['working', 'using_phone', 'on_call'] as const;
export const MOMENTS = ['enter', 'exit', 'sit down', 'stand up'] as const;

export type Posture = (typeof POSTURES)[number];
export type Activity = (typeof ACTIVITIES)[number];

export interface MonitorEvent {
  id: number;
  session: string;
  source: string;
  person: number;
  kind: string;
  label: string;
  start: number;
  end: number;
  duration: number;
}

export const LABELS: Record<string, string> = {
  sitting: 'Sitting',
  standing: 'Standing',
  walking: 'Walking',
  working: 'Working at a computer',
  using_phone: 'Using a phone',
  on_call: 'On a call',
  enter: 'Entered',
  exit: 'Exited',
  'sit down': 'Sat down',
  'stand up': 'Stood up',
  appeared: 'Appeared',
  left: 'Left view',
  conversation: 'In conversation',
  edge: 'at the edge or a door',
  inside: 'not at the edge or a door',
};

/** The plain word for a label; a label from a file that is not one of ours ("constructor",
 *  "__proto__", anything) is shown as it is, never looked up on Object.prototype. */
export const label = (key: string) => (Object.hasOwn(LABELS, key) ? LABELS[key] : key);

/** Add to a tally keyed by labels from a file, counting only its own keys: "constructor" or
 *  "toString" in a log starts at 0 like any other label instead of reading Object.prototype. */
const bump = (out: Record<string, number>, key: string, by: number) => {
  out[key] = (Object.hasOwn(out, key) ? out[key] : 0) + by;
};

/* ------------------------------------------------------------------ parsing */

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export class LogFormatError extends Error {}

/** events.csv -> events. Throws LogFormatError on anything but the monitor's columns. */
export function parseEventsCsv(text: string): MonitorEvent[] {
  const rows = parseCsvRows(text.replace(/^﻿/, ''));
  if (!rows.length) throw new LogFormatError('The file is empty.');
  const header = rows[0].map((h) => h.trim());
  if (header.join(',') !== COLUMNS.join(',')) {
    if (header[0] === 'session' && header.includes('sitting_s')) {
      throw new LogFormatError('That is summary.csv. Open events.csv from the same folder instead.');
    }
    throw new LogFormatError(`This is not the monitor's event log. Open events.csv from the folder office_monitor.py wrote (../results/runs/ unless --out said otherwise). Expected the columns ${COLUMNS.join(', ')}; found ${header.join(', ')}.`);
  }
  return rows.slice(1).filter((r) => r.length >= COLUMNS.length).map((r, i) => toEvent(i + 1, r));
}

/** /api/events rows: [rowid, session, source, person, kind, label, start, end, duration] */
export function fromApiRows(rows: unknown[][]): MonitorEvent[] {
  return rows.map((r) => toEvent(Number(r[0]), r.slice(1).map((v) => (v == null ? '' : String(v)))));
}

function toEvent(id: number, r: string[]): MonitorEvent {
  const start = Number(r[5]);
  const end = Number(r[6]);
  return {
    id,
    session: r[0],
    source: r[1],
    person: Number(r[2]),
    kind: r[3],
    label: r[4],
    start,
    end,
    duration: r[7] === '' ? end - start : Number(r[7]),
  };
}

/* ------------------------------------------------------------------ slicing */

/** Sessions are "YYYYmmdd-HHMMSS" run ids; newest first. */
export function sessionsOf(events: MonitorEvent[]): string[] {
  return [...new Set(events.map((e) => e.session))].sort().reverse();
}

export function sourcesOf(events: MonitorEvent[]): string[] {
  return [...new Set(events.map((e) => e.source))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

export function sessionDate(session: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(session);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

export function sessionName(session: string): string {
  const d = sessionDate(session);
  if (!d) return session;
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const personKey = (e: { source: string; person: number }) => `${e.source}\u0000${e.person}`;

/* ------------------------------------------------------------------ derived views */

export interface Presence {
  source: string;
  person: number;
  start: number;
  end: number;
  /** "edge" | "inside" | "" from the appeared row */
  arrived: string;
  entered: boolean;
  exited: boolean;
  /** false when the recording stopped with the person still in view */
  left: boolean;
}

/**
 * When each person was in view. From `appeared` to `left`; when there is no `left`
 * the recording ended with them still there (EventLog.close writes none), so the
 * stay runs to their last segment's end.
 */
export function presenceOf(events: MonitorEvent[]): Presence[] {
  const people = new Map<string, Presence>();
  for (const e of events) {
    const key = personKey(e);
    let p = people.get(key);
    if (!p) {
      p = { source: e.source, person: e.person, start: e.start, end: e.end, arrived: '', entered: false, exited: false, left: false };
      people.set(key, p);
    }
    p.start = Math.min(p.start, e.start);
    if (e.kind === 'appeared') { p.arrived = e.label; p.start = Math.min(p.start, e.start); }
    if (e.kind === 'left') { p.left = true; p.end = e.start; }
    else if (!p.left) p.end = Math.max(p.end, e.end);
    if (e.kind === 'change' && e.label === 'enter') p.entered = true;
    if (e.kind === 'change' && e.label === 'exit') p.exited = true;
  }
  return [...people.values()].sort((a, b) =>
    a.source.localeCompare(b.source, 'en', { numeric: true }) || a.start - b.start || a.person - b.person);
}

/**
 * A live run writes a posture or activity row only when that stretch ends, so someone who has
 * not changed since appearing has no row yet. Extend everyone without a `left` row to the latest
 * time their camera has logged, so they count as in view while the run is still going.
 */
export function extendOpen(presence: Presence[], events: MonitorEvent[]): Presence[] {
  const latest = new Map<string, number>();
  for (const e of events) latest.set(e.source, Math.max(latest.get(e.source) ?? 0, e.start, e.end));
  return presence.map((p) => (p.left ? p : { ...p, end: Math.max(p.end, latest.get(p.source) ?? p.end) }));
}

/** office.events.summarise: seconds per label per person, postures and activities. */
export function totalsOf(events: MonitorEvent[]): Map<string, Record<string, number>> {
  const totals = new Map<string, Record<string, number>>();
  for (const e of events) {
    if (e.kind !== 'posture' && e.kind !== 'activity') continue;
    const key = personKey(e);
    const t = totals.get(key) ?? {};
    bump(t, e.label, e.duration);
    totals.set(key, t);
  }
  return totals;
}

export function sumLabels(events: MonitorEvent[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of events) {
    if (e.kind === 'posture' || e.kind === 'activity') bump(out, e.label, e.duration);
  }
  return out;
}

export function countMoments(events: MonitorEvent[]): Record<string, number> {
  const out: Record<string, number> = { enter: 0, exit: 0, 'sit down': 0, 'stand up': 0 };
  for (const e of events) if (e.kind === 'change') bump(out, e.label, 1);
  return out;
}

/** How many intervals overlap over time: [time, count] steps, sorted. */
export function stepsOf(intervals: [number, number][]): [number, number][] {
  const edges: [number, number][] = [];
  for (const [a, b] of intervals) { if (b > a) { edges.push([a, 1]); edges.push([b, -1]); } }
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const steps: [number, number][] = [];
  let n = 0;
  for (const [t, d] of edges) {
    n += d;
    if (steps.length && steps[steps.length - 1][0] === t) steps[steps.length - 1][1] = n;
    else steps.push([t, n]);
  }
  return steps;
}

/** People in view over time, for one source: [time, count] steps, sorted. */
export function occupancyOf(presence: Presence[]): [number, number][] {
  return stepsOf(presence.map((p) => [p.start, p.end]));
}

/** What the over-time chart can count, for one source. */
export const METRICS = {
  inview: { name: 'People in view', short: 'In view' },
  sitting: { name: 'People seated', short: 'Seated' },
  working: { name: 'People working at a computer', short: 'At a computer' },
  phone: { name: 'People on the phone', short: 'On the phone' },
  talking: { name: 'People in conversation', short: 'In conversation' },
} as const;
export type Metric = keyof typeof METRICS;

const METRIC_ROWS: Record<Exclude<Metric, 'inview' | 'talking'>, (e: MonitorEvent) => boolean> = {
  sitting: (e) => e.kind === 'posture' && e.label === 'sitting',
  working: (e) => e.kind === 'activity' && e.label === 'working',
  phone: (e) => e.kind === 'activity' && (e.label === 'using_phone' || e.label === 'on_call'),
};

export function metricSteps(metric: Metric, events: MonitorEvent[], presence: Presence[]): [number, number][] {
  if (metric === 'inview') return occupancyOf(presence);
  // someone talking with two people at once has two rows; count them once
  if (metric === 'talking') return stepsOf([...talkSpansOf(events).values()].flat());
  return stepsOf(events.filter(METRIC_ROWS[metric]).map((e) => [e.start, e.end]));
}

/** Overlapping intervals merged into one, sorted. */
export function mergeSpans(spans: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Per person: the stretches they were in conversation with anyone, merged. */
export function talkSpansOf(events: MonitorEvent[]): Map<string, [number, number][]> {
  const raw = new Map<string, [number, number][]>();
  for (const e of events) {
    if (e.kind !== 'conversation' || !(e.end > e.start)) continue;
    raw.set(personKey(e), [...(raw.get(personKey(e)) ?? []), [e.start, e.end]]);
  }
  return new Map([...raw].map(([k, v]) => [k, mergeSpans(v)]));
}

/** Seconds each person spent in conversation (with anyone), counted once. */
export function talkTotalsOf(events: MonitorEvent[]): Map<string, number> {
  return new Map([...talkSpansOf(events)].map(([k, v]) => [k, v.reduce((n, [a, b]) => n + (b - a), 0)]));
}

export interface Conversation { source: string; a: number; b: number; start: number; end: number }

/** "with P5" -> 5, or null when the label is not a partner. */
export const partnerOf = (labelText: string) => {
  const m = /^with P(\d+)$/.exec(labelText.trim());
  return m ? Number(m[1]) : null;
};

/** Each conversation once: the monitor writes one row per person, the same times on both. */
export function conversationsOf(events: MonitorEvent[]): Conversation[] {
  const seen = new Map<string, Conversation>();
  for (const e of events) {
    if (e.kind !== 'conversation') continue;
    const other = partnerOf(e.label);
    if (other === null) continue;
    const [a, b] = e.person < other ? [e.person, other] : [other, e.person];
    const key = `${e.source}\u0000${a}\u0000${b}\u0000${e.start}\u0000${e.end}`;
    if (!seen.has(key)) seen.set(key, { source: e.source, a, b, start: e.start, end: e.end });
  }
  return [...seen.values()].sort((x, y) => x.source.localeCompare(y.source, 'en', { numeric: true }) || x.start - y.start);
}

/** The count a step series holds at time t. */
export function valueAt(steps: [number, number][], t: number): number {
  let n = 0;
  for (const [st, c] of steps) { if (st <= t) n = c; else break; }
  return n;
}

/** The first moment the series reaches its highest count. */
export function peakOf(steps: [number, number][]): { t: number; n: number } {
  let best = { t: 0, n: 0 };
  for (const [t, n] of steps) if (n > best.n) best = { t, n };
  return best;
}

/** Highest and time-weighted mean count between t0 and t1. */
export function windowOf(steps: [number, number][], t0: number, t1: number): { max: number; mean: number } {
  if (!(t1 > t0)) return { max: 0, mean: 0 };
  let n = valueAt(steps, t0);
  let max = n;
  let area = 0;
  let at = t0;
  for (const [t, c] of steps) {
    if (t <= t0) continue;
    if (t >= t1) break;
    area += n * (t - at);
    at = t;
    n = c;
    max = Math.max(max, n);
  }
  area += n * (t1 - at);
  return { max, mean: area / (t1 - t0) };
}

/** Bucket width for counting over a run: 30 s up to 20 min, 5 min up to 2 h, then 15 min. */
export function bucketSize(length: number): number {
  return length <= 1200 ? 30 : length <= 7200 ? 300 : 900;
}

export interface Flow { t: number; enter: number; exit: number }

/** Entries and exits (the monitor's enter / exit moments) per bucket. */
export function flowOf(events: MonitorEvent[], size: number, length: number): Flow[] {
  const out: Flow[] = [];
  for (let t = 0; t < Math.max(length, size); t += size) out.push({ t, enter: 0, exit: 0 });
  for (const e of events) {
    if (e.kind !== 'change' || (e.label !== 'enter' && e.label !== 'exit')) continue;
    const b = out[Math.min(out.length - 1, Math.floor(e.start / size))];
    b[e.label] += 1;
  }
  return out;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export const STAY_BUCKETS: [number, number, string][] = [
  [0, 60, 'under 1 min'], [60, 300, '1–5 min'], [300, 900, '5–15 min'],
  [900, 1800, '15–30 min'], [1800, 3600, '30–60 min'], [3600, Infinity, 'over 1 h'],
];

/** People per time-in-view bucket, split by whether they left or were still in view at the end. */
export function staysOf(presence: Presence[]): { name: string; left: number; stayed: number }[] {
  const out = STAY_BUCKETS.map(([, , name]) => ({ name, left: 0, stayed: 0 }));
  for (const p of presence) {
    const d = p.end - p.start;
    const i = STAY_BUCKETS.findIndex(([a, b]) => d >= a && d < b);
    out[i][p.left ? 'left' : 'stayed'] += 1;
  }
  let last = out.length - 1;
  while (last > 3 && !out[last].left && !out[last].stayed) last--;
  return out.slice(0, last + 1);
}

export interface SourceStats {
  source: string;
  people: number;
  events: number;
  span: number;
  enters: number;
  exits: number;
  peak: number;
}

export function sourceStats(events: MonitorEvent[]): SourceStats[] {
  return sourcesOf(events).map((source) => {
    const mine = events.filter((e) => e.source === source);
    const presence = presenceOf(mine);
    const moments = countMoments(mine);
    return {
      source,
      people: presence.length,
      events: mine.length,
      span: Math.max(0, ...mine.map((e) => e.end)),
      enters: moments.enter,
      exits: moments.exit,
      peak: Math.max(0, ...occupancyOf(presence).map(([, n]) => n)),
    };
  });
}

/* ------------------------------------------------------------------ formatting */

/** 75 -> "1:15", 3725 -> "1:02:05" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** 42 -> "42 s", 610 -> "10 min", 5400 -> "1.5 h" */
export function span(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

export function pct(part: number, whole: number): string {
  if (!(whole > 0)) return '–';
  const share = (part / whole) * 100;
  return share > 0 && share < 0.5 ? '<1%' : `${Math.round(share)}%`;
}
