/**
 * The upper body on top of a body clip: arms and head from other sources, crossfaded in time.
 *
 * A person's upper-body track is a list of entries, each naming a source and the parts it
 * drives (L and R arm, H head). Clip sources (typing, texting, the phone pick-up and call) are
 * carried in the thorax frame onto the body below them, so a standing pantomime sits on a seated
 * body; procedural sources put a wrist on a target (the mouse, the desk, the mouth, overhead).
 * The arm is then solved with two-bone IK at the body's own arm lengths, so it never stretches
 * however its sources are mixed.
 */
import { clip, type ClipName } from './motion.ts';
import { smoothstep } from './noise.ts';
import { attach, frame, ik, lengths, LEAR, LEL, LSH, LWR, NOSE, pose, type Frame, type Pose, REAR, REL, RSH, RWR, thorax } from './rig.ts';

export type Part = 'L' | 'R' | 'H';

export interface Ctx {
  /** the body below, in the person's own frame */
  base: Pose;
  bf: Frame;
  /** the person's height in metres (desk targets are given in metres) */
  h: number;
  /** seconds since this entry began, and the motion clock (for loops) */
  local: number;
  m: number;
  /** the entry's own options */
  opt: Record<string, number>;
}

/** what a source gives: elbow and wrist per arm (L, R), the face (nose, ears), a phone or null */
export interface Upper {
  el: number[][];
  wr: number[][];
  face: number[];
  phone: number[] | null;
}

export type Source = (c: Ctx, out: Upper) => void;

export interface Entry {
  t: number;
  src: Source;
  parts: string;
  /** seconds to fade in from what was there before (default 0.6) */
  fade?: number;
  opt?: Record<string, number>;
}

const newUpper = (): Upper => ({ el: [[0, 0, 0], [0, 0, 0]], wr: [[0, 0, 0], [0, 0, 0]], face: [0, 0, 0, 0, 0, 0, 0, 0, 0], phone: null });

/* ------------------------------------------------------------------ sources */

const lf = frame();
const tmpP = pose();
const a3 = [0, 0, 0], b3 = [0, 0, 0], o3 = [0, 0, 0];

/** the body's own arms and head (a walk's swing, a clip's reach) */
export const base: Source = (c, out) => fromBase(c, out);

function fromBase(c: Ctx, out: Upper) {
  const p = c.base;
  for (const [s, E, W] of [[0, LEL, LWR], [1, REL, RWR]] as const) {
    out.el[s][0] = p[E * 3]; out.el[s][1] = p[E * 3 + 1]; out.el[s][2] = p[E * 3 + 2];
    out.wr[s][0] = p[W * 3]; out.wr[s][1] = p[W * 3 + 1]; out.wr[s][2] = p[W * 3 + 2];
  }
  for (let k = 0; k < 9; k++) out.face[k] = p[k];
  out.phone = null;
}

/** Carry a clip's arms and face onto the body: arms from the shoulders, the face from the neck. */
function carryClip(layer: Pose, c: Ctx, out: Upper) {
  thorax(layer, lf);
  const p = c.base;
  for (const [s, S, E, W] of [[0, LSH, LEL, LWR], [1, RSH, REL, RWR]] as const) {
    a3[0] = layer[S * 3]; a3[1] = layer[S * 3 + 1]; a3[2] = layer[S * 3 + 2];
    b3[0] = p[S * 3]; b3[1] = p[S * 3 + 1]; b3[2] = p[S * 3 + 2];
    attach(layer, lf, c.bf, E, a3, b3, out.el[s]);
    attach(layer, lf, c.bf, W, a3, b3, out.wr[s]);
  }
  a3[0] = lf[0]; a3[1] = lf[1]; a3[2] = lf[2];
  b3[0] = c.bf[0]; b3[1] = c.bf[1]; b3[2] = c.bf[2];
  for (const i of [NOSE, LEAR, REAR]) {
    attach(layer, lf, c.bf, i, a3, b3, o3);
    out.face[i * 3] = o3[0]; out.face[i * 3 + 1] = o3[1]; out.face[i * 3 + 2] = o3[2];
  }
}

/** A captured clip as the source: a loop runs on the motion clock, a one-off from the entry's start. */
export function clipSource(name: ClipName, loop: boolean, phone: 'hands' | 'ear' | 'right' | null = null, start = 0): Source {
  return (c, out) => {
    const cl = clip(name);
    cl.at(loop ? c.m + start : c.local + start, tmpP);
    carryClip(tmpP, c, out);
    out.phone = phoneAt(phone, out);
  };
}

/** Where the phone is for a holding style, in the person's own frame (body heights). */
function phoneAt(style: 'hands' | 'ear' | 'right' | null, u: Upper): number[] | null {
  if (!style) return null;
  const [l, r] = u.wr;
  if (style === 'hands') return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 0.012, (l[2] + r[2]) / 2 + 0.02];
  if (style === 'right') return [r[0] - 0.01, r[1] + 0.02, r[2] + 0.025];
  // at the ear: over the right ear and cheek, between the ear and the nose
  const f = u.face;
  return [f[6] + (f[0] - f[6]) * 0.32, f[7] + (f[1] - f[7]) * 0.32 - 0.012, f[8] + (f[2] - f[8]) * 0.32];
}

/** Hands at targets given in metres in the seat's frame (x left, y up, z forward), elbows out
 *  and down; the face from another source. */
function targets(c: Ctx, out: Upper, L: number[] | null, R: number[] | null, face: Source) {
  face(c, out);
  const h = c.h, p = c.base;
  for (const [s, T, S, sign] of [[0, L, LSH, 1], [1, R, RSH, -1]] as const) {
    if (!T) continue;
    out.wr[s][0] = T[0] / h; out.wr[s][1] = T[1] / h; out.wr[s][2] = T[2] / h;
    out.el[s][0] = p[S * 3] + (sign * 0.13) / h;
    out.el[s][1] = p[S * 3 + 1] - 0.24 / h;
    out.el[s][2] = p[S * 3 + 2] + 0.02 / h;
  }
}

const typingFace = clipSource('typing', true);
/** desk top, metres */
export const DESK = 0.74;
/** the keyboard: both hands on it. Typing itself is smaller than the pose model's own wrist
 *  noise (research-motion.md 3.4), so the hands only drift a few millimetres; the head is the
 *  typing clip's (looking at the screen). */
export const keys: Source = (c, out) => {
  const k = c.opt.keyZ ?? 0.43;
  const L = [0.1, DESK + 0.035 + 0.006 * Math.sin(c.m * 1.7), k + 0.008 * Math.sin(c.m * 1.3)];
  const R = [-0.1, DESK + 0.035 + 0.006 * Math.sin(c.m * 1.9 + 1), k + 0.008 * Math.sin(c.m * 1.1 + 2)];
  targets(c, out, L, R, typingFace);
  out.phone = null;
};

/** the right hand on the mouse, moving it about; the left on the keyboard */
export const mouse: Source = (c, out) => {
  keys(c, out);
  const t = c.m;
  const R = [-0.3 + 0.025 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3), DESK + 0.03, 0.42 + 0.02 * Math.sin(t * 0.7 + 1) + 0.01 * Math.sin(t * 1.9)];
  const h = c.h;
  out.wr[1][0] = R[0] / h; out.wr[1][1] = R[1] / h; out.wr[1][2] = R[2] / h;
  out.el[1][0] = c.base[RSH * 3] - 0.16 / h; out.el[1][1] = c.base[RSH * 3 + 1] - 0.24 / h; out.el[1][2] = c.base[RSH * 3 + 2] + 0.02 / h;
};

/** both hands resting at the desk's edge, looking up from the screen */
export const rest: Source = (c, out) => {
  targets(c, out, [0.13, DESK + 0.02, 0.3], [-0.14, DESK + 0.02, 0.31], fromBase);
};

/** the right hand on the phone lying on the desk (putting it down, or about to pick it up) */
export const phoneOnDesk: Source = (c, out) => {
  targets(c, out, null, [-0.27, DESK + 0.03, 0.36], typingFace);
  keysLeft(c, out);
  out.phone = phoneAt('right', out);
};
function keysLeft(c: Ctx, out: Upper) {
  const h = c.h;
  out.wr[0][0] = 0.1 / h; out.wr[0][1] = (DESK + 0.035) / h; out.wr[0][2] = 0.43 / h;
  out.el[0][0] = c.base[LSH * 3] + 0.13 / h; out.el[0][1] = c.base[LSH * 3 + 1] - 0.24 / h; out.el[0][2] = c.base[LSH * 3 + 2] + 0.02 / h;
}

/** a sip from a cup: the right hand from the desk to the mouth, held, and back (3.6 s) */
export const sip: Source = (c, out) => {
  keys(c, out);
  const t = c.local, h = c.h;
  const up = smoothstep(0.1, 1.0, t) * (1 - smoothstep(2.5, 3.4, t));
  const cup = [-0.22, DESK + 0.06, 0.36];
  const f = out.face;
  // the mouth: below the nose, a little in front
  const mouth = [f[0] * h - 0.01, f[1] * h - 0.075, f[2] * h + 0.02];
  const R = [cup[0] + (mouth[0] - cup[0]) * up, cup[1] + (mouth[1] - cup[1]) * up, cup[2] + (mouth[2] - cup[2]) * up];
  out.wr[1][0] = R[0] / h; out.wr[1][1] = R[1] / h; out.wr[1][2] = R[2] / h;
  out.el[1][0] = c.base[RSH * 3] - 0.12 / h; out.el[1][1] = c.base[RSH * 3 + 1] - 0.26 / h; out.el[1][2] = c.base[RSH * 3 + 2] + 0.05 / h;
};

/** both arms up in a stretch (the trunk leans back with it, in the person's program) */
export const stretch: Source = (c, out) => {
  fromBase(c, out);
  const p = c.base;
  const t = c.local;
  const up = smoothstep(0.0, 1.0, t) * (1 - smoothstep(2.2, 3.2, t));
  const desk = [[0.13, DESK + 0.02, 0.3], [-0.14, DESK + 0.02, 0.31]];
  for (const [s, S, sign] of [[0, LSH, 1], [1, RSH, -1]] as const) {
    const sx = p[S * 3], sy = p[S * 3 + 1], sz = p[S * 3 + 2];
    const top = [sx + sign * 0.06, sy + 0.33, sz - 0.02];
    const d = desk[s];
    for (let k = 0; k < 3; k++) out.wr[s][k] = d[k] / c.h + (top[k] - d[k] / c.h) * up;
    out.el[s][0] = sx + sign * 0.16; out.el[s][1] = sy + 0.12 * up - 0.1 * (1 - up); out.el[s][2] = sz + 0.02;
  }
};

/* ------------------------------------------------------------------ the track */

const ARM_PARTS: Part[] = ['L', 'R', 'H'];
/** each track's entries per part, sorted by time, worked out once */
const byPart = new WeakMap<Entry[], Record<Part, Entry[]>>();
function partsOf(track: Entry[]): Record<Part, Entry[]> {
  let lists = byPart.get(track);
  if (!lists) {
    lists = { L: [], R: [], H: [] };
    for (const e of [...track].sort((a, b) => a.t - b.t)) for (const p of ARM_PARTS) if (e.parts.includes(p)) lists[p].push(e);
    byPart.set(track, lists);
  }
  return lists;
}
const cache = new Map<Entry, Upper>();
const ctx: Ctx = { base: pose(), bf: frame(), h: 1.7, local: 0, m: 0, opt: {} };
const mid = [0, 0, 0], end = [0, 0, 0], S = [0, 0, 0], T = [0, 0, 0], P = [0, 0, 0];

/**
 * Apply an upper-body track at time t (in the track's own clock, wrapping at `period`) to `body`
 * (in place). Returns the phone's position in the person's own frame, or null.
 */
export function applyUpper(track: Entry[], t: number, period: number, m: number, body: Pose, h: number): number[] | null {
  ctx.base = body;
  thorax(body, ctx.bf);
  ctx.h = h;
  ctx.m = m;
  cache.clear();
  const eval_ = (e: Entry, local: number) => {
    let u = cache.get(e);
    if (!u) {
      u = newUpper();
      ctx.local = local;
      ctx.opt = e.opt ?? {};
      e.src(ctx, u);
      cache.set(e, u);
    }
    return u;
  };
  const tt = ((t % period) + period) % period;
  const result = newUpper();
  let phone: number[] | null = null, phoneW = 0;
  const lists = partsOf(track);
  for (const part of ARM_PARTS) {
    const list = lists[part];
    if (!list.length) continue;
    // the entry in force, and the one before it (wrapping round the period)
    let k = -1;
    for (let i = 0; i < list.length; i++) if (list[i].t <= tt) k = i;
    const last = list.length - 1;
    const ci = k >= 0 ? k : last;
    const cur = list[ci];
    const curStart = k >= 0 ? cur.t : cur.t - period;
    const pi = ci > 0 ? ci - 1 : last;
    const prev = list[pi];
    // the entry before the first one of a period is the last one of the period before
    const prevStart = prev.t - (k >= 1 ? 0 : period);
    const w = smoothstep(0, cur.fade ?? 0.6, tt - curStart);
    const A = eval_(cur, tt - curStart);
    const B = w < 1 ? eval_(prev, tt - prevStart) : A;
    if (part === 'H') {
      for (let i = 0; i < 9; i++) result.face[i] = B.face[i] + (A.face[i] - B.face[i]) * w;
    } else {
      const s = part === 'L' ? 0 : 1;
      for (let i = 0; i < 3; i++) {
        result.el[s][i] = B.el[s][i] + (A.el[s][i] - B.el[s][i]) * w;
        result.wr[s][i] = B.wr[s][i] + (A.wr[s][i] - B.wr[s][i]) * w;
      }
      // the phone follows the right hand's sources
      if (s === 1) {
        if (A.phone && B.phone) { phone = A.phone.map((v, i) => B.phone![i] + (v - B.phone![i]) * w); phoneW = 1; }
        else if (A.phone) { phone = A.phone; phoneW = w; }
        else if (B.phone) { phone = B.phone; phoneW = 1 - w; }
      }
    }
  }
  // the arms, solved at the body's own lengths; the face as mixed
  const len = lengths(body);
  for (const [s, Sh, E, W] of [[0, LSH, LEL, LWR], [1, RSH, REL, RWR]] as const) {
    if (!lists[s ? 'R' : 'L'].length) continue;
    S[0] = body[Sh * 3]; S[1] = body[Sh * 3 + 1]; S[2] = body[Sh * 3 + 2];
    T[0] = result.wr[s][0]; T[1] = result.wr[s][1]; T[2] = result.wr[s][2];
    P[0] = result.el[s][0]; P[1] = result.el[s][1]; P[2] = result.el[s][2];
    ik(S, T, len.upper, len.fore, P, mid, end);
    body[E * 3] = mid[0]; body[E * 3 + 1] = mid[1]; body[E * 3 + 2] = mid[2];
    body[W * 3] = end[0]; body[W * 3 + 1] = end[1]; body[W * 3 + 2] = end[2];
  }
  if (lists.H.length) for (let i = 0; i < 9; i++) body[i] = result.face[i];
  return phone && phoneW > 0.5 ? phone : null;
}
