/**
 * The landing's live stage plays the dashboard's own simulation (simulatedLive in src/lib/live.ts)
 * as a loop of about 40 seconds for its 96-second story. Every change the simulation makes is
 * kept, and so is every row the monitor writes (src/lib/sim/story.ts ROWS): each one stays on
 * screen for at least HOLD, or as long as it lasts in the story. Only the quiet stretches between
 * them are played faster. A stretch with someone walking, or a moment (sit down, stand up) on
 * screen, runs at most WALK times life, so nobody scurries and a moment's chip stays readable.
 * Nothing ever plays slower than life.
 *
 * The loop is worked out once, at build time, from the simulation's labels (cheap: no body
 * points), and travels to the page as data (`Loop.data`): the browser rebuilds it with
 * loopFrom() without the simulation, so the chapter ticks and the first moment are known before
 * the motion data has loaded. One pass of the loop is one cycle of the story, so it wraps
 * without a jump. The pass begins at `origin` (the teaser's first frame), so the progress line
 * starts where the reader starts.
 */
import type { LiveSource } from '../../lib/live';

type Sim = (seconds: number) => LiveSource;

/** sampling step: 1/8 s is exact in binary, so a change at a whole second lands on a sample */
const STEP = 1 / 8;
/** real seconds per pass that the speeds are solved for */
const TARGET = 40;
/** every state and every row stays on screen at least this long (real seconds), or as long as it lasts */
const HOLD = 1.5;
/** fastest playback of a quiet stretch; of a stretch with someone walking or a moment on screen */
const FAST = 6;
const WALK = 1.6;
/** a change of pace is eased over this long (real seconds), inside the faster stretch */
const EASE = 0.5;
/** the first row after the origin is written within this many real seconds */
const FIRST = 2.6;
/** change points closer than this (story seconds) are one */
const MERGE = 0.1;

/** What a reader can see change: who is there and confirmed, posture, activity, a moment, a conversation. */
export function stateOf(src: LiveSource): string {
  const people = src.people
    .map((p) => `${p.id}:${p.confirmed ? 1 : 0}:${p.posture}:${p.activity}:${p.moment}:${[...p.with].sort().join('.')}`)
    .sort();
  return `${people.join('|')}#${src.groups.map((g) => [...g].sort().join('.')).sort().join('|')}`;
}

/** The simulation's cycle: the shortest candidate after which every state repeats, or null. */
export function cycleOf(sim: Sim, candidates = [24, 30, 32, 36, 40, 45, 48, 60, 64, 72, 90, 96, 120]): number | null {
  for (const P of candidates) {
    let same = true;
    for (let i = 0; i * 0.5 < P && same; i++) same = stateOf(sim(i * 0.5)) === stateOf(sim(i * 0.5 + P));
    if (same) return P;
  }
  return null;
}

/** The pacing as plain numbers: one [sim, real, b0, b1, peak, ease] per stretch, from `origin`. */
export interface LoopData { cycle: number; origin: number; spans: number[][] }

export interface Loop {
  /** seconds of story per pass */
  cycle: number;
  /** real seconds per pass */
  length: number;
  /** story seconds at which a pass begins */
  origin: number;
  /** real seconds into the loop -> story seconds, continuous across passes */
  at(tau: number): number;
  /** story seconds -> real seconds into the first pass */
  find(seconds: number): number;
  data: LoopData;
}

export interface LoopOptions {
  /** the rows the monitor writes, by the story second each is written: each one is held like a change */
  rows?: { at: number }[];
  /** where a pass begins (story seconds); the first change if not given */
  origin?: number;
  /** real seconds per pass to aim for */
  target?: number;
}

const mod = (x: number, m: number) => ((x % m) + m) % m;

/** Build the loop. Without a cycle or without changes it plays the simulation as it is. */
export function loopOf(sim: Sim, opts: LoopOptions = {}): Loop {
  const cycle = cycleOf(sim);
  if (!cycle) return plain(48);
  const n = Math.round(cycle / STEP);
  const points: number[] = [];
  let prev = stateOf(sim(cycle - STEP));
  for (let i = 0; i < n; i++) {
    const now = stateOf(sim(i * STEP));
    if (now !== prev) points.push(i * STEP);
    prev = now;
  }
  for (const r of opts.rows ?? []) points.push(mod(r.at, cycle));
  if (opts.origin !== undefined) points.push(mod(opts.origin, cycle));
  if (!points.length) return plain(cycle);
  // one sorted list of change points, near neighbours merged (the origin always kept as it is)
  const origin = opts.origin !== undefined ? mod(opts.origin, cycle) : Math.min(...points);
  const rel = [...new Set(points.map((p) => mod(p - origin, cycle)))].sort((a, b) => a - b);
  const marks: number[] = [];
  for (const p of rel) if (!marks.length || p - marks[marks.length - 1] >= MERGE) marks.push(p);
  if (cycle - marks[marks.length - 1] < MERGE) marks.pop();

  // the stretches between the marks, from the origin round to it again; how fast each may run
  const raw = marks.map((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1] : cycle;
    let cap = FAST;
    for (let s = m; s < end; s += STEP * 2) {
      const src = sim(origin + s);
      if (src.people.some((p) => p.posture === 'walking' || p.moment)) { cap = WALK; break; }
    }
    return { sim: end - m, cap };
  });
  const real = (top: number) => raw.map((s) => Math.max(Math.min(s.sim, HOLD), s.sim / Math.min(top, s.cap)));
  const total = (top: number) => real(top).reduce((a, b) => a + b, 0);
  let lo = 1, hi = FAST;
  const target = opts.target ?? TARGET;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (total(mid) > target) lo = mid; else hi = mid; }
  const durs = real(hi);
  // the first row is written within FIRST real seconds: the lead-in runs as fast as it may for that
  const firstRow = Math.min(...(opts.rows ?? []).map((r) => mod(r.at - origin, cycle)).filter((x) => x > 0), Infinity);
  if (Number.isFinite(firstRow)) {
    const lead = raw.map((s, i) => ({ s, i, start: marks[i] })).filter((x) => x.start < firstRow);
    const spent = () => lead.reduce((a, x) => a + durs[x.i], 0);
    for (const x of lead) {
      if (spent() <= FIRST) break;
      durs[x.i] = Math.max(Math.min(x.s.sim, HOLD * 0.6), x.s.sim / x.s.cap);
    }
  }
  const rates = raw.map((s, i) => s.sim / durs[i]);
  // at each change the pace is the slower of the two stretches; the faster one eases up from it and
  // back down, with a plateau a touch above its mean so that it still covers exactly its stretch
  const k = rates.length;
  const edge = rates.map((r, i) => Math.min(r, rates[(i - 1 + k) % k]));
  const spans = raw.map((s, i) => {
    const D = durs[i], b0 = edge[i], b1 = edge[(i + 1) % k];
    const ease = Math.min(EASE, D / 2);
    const peak = ease < D ? (s.sim - ease * (b0 + b1) / 2) / (D - ease) : s.sim / D;
    return [s.sim, D, b0, b1, peak, ease].map((v) => Math.round(v * 1e4) / 1e4);
  });
  return loopFrom({ cycle, origin, spans });
}

/** The loop from its data: what the browser runs, without the simulation. */
export function loopFrom(data: LoopData): Loop {
  const { cycle, origin } = data;
  const spans = data.spans.map(([sim, real, b0, b1, peak, ease]) => ({ sim, real, b0, b1, peak, ease }));
  const length = spans.reduce((a, s) => a + s.real, 0);
  if (!spans.length || !(length > 0)) return plain(cycle);
  // the spans' story lengths, rounded, may not add up to the cycle exactly: the last one takes the rest
  const simSum = spans.reduce((a, s) => a + s.sim, 0);
  spans[spans.length - 1].sim += cycle - simSum;
  type S = (typeof spans)[number];
  // story seconds covered u real seconds into a stretch
  const covered = (s: S, u: number) => {
    const { b0, b1, peak: p, ease: e, real: D } = s;
    if (!e) return p * u;
    if (u <= e) return b0 * u + ((p - b0) * u * u) / (2 * e);
    const head = (e * (b0 + p)) / 2;
    if (u <= D - e) return head + p * (u - e);
    const v = u - (D - e);
    return head + p * (D - 2 * e) + p * v - ((p - b1) * v * v) / (2 * e);
  };
  const at = (tau: number) => {
    const pass = Math.floor(tau / length);
    let u = tau - pass * length;
    let c = origin + pass * cycle;
    for (const s of spans) {
      if (u < s.real) return c + Math.min(s.sim, Math.max(0, covered(s, u)));
      u -= s.real;
      c += s.sim;
    }
    return c;
  };
  const find = (seconds: number) => {
    const target = origin + mod(seconds - origin, cycle);
    let a = 0, b = length;
    for (let i = 0; i < 48; i++) { const mid = (a + b) / 2; if (at(mid) < target) a = mid; else b = mid; }
    return b;
  };
  return { cycle, length, origin, at, find, data };
}

function plain(cycle: number): Loop {
  return {
    cycle, length: cycle, origin: 0, at: (tau) => tau, find: (s) => mod(s, cycle),
    data: { cycle, origin: 0, spans: [[cycle, cycle, 1, 1, 1, 0]] },
  };
}
