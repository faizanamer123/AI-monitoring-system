/**
 * Motion: the captured clips (src/lib/sim/clips.data.ts) decoded once, sampled at any time with
 * Catmull-Rom between their 15 frames a second, and the walk.
 *
 * The walk (research-motion.md rules 1-11) is the captured two-stride cycle of trial 16_15 driven
 * along a floor path:
 * - its phase advances with the distance walked, never with time (the "stride wheel"), at the
 *   clip's own stride for its own speed, so the feet do not slide on a straight path;
 * - slower walking takes shorter steps: stride and swing both scale with sqrt(speed / clip speed),
 *   which also slows the cadence; at a standstill the pose settles to a relaxed standing stance;
 * - starting ramps up over about a second, stopping brakes over the last metre (speed falls with
 *   the square root of the distance left, a constant deceleration), and tight turns slow it;
 * - each ankle is locked to the floor where it landed for as long as it is planted (touchdown to
 *   heel-off, measured on the clip), and the leg is solved with two-bone IK; in the swing that
 *   follows, the offset the lock built up (on a bend) is handed back over the first part of the
 *   swing, so nothing pops.
 */
import { CLIPS, MOTION_ALPHABET, MOTION_ONE, MOTION_Q, type RawClip } from './clips.data.ts';
import { ik, LANK, LHIP, LKNEE, lengths, pose, POINTS, type Place, type Pose, RANK, RHIP, RKNEE } from './rig.ts';
import { smoothstep } from './noise.ts';

export type ClipName = keyof typeof CLIPS;
const FPS = 15;

export class Clip {
  readonly n: number;
  readonly loop: boolean;
  readonly data: Float64Array;
  readonly raw: RawClip;

  constructor(raw: RawClip) {
    this.raw = raw;
    this.n = raw.n;
    this.loop = raw.loop;
    const lut = new Int16Array(128).fill(-1);
    for (let i = 0; i < MOTION_ALPHABET.length; i++) lut[MOTION_ALPHABET.charCodeAt(i)] = i;
    const n = raw.n, s = raw.data, data = new Float64Array(n * POINTS * 3);
    let at = 0;
    for (let series = 0; series < POINTS * 3; series++) {
      let v1 = 0, v2 = 0;
      for (let t = 0; t < n; t++) {
        let z = lut[s.charCodeAt(at++)];
        if (z === MOTION_ONE) { z = MOTION_ONE + lut[s.charCodeAt(at)] * 92 + lut[s.charCodeAt(at + 1)]; at += 2; }
        const e = z % 2 === 0 ? z / 2 : -(z + 1) / 2;
        const v = t === 0 ? e : t === 1 ? v1 + e : 2 * v1 - v2 + e;
        v2 = v1; v1 = v;
        data[t * POINTS * 3 + series] = v / MOTION_Q;
      }
    }
    this.data = data;
  }

  /** seconds the clip lasts (a loop: one full period) */
  get seconds() { return (this.loop ? this.n : this.n - 1) / FPS; }

  /** The pose at frame position x (fractional), Catmull-Rom; a loop wraps, a clip holds its ends. */
  frameAt(x: number, out: Pose): Pose {
    const n = this.n, d = this.data;
    const i = Math.floor(x), f = x - i;
    const idx = (k: number) => (this.loop ? ((k % n) + n) % n : Math.min(n - 1, Math.max(0, k))) * 45;
    const a = idx(i - 1), b = idx(i), c = idx(i + 1), e = idx(i + 2);
    const f2 = f * f, f3 = f2 * f;
    const w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1, w2 = -1.5 * f3 + 2 * f2 + 0.5 * f, w3 = 0.5 * f3 - 0.5 * f2;
    for (let k = 0; k < 45; k++) out[k] = w0 * d[a + k] + w1 * d[b + k] + w2 * d[c + k] + w3 * d[e + k];
    return out;
  }

  at(seconds: number, out: Pose): Pose { return this.frameAt(seconds * FPS, out); }

  /** The mean pose over all frames. */
  mean(): Pose {
    const out = pose();
    for (let t = 0; t < this.n; t++) for (let k = 0; k < 45; k++) out[k] += this.data[t * 45 + k] / this.n;
    return out;
  }
}

const decoded = new Map<string, Clip>();
export function clip(name: ClipName): Clip {
  let c = decoded.get(name);
  if (!c) { c = new Clip(CLIPS[name] as RawClip); decoded.set(name, c); }
  return c;
}

/* ------------------------------------------------------------------ floor paths */

/** A smooth path on the floor through control points (Catmull-Rom), measured by arc length. */
export class Path {
  readonly xs: Float64Array;
  readonly zs: Float64Array;
  readonly ds: Float64Array;
  readonly length: number;

  constructor(points: [number, number][]) {
    const P = points;
    const xs: number[] = [], zs: number[] = [];
    const steps = 24;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const f = s / steps, f2 = f * f, f3 = f2 * f;
        const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (cc - a) * f + (2 * a - 5 * b + 4 * cc - d) * f2 + (3 * b - a - 3 * cc + d) * f3);
        xs.push(c(p0[0], p1[0], p2[0], p3[0]));
        zs.push(c(p0[1], p1[1], p2[1], p3[1]));
      }
    }
    xs.push(P[P.length - 1][0]); zs.push(P[P.length - 1][1]);
    this.xs = Float64Array.from(xs);
    this.zs = Float64Array.from(zs);
    const ds = new Float64Array(xs.length);
    for (let i = 1; i < xs.length; i++) ds[i] = ds[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
    this.ds = ds;
    this.length = ds[ds.length - 1];
    // the walking direction and the curvature at every sample, worked out once
    const n = xs.length, hs = new Float64Array(n), ks = new Float64Array(n), p = [0, 0], q = [0, 0];
    for (let i = 0; i < n; i++) {
      this.at(ds[i] - 0.12, p); this.at(ds[i] + 0.12, q);
      hs[i] = Math.atan2(q[0] - p[0], q[1] - p[1]);
      if (i) hs[i] = hs[i - 1] + Math.atan2(Math.sin(hs[i] - hs[i - 1]), Math.cos(hs[i] - hs[i - 1]));
    }
    for (let i = 0; i < n; i++) {
      const a = this.index(ds[i] - 0.2), b = this.index(ds[i] + 0.2);
      ks[i] = Math.abs(this.lerp(hs, b) - this.lerp(hs, a)) / 0.4;
    }
    this.hs = hs;
    this.ks = ks;
  }

  private readonly hs: Float64Array;
  private readonly ks: Float64Array;

  /** fractional sample index at distance d (clamped) */
  private index(d: number): number {
    const ds = this.ds, n = ds.length;
    if (d <= 0) return 0;
    if (d >= this.length) return n - 1;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ds[m] <= d) lo = m; else hi = m; }
    return lo + (d - ds[lo]) / (ds[hi] - ds[lo] || 1);
  }

  private lerp(arr: Float64Array, x: number): number {
    const i = Math.floor(x), f = x - i;
    return i + 1 < arr.length ? arr[i] + (arr[i + 1] - arr[i]) * f : arr[arr.length - 1];
  }

  /** The point at distance d (clamped; past either end it carries on along the end's direction). */
  at(d: number, out: number[]): number[] {
    const ds = this.ds, n = ds.length;
    if (d <= 0 || d >= this.length) {
      const end = d > 0;
      const i = end ? n - 1 : 0, j = end ? n - 2 : 1;
      const dx = this.xs[i] - this.xs[j], dz = this.zs[i] - this.zs[j];
      const len = Math.hypot(dx, dz) || 1;
      const over = end ? d - this.length : -d;
      out[0] = this.xs[i] + (dx / len) * over;
      out[1] = this.zs[i] + (dz / len) * over;
      return out;
    }
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ds[m] <= d) lo = m; else hi = m; }
    const f = (d - ds[lo]) / (ds[hi] - ds[lo] || 1);
    out[0] = this.xs[lo] + (this.xs[hi] - this.xs[lo]) * f;
    out[1] = this.zs[lo] + (this.zs[hi] - this.zs[lo]) * f;
    return out;
  }

  /** The walking direction at distance d (radians, 0 = away from the camera, positive = right),
   *  from the chord over `span` metres either side. */
  heading(d: number): number { return this.lerp(this.hs, this.index(d)); }

  /** Curvature (1/m) at distance d. */
  curvature(d: number): number { return this.lerp(this.ks, this.index(d)); }
}

/* ------------------------------------------------------------------ the walk */

export interface WalkSpec {
  /** floor path, metres; the first point is where the walk starts */
  points: [number, number][];
  /** cruising speed, m/s */
  speed: number;
  /** speed at the start (0: from standing) and at the end (0: stops on the last point) */
  from?: number;
  to?: number;
  /** seconds to reach speed from standing; metres of braking before a stop */
  accel?: number;
  brake?: number;
  /** gait phase at the start (0-1 over two strides; 0 = left heel strike) */
  phase?: number;
  height: number;
  /** facing at the start and at the end (radians), if not along the path: the walker turns
   *  from one to the other over `turn` seconds, stepping on the spot as they go */
  face?: number;
  endFace?: number;
  turn?: number;
}

/** The angle from a towards b by w, the short way round. */
export function turnTo(a: number, b: number, w: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * w;
}

const RATE = 60;
const walkClip = () => clip('walk');

export class Walk {
  readonly path: Path;
  readonly height: number;
  /** seconds the walk takes */
  readonly duration: number;
  private readonly D: Float64Array;
  private readonly PHI: Float64Array;
  private readonly V: Float64Array;
  private readonly vNom: number;
  private readonly sNom: number;
  private readonly mean: Pose;
  private readonly legs: { thigh: number; shin: number };
  readonly stance: number[][][];
  private readonly face?: number;
  private readonly endFace?: number;
  private readonly turn: number;
  // scratch
  private readonly tmp = pose();
  private readonly p2 = [0, 0];

  constructor(spec: WalkSpec) {
    const c = walkClip();
    this.path = new Path(spec.points);
    this.height = spec.height;
    this.sNom = (c.raw.stride ?? 1.5) * spec.height;
    this.vNom = this.sNom / (c.raw.duration ?? 2.35);
    // a slow walk settles towards a relaxed standing stance (CMU 82_08's mean: straight knees),
    // not towards the cycle's own mean, whose knees stay bent and, seen from above, read as a
    // seated thigh to the monitor's posture rule
    this.mean = clip('idle').mean();
    // bone lengths as the frames have them (a mean pose's bones are shorter: averaging positions
    // pulls the joints together), so a locked foot is always within reach
    const fr = pose();
    let thigh = 0, shin = 0;
    for (let i = 0; i < c.n; i++) { c.frameAt(i, fr); const l = lengths(fr); thigh += l.thigh / c.n; shin += l.shin / c.n; }
    this.legs = { thigh, shin };
    this.stance = c.raw.stance ?? [[[0, 0.25]], [[0.5, 0.75]]];
    this.face = spec.face;
    this.endFace = spec.endFace;
    this.turn = spec.turn ?? 0.9;
    const L = this.path.length;
    const vmax = spec.speed, from = spec.from ?? 0, to = spec.to ?? 0;
    const accel = spec.accel ?? 0.8, brake = spec.brake ?? 0.75;
    const D: number[] = [0], PHI: number[] = [spec.phase ?? 0.22], V: number[] = [from];
    let t = 0, d = 0, phi = PHI[0];
    const dt = 1 / RATE;
    for (let guard = 0; guard < RATE * 60; guard++) {
      t += dt;
      const up = from >= vmax ? 1 : from / vmax + (1 - from / vmax) * smoothstep(0, accel, t);
      const bend = 1 / (1 + 0.3 * this.path.curvature(d));
      let v = vmax * up * bend;
      if (to <= 0) {
        const left = L - d;
        v = Math.min(v, vmax * Math.sqrt(Math.max(0, left) / brake));
        if (left > 0.004) v = Math.max(v, 0.05 * vmax * up);
      }
      d = Math.min(L, d + v * dt);
      phi += (Math.sqrt(Math.max(0, v) * this.vNom) / this.sNom) * dt;
      D.push(d); PHI.push(phi); V.push(v);
      if (d >= L - (to > 0 ? 0 : 0.004)) break;
    }
    // settle: hold the last state for a moment so a stop has somewhere to stand
    this.D = Float64Array.from(D);
    this.PHI = Float64Array.from(PHI);
    this.V = Float64Array.from(V);
    this.duration = (D.length - 1) / RATE;
  }

  private sample(arr: Float64Array, tau: number): number {
    const x = Math.min(arr.length - 1, Math.max(0, tau * RATE));
    const i = Math.floor(x), f = x - i;
    return i + 1 < arr.length ? arr[i] + (arr[i + 1] - arr[i]) * f : arr[i];
  }

  /** Before the start, a walk that enters already moving carries on backwards at its first speed
   *  (so the step it was on when it came into view landed where it would have). */
  distanceAt(tau: number) { return tau < 0 ? this.V[0] * tau : this.sample(this.D, tau); }
  phaseAt(tau: number) { return tau < 0 ? this.PHI[0] + this.rate0 * tau : this.sample(this.PHI, tau); }
  speedAt(tau: number) { return tau > this.duration ? 0 : tau < 0 ? this.V[0] : this.sample(this.V, tau); }
  private get rate0() { return Math.sqrt(Math.max(0, this.V[0]) * this.vNom) / this.sNom; }

  /** The first moment the phase reached `phi` (clamped to the walk). */
  timeOfPhase(phi: number): number {
    const P = this.PHI;
    if (phi <= P[0]) return 0;
    if (phi >= P[P.length - 1]) return this.duration;
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m] < phi) lo = m; else hi = m; }
    const f = (phi - P[lo]) / (P[hi] - P[lo] || 1);
    return (lo + f) / RATE;
  }

  /** Where the walker's root is at tau: on the path, facing along it. */
  placeAt(tau: number, out: Place): Place {
    const d = this.distanceAt(tau);
    this.path.at(d, this.p2);
    out.x = this.p2[0]; out.z = this.p2[1];
    let h = this.path.heading(Math.min(this.path.length - 0.13, Math.max(0.13, d)));
    if (this.face !== undefined) h = turnTo(this.face, h, smoothstep(0, this.turn, tau));
    if (this.endFace !== undefined) h = turnTo(h, this.endFace, smoothstep(this.duration - this.turn, this.duration, tau));
    out.heading = h;
    out.height = this.height;
    return out;
  }

  /** Stride amplitude for a speed: 1 at the clip's own speed, smaller (shorter steps) when slower. */
  amplitude(v: number) { return Math.min(1.12, Math.sqrt(Math.max(0, v) / this.vNom)); }

  /** The free (unlocked) pose at phase phi with amplitude k. */
  private free(phi: number, k: number, out: Pose): Pose {
    const c = walkClip();
    const x = (((phi % 1) + 1) % 1) * c.n;
    c.frameAt(x, out);
    const m = this.mean;
    for (let i = 0; i < 45; i++) out[i] = m[i] + (out[i] - m[i]) * k;
    return out;
  }

  /** World (x, y, z, metres) of ankle `j` in the free pose at tau. */
  private ankleWorld(j: number, tau: number, out: number[]) {
    const pl = this.placeAt(tau, { x: 0, z: 0, heading: 0, height: this.height });
    this.free(this.phaseAt(tau), this.amplitude(this.speedAt(tau)), this.tmp);
    const h = this.height, l = this.tmp[j * 3] * h, y = this.tmp[j * 3 + 1] * h, f = this.tmp[j * 3 + 2] * h;
    const fx = Math.sin(pl.heading), fz = Math.cos(pl.heading);
    out[0] = pl.x + l * -fz + f * fx; out[1] = y; out[2] = pl.z + l * fx + f * fz;
    return out;
  }

  /** The walker's pose at tau (seconds into the walk), in their own frame, feet locked. */
  pose(tau: number, out: Pose, place: Place): Pose {
    const t = Math.min(this.duration, Math.max(0, tau));
    this.placeAt(t, place);
    const phi = this.phaseAt(t), k = this.amplitude(this.speedAt(t));
    this.free(phi, k, out);
    const h = this.height;
    const fx = Math.sin(place.heading), fz = Math.cos(place.heading), lx = -fz, lz = fx;
    const lock = [0, 0, 0], other = [0, 0, 0], target = [0, 0, 0], hip = [0, 0, 0], pole = [0, 0, 0], knee = [0, 0, 0], ankle = [0, 0, 0];
    const phi0 = this.PHI[0];
    for (const side of [0, 1]) {
      const A = side ? RANK : LANK, K = side ? RKNEE : LKNEE, H = side ? RHIP : LHIP;
      // the planted span we are in, or the last lift-off and the next touchdown
      let inStance = false, td = 0, lastOff = -Infinity, lastTd = 0, nextTd = Infinity;
      for (const [a, b] of this.stance[side]) {
        const down = a + Math.floor(phi - a);
        if (phi - down <= b - a) { inStance = true; td = down; break; }
        const off = down + (b - a);
        if (off > lastOff) { lastOff = off; lastTd = down; }
        nextTd = Math.min(nextTd, down + 1);
      }
      const tdTime = (p: number) => (p > phi0 ? this.timeOfPhase(p) : this.V[0] > 0 ? (p - phi0) / this.rate0 : 0);
      if (inStance) {
        this.ankleWorld(A, tdTime(td), lock);
        target[0] = lock[0]; target[1] = lock[1]; target[2] = lock[2];
      } else {
        // the lock it left at lift-off, handed back over the first 60 % of the swing
        this.ankleWorld(A, tdTime(lastTd), lock);
        this.ankleWorld(A, tdTime(lastOff), other);
        const s = smoothstep(0, 0.6, (phi - lastOff) / Math.max(1e-6, nextTd - lastOff));
        const keep = lastOff <= phi0 && this.V[0] <= 0 ? 0 : 1 - s;
        // the free ankle now, in world terms
        const l = out[A * 3] * h, y = out[A * 3 + 1] * h, f = out[A * 3 + 2] * h;
        target[0] = place.x + l * lx + f * fx + (lock[0] - other[0]) * keep;
        target[1] = y + (lock[1] - other[1]) * keep;
        target[2] = place.z + l * lz + f * fz + (lock[2] - other[2]) * keep;
      }
      // back into the walker's own frame, then solve the leg
      const dx = target[0] - place.x, dz = target[2] - place.z;
      const T = [(dx * lx + dz * lz) / h, target[1] / h, (dx * fx + dz * fz) / h];
      hip[0] = out[H * 3]; hip[1] = out[H * 3 + 1]; hip[2] = out[H * 3 + 2];
      pole[0] = out[K * 3]; pole[1] = out[K * 3 + 1]; pole[2] = out[K * 3 + 2] + 0.05;
      ik(hip, T, this.legs.thigh, this.legs.shin, pole, knee, ankle);
      out[K * 3] = knee[0]; out[K * 3 + 1] = knee[1]; out[K * 3 + 2] = knee[2];
      out[A * 3] = ankle[0]; out[A * 3 + 1] = ankle[1]; out[A * 3 + 2] = ankle[2];
    }
    return out;
  }
}
