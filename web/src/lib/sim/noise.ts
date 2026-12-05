/**
 * Monitor-like noise, deterministic in time: no Math.random, every value is a hash of (seed,
 * channel, step), so the same moment always looks the same.
 *
 * - jitter(): fast keypoint jitter as the pose model shows it, an Ornstein–Uhlenbeck process
 *   (white noise through a first-order low-pass, time constant 90 ms) sampled at the monitor's
 *   15 updates a second; the caller interpolates between updates, so it never reads as static.
 * - drift(): slow bias, smooth value noise with knots a second apart (cubic between them).
 * Both have a standard deviation of about 1; the caller scales them per joint
 * (research-motion.md rule 24: face 0.15 %, shoulders/hips/ankles 0.3 %, elbows 0.5 %,
 * wrists 1.0 % of the person's height).
 */
const RATE = 15;
const TAU = 0.09;
const A = Math.exp(-1 / RATE / TAU);
const TAPS = 7;
const GAIN = Math.sqrt(1 - A * A);
const WEIGHTS = Array.from({ length: TAPS }, (_, i) => GAIN * Math.pow(A, i));

/** A 32-bit integer hash of three integers. */
export function hash3(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c ^ 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

/** A value with mean 0 and standard deviation 1 (a sum of four uniform bytes). */
export function gauss(a: number, b: number, c: number): number {
  const h = hash3(a, b, c);
  const s = (h & 255) + ((h >>> 8) & 255) + ((h >>> 16) & 255) + (h >>> 24);
  return (s - 510) / 147.2;
}

/** Uniform in [0, 1). */
export function uniform(a: number, b: number, c: number): number {
  return hash3(a, b, c) / 4294967296;
}

/** The fast jitter of one channel at update k (an integer). */
function jitterAt(seed: number, ch: number, k: number): number {
  let s = 0;
  for (let i = 0; i < TAPS; i++) s += WEIGHTS[i] * gauss(seed, ch, k - i);
  return s;
}

/** Fast jitter at time t (seconds), Catmull-Rom between the 15 Hz updates. */
export function jitter(seed: number, ch: number, t: number): number {
  const x = t * RATE;
  const k = Math.floor(x);
  const f = x - k;
  const p0 = jitterAt(seed, ch, k - 1), p1 = jitterAt(seed, ch, k), p2 = jitterAt(seed, ch, k + 1), p3 = jitterAt(seed, ch, k + 2);
  return catmull(p0, p1, p2, p3, f);
}

/** Slow drift at time t: cubic value noise with knots `period` seconds apart. */
export function drift(seed: number, ch: number, t: number, period = 1): number {
  const x = t / period;
  const k = Math.floor(x);
  const f = x - k;
  return catmull(gauss(seed, ch + 7919, k - 1), gauss(seed, ch + 7919, k), gauss(seed, ch + 7919, k + 1), gauss(seed, ch + 7919, k + 2), f) * 0.9;
}

export function catmull(p0: number, p1: number, p2: number, p3: number, f: number): number {
  const f2 = f * f, f3 = f2 * f;
  return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (3 * p1 - p0 - 3 * p2 + p3) * f3);
}

export const smoothstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
