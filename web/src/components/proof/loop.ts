/**
 * The landing's live stage plays the dashboard's own simulation (simulatedLive in src/lib/live.ts)
 * as a loop of about 20 seconds. Every change the simulation makes is kept: someone arrives and
 * is confirmed, puts the phone away, leaves, stands up for a call, sits back down. Only the quiet
 * stretches between them are played faster, and a stretch with someone walking hardly at all, so
 * nobody scurries. The loop is read from the simulation itself, so it follows whatever live.ts
 * does next; one pass of the loop is one cycle of the simulation, so it wraps without a jump.
 */
import type { LiveSource } from '../../lib/live';

type Sim = (seconds: number) => LiveSource;

/** sampling step: 1/8 s is exact in binary, so a change at a whole second lands on a sample */
const STEP = 1 / 8;
/** the loop's length in real seconds that the speeds are solved for */
const TARGET = 20;
/** every state stays on screen at least this long (real seconds), or as long as it lasts in the simulation */
const HOLD = 1.7;
/** fastest playback of a quiet stretch, and of a stretch with someone walking */
const FAST = 4;
const WALK = 1.6;
/** a change of pace is eased over this long (real seconds), inside the faster stretch */
const EASE = 0.5;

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

export interface Loop {
  /** seconds of simulation per pass */
  cycle: number;
  /** real seconds per pass */
  length: number;
  /** the simulated seconds (within a cycle) where something changes */
  changes: number[];
  /** real seconds into the loop -> simulated seconds, continuous across passes */
  at(tau: number): number;
  /** simulated seconds -> real seconds into the first pass */
  find(seconds: number): number;
}

interface Span { sim: number; real: number; b0: number; b1: number; peak: number; ease: number }

/** Build the loop. Without a cycle or without changes it plays the simulation as it is. */
export function loopOf(sim: Sim): Loop {
  const cycle = cycleOf(sim);
  if (!cycle) return plain(48);
  const n = Math.round(cycle / STEP);
  const changes: number[] = [];
  let prev = stateOf(sim(cycle - STEP));
  for (let i = 0; i < n; i++) {
    const now = stateOf(sim(i * STEP));
    if (now !== prev) changes.push(i * STEP);
    prev = now;
  }
  if (!changes.length) return plain(cycle);

  // the stretches between changes; the last one runs round to the first change
  const raw = changes.map((c, i) => {
    const end = i + 1 < changes.length ? changes[i + 1] : changes[0] + cycle;
    let walking = false;
    for (let s = c; s < end && !walking; s += STEP * 4) walking = sim(s).people.some((p) => p.posture === 'walking');
    return { sim: end - c, walking };
  });
  // how long each stretch plays at a given top speed, and the top speed closest to TARGET seconds a pass
  const real = (top: number) => raw.map((s) => Math.max(Math.min(s.sim, HOLD), s.sim / Math.min(top, s.walking ? WALK : FAST)));
  const total = (top: number) => real(top).reduce((a, b) => a + b, 0);
  let lo = 1, hi = FAST;
  for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (total(mid) > TARGET) lo = mid; else hi = mid; }
  const durs = real(hi);
  const rates = raw.map((s, i) => s.sim / durs[i]);
  // at each change the pace is the slower of the two stretches; the faster one eases up from it and
  // back down, with a plateau a touch above its mean so that it still covers exactly its stretch
  const k = rates.length;
  const edge = rates.map((r, i) => Math.min(r, rates[(i - 1 + k) % k]));
  const spans: Span[] = raw.map((s, i) => {
    const D = durs[i], b0 = edge[i], b1 = edge[(i + 1) % k];
    const ease = Math.min(EASE, D / 2);
    const peak = ease < D ? (s.sim - ease * (b0 + b1) / 2) / (D - ease) : s.sim / D;
    return { sim: s.sim, real: D, b0, b1, peak, ease };
  });
  const length = durs.reduce((a, b) => a + b, 0);
  const start = changes[0];

  // simulated seconds covered u real seconds into a stretch
  const covered = (s: Span, u: number) => {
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
    let c = start + pass * cycle;
    for (const s of spans) {
      if (u < s.real) return c + Math.min(s.sim, covered(s, u));
      u -= s.real;
      c += s.sim;
    }
    return c;
  };
  const find = (seconds: number) => {
    const target = start + ((((seconds - start) % cycle) + cycle) % cycle);
    let a = 0, b = length;
    for (let i = 0; i < 48; i++) { const mid = (a + b) / 2; if (at(mid) < target) a = mid; else b = mid; }
    return b;
  };
  return { cycle, length, changes, at, find };
}

function plain(cycle: number): Loop {
  return { cycle, length: cycle, changes: [], at: (tau) => tau, find: (s) => ((s % cycle) + cycle) % cycle };
}
