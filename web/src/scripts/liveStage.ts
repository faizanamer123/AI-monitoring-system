/**
 * The live stage: what the monitor sees right now, drawn as a lit room.
 *
 * Every mark comes from /api/live (office/live.py), or from the simulation that stands in for it
 * (src/lib/sim/): per person the 17 body points with a confidence each, the tracker's box,
 * posture, activity, conversation partners and a sit down or stand up just now. No image is drawn
 * because none is sent: this is the privacy promise made visible.
 *
 * The look, "Lit room":
 * - The room is dark and quiet: a navy gradient, a soft glow in the middle, a vignette, a light
 *   grain and a hairline floor in perspective that fades into fog at the horizon. It is drawn once
 *   per size and copied in every frame.
 * - People are the lit things in it: paper-white solid bodies built from the points alone (tapered
 *   capsules jointed at elbows and knees, a torso with a waist, a neck, a sphere head with a mark
 *   towards the nose), lit from above left, one dark edge round each figure so that crossing
 *   bodies separate, the far side of someone seen side-on a little darker. Their size comes from
 *   the torso, remembered at its longest and let go only as their feet move across the floor, so
 *   sitting down or leaning over a desk never thins anyone.
 * - Colour lives on the floor: a pool of light and a ring in the posture colour under each person,
 *   a contact shadow, and a seat shadow under anyone sitting.
 * - A sit down or stand up sends an amber pulse across the floor and puts a short chip beside the
 *   person ("P2 stood up"). Amber is the moment colour, and moments are the only glow.
 * - A conversation is a soft arc on the floor between the two rings.
 * - Change leaves faint white traces: a trail on the floor behind whoever walks, and onion skins
 *   (ghosts of the last few tenths of a second) while someone sits down or stands up.
 * - Labels are dark chips with a posture dot and a leader line to the head, placed in one pass that
 *   keeps them clear of each other and of faces. On a phone they shrink to "P1" pills.
 * - `focus` lights one person and sinks everyone else towards the room (about 55 %), for "one
 *   moment at a time"; `chipAt()` tells the page where the moment chip is, so it can fly it into
 *   the log.
 *
 * The mapping: `view` (frame fractions) is the part of the camera frame shown, scaled into the
 * canvas at one scale (its shape kept), and the drawn floor runs on to the canvas edges. Real
 * monitor data has no view, so its whole frame is shown.
 *
 * Motion: between two snapshots the figures glide, and the points are smoothed for display with a
 * 1€ filter, so still points stop shimmering while moving ones keep up. People the monitor has not
 * confirmed are drawn at half strength inside open search brackets; when it confirms them, four
 * corners close in and lock on, and their label snaps on. Under reduced motion every change is a
 * plain step: no glide, no smoothing, no pulses, trails or onion skins, only static rings.
 *
 * Cost: a few tenths of a millisecond of script per frame for five people, and no shadowBlur or
 * ctx.filter anywhere. Where the canvas is painted without a GPU, every filled pixel costs, so the
 * room is drawn once, the gradients are made once in unit space (the transform places them), the
 * pools of light are made at their size on screen and copied 1:1, and each figure is a few simple
 * contours rather than strokes.
 */
import { label } from '../lib/events';
import type { Box, LivePerson, LiveSource, Point } from '../lib/live';

type Shades = readonly [string, string, string];

const POSTURE_COLOUR: Record<string, string> = { sitting: '#2a78d6', standing: '#1baf7a', walking: '#eb6834' };
const NEUTRAL = '#b8c2ce';
const AMBER = '#eda100';
/** the conversation arc: a cool light, neither a posture nor a moment */
const TALK = '#a9c8e8';
/** the bodies: lit side, middle, shade side; the far side of someone seen side-on a little darker */
const PAPER: Shades = ['#ffffff', '#dfe7f1', '#8d9fb6'];
const PAPER_FAR: Shades = ['#e2e8ef', '#bcc7d4', '#74859b'];
/** the one silhouette edge round each figure, and the long sides of the near limbs */
const EDGE = 'rgba(5, 10, 16, 0.55)';
/** how far the silhouette edge reaches outside the figure, px */
const EDGE_W = 1.2;
/** what a dimmed body sinks towards: the room's own navy */
const ROOM: readonly [number, number, number] = [12, 22, 35];
const CHIP_BG = 'rgba(8, 16, 26, 0.86)';
const CHIP_TEXT = '#eef3f9';
const CHIP_WORDS = '#d5dfea';
const CHIP_LINE = 'rgba(220, 230, 242, 0.24)';
const MONO = '"Fira Code Variable", "Fira Code", ui-monospace, monospace';
const SANS = '"Manrope Variable", "Manrope", system-ui, sans-serif';
const TAU = Math.PI * 2;

/* The drawn floor is the ground plane of one camera: the horizon at 0.38 of the frame's height,
 * the perspective lines meeting on its centre line, a vertical field of view of 58° and a mount
 * 2.6 m up (src/lib/sim/camera.ts matches it, so the sample's feet stand on this floor). A real
 * camera's floor is unknown; this one is a neutral reference, never a measurement. */
const HORIZON = 0.38;
const FY = 0.5 / Math.tan((29 * Math.PI) / 180);
const TILT = Math.atan((0.5 - HORIZON) / FY);
const COS = Math.cos(TILT);
const SIN = Math.sin(TILT);
const CAM_H = 2.6;
/** floor lines every this many metres, and as far as the fog lets them be seen */
const GRID_M = 0.75;
const FOG_M = 36;

/** the limbs as tapered capsules: [from, to, width at each end in torso lengths] */
const LIMBS: readonly (readonly [number, number, number, number])[] = [
  [5, 7, 0.19, 0.155], [7, 9, 0.155, 0.12], [6, 8, 0.19, 0.155], [8, 10, 0.155, 0.12],
  [11, 13, 0.27, 0.2], [13, 15, 0.2, 0.14], [12, 14, 0.27, 0.2], [14, 16, 0.2, 0.14],
];
const HEAD_R = 0.215;
/** COCO's odd points are the left side of the body */
const isLeft = (i: number) => i % 2 === 1;

const SEEN = 0.4;
const FADE_MS = 300;
const LOCK_MS = 760;
/** the page's own load intro takes the first moment; the first lock-on waits for it */
const INTRO_MS = 420;
/** a moment: two amber rings go out once, then one stays while it lasts, and goes when it ends */
const PULSE_MS = 1200;
const MOMENT_OUT_MS = 420;
const CHIP_IN_MS = 240;
const CHIP_OUT_MS = 220;
/** how lit the others are while one person is in focus */
const DIM = 0.55;
const LIT_MS = 160;
/** the floor trail of someone walking: how long it reaches back */
const TRAIL_MS = 1500;
/** onion skins of a sit down or stand up: how far back, and how strong */
const ECHOES: readonly (readonly [number, number])[] = [[360, 0.07], [240, 0.12], [120, 0.2]];
/** The torso memory lets go only as the feet move across the floor (someone walking away gets
 *  smaller; someone leaning over a desk does not): by e^-1 for every TORSO_WALK torso lengths walked,
 *  counted in steps of TORSO_STEP so that a box's jitter in place never adds up. */
const TORSO_WALK = 5;
const TORSO_STEP = 0.12;

/* The 1€ filter (Casiez, Roussel & Vogel, CHI 2012) smooths the points for display. At rest its
 * cutoff is EURO_MIN; it rises with each point's speed, measured in torso lengths a second so a
 * near and a far person are smoothed alike, and a sit down (about 1 torso a second) is followed
 * within a few tens of milliseconds. The speed itself is smoothed at EURO_D. */
const EURO_MIN = 1.1;
const EURO_BETA = 3;
const EURO_D = 2;
/** a point's confidence is eased too (s), so a point near the 0.4 line fades instead of blinking */
const CONF_S = 0.12;

const ACTIVITY_WORD: Record<string, string> = { working: 'at a computer', using_phone: 'on the phone', on_call: 'on a call' };

/** a snapshot's person: box and points, frame fractions */
interface Drawn { box: Box; points: Point[] | null }
/** a person as drawn: smoothed, frame fractions; pts holds 17 × (u, v, confidence) */
interface Pose { box: Box; pts: Float64Array | null }
/** what the display remembers per person between frames */
interface Track {
  /** 1€ state: the 17 points (u, v), then the box's two corners; frame fractions */
  x: Float64Array;
  /** and their smoothed speeds, frame fractions a second */
  dx: Float64Array;
  /** the eased confidence of each point */
  c: Float64Array;
  t: number;
  /** the torso's length in frame heights, remembered at its longest lately */
  torso: number;
  /** where the feet were when the torso memory last let go (frame fractions) */
  au: number;
  av: number;
  /** how lit the person is drawn: 1, or less while someone else is in focus */
  lit: number;
  pose: Pose | null;
}
/** a person's recent past: their last half second (onion skins), where their feet were (the
 *  floor trail), when they last walked, and how fast their knees moved against their hips */
interface Past {
  frames: { t: number; pose: Pose }[];
  trail: { t: number; u: number; v: number }[];
  walking: number;
  drops: { t: number; v: number }[];
  moving: number;
}
/** a sit down or stand up on the stage: when it was first seen, when it ended, when the layout
 *  took its chip */
interface Moment { label: string; at: number; end: number; taken: number }
/** one person this frame, in canvas px */
interface Shown {
  p: LivePerson;
  pose: Pose;
  /** torso length */
  T: number;
  colour: string;
  /** the fade in (or out, for someone who left) */
  fade: number;
  /** how lit: focus, confirmation and a stalled feed, eased */
  lit: number;
  /** 1 when the feet meet a floor the camera sees, else 0 (no floor marks) */
  ground: number;
  /** where the feet meet the floor, the floor's foreshortening there, the ring's radius */
  fx: number; fy: number; flat: number; rx: number;
  x1: number; y1: number; x2: number; y2: number;
  head: [number, number, number] | null;
}
interface Rect { x: number; y: number; w: number; h: number }
interface Frame { x: number; y: number; w: number; h: number }
/** the on-stage moment chip, in canvas CSS px: its centre (x, y) and size */
export interface StageChip { id: number; text: string; x: number; y: number; w: number; h: number }

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 3 && b.y < a.y + a.h + 3;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => 1 - Math.pow(1 - k, 3);
const expo = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const own = <T>(table: Record<string, T>, key: string) => (Object.hasOwn(table, key) ? table[key] : undefined);
const lowpass = (cutoff: number, dt: number) => 1 / (1 + 1 / (TAU * cutoff * dt));
/** a confidence as opacity: nothing under the monitor's 0.4, fully drawn from 0.6 */
const vis = (conf: number) => { const k = clamp((conf - SEEN) / 0.2, 0, 1); return k * k * (3 - 2 * k); };

export function personWords(p: LivePerson): string {
  const parts = [p.posture ? label(p.posture).toLowerCase() : 'posture unclear'];
  if (p.activity) parts.push(own(ACTIVITY_WORD, p.activity) ?? p.activity);
  if (p.with.length) parts.push(`with ${p.with.map((i) => `P${i}`).join(', ')}`);
  return parts.join(' · ');
}

export class LiveStage {
  private ctx: CanvasRenderingContext2D;
  private source: LiveSource | null = null;
  private from = new Map<number, Drawn>();
  private to = new Map<number, Drawn>();
  /** when each id was first drawn (fade in), and the people who just left (fade out) */
  private born = new Map<number, number>();
  private leaving = new Map<number, { p: LivePerson; pose: Pose; torso: number; lit: number; at: number }>();
  /** each id's current sit down / stand up */
  private moments = new Map<number, Moment>();
  /** when the corners lock onto each confirmed id (its label snaps on then) */
  private locks = new Map<number, number>();
  private tracks = new Map<number, Track>();
  private past = new Map<number, Past>();
  /** everyone as the last draw() placed them, and the moment chips it showed */
  private shown = new Map<number, Shown>();
  private chips: (StageChip & { at: number })[] = [];
  /** each person's body this frame, so labels can keep clear of it */
  private bodies = new Map<number, Rect>();
  /** gradients made once (see grad()), and pools of light at the sizes in use (see pool()) */
  private grads = new Map<string, CanvasGradient>();
  private pools = new Map<string, HTMLCanvasElement>();
  /** the drawn room, kept until the stage or its view changes */
  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  private arrived = 0;
  private glide = 500;
  private width = 0;
  private height = 0;
  private dpr = 1;
  /** frame fractions to canvas px: x = ox + u * sx, y = oy + v * sy (one scale: sx = sy × aspect) */
  private ox = 0;
  private oy = 0;
  private sx = 1;
  private sy = 1;
  private aspect = 16 / 9;
  /** the view's rectangle in the canvas */
  private frame: Frame = { x: 0, y: 0, w: 0, h: 0 };
  private drawnAt = -Infinity;
  /** text widths by font and text (cleared when a web font arrives) */
  private widths = new Map<string, number>();
  /** the points of the figure being drawn, in px: 17 × (x, y, visibility) */
  private P = new Float64Array(51);
  /** the person under the pointer (or the list row under it): only they get a box */
  hover: number | null = null;
  /** one person in focus: everyone else is drawn dimmed */
  focus: number | null = null;
  reduceMotion = false;
  /** the room and the people are drawn by a layer under this canvas (stage3d.ts, the sample in 3D):
   *  this stage then draws only its marks and words over a clear canvas */
  external = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    document.fonts?.addEventListener?.('loadingdone', () => this.widths.clear());
  }

  /** A new snapshot. `glide` is how long to move towards it: about the time to the next one. */
  set(source: LiveSource | null, now: number, glide = 500) {
    const k = this.progress(now);
    const next = new Map<number, Drawn>();
    for (const p of source?.people ?? []) next.set(p.id, { box: p.box, points: p.points });
    const same = !!this.source && !!source && this.source.source === source.source;
    // whoever is no longer listed fades out where they were last drawn
    if (!this.reduceMotion && same) {
      for (const p of this.source!.people) {
        if (next.has(p.id)) continue;
        const tr = this.tracks.get(p.id);
        if (tr?.pose) this.leaving.set(p.id, { p, pose: tr.pose, torso: tr.torso, lit: tr.lit, at: now });
      }
    }
    if (!same) {
      for (const m of [this.locks, this.born, this.tracks, this.past, this.moments, this.leaving, this.shown]) m.clear();
      this.chips = [];
    }
    // start each figure from where it is drawn right now, so a late snapshot never jumps back
    const from = new Map<number, Drawn>();
    const first = !same;
    const order = [...(source?.people ?? [])].sort((a, b) => a.box[0] - b.box[0]);
    for (const [i, p] of order.entries()) {
      const target = next.get(p.id)!;
      const a = this.from.get(p.id), b = this.to.get(p.id);
      from.set(p.id, a && b ? mix(a, b, k) : b ?? target);
      if (!this.born.has(p.id)) this.born.set(p.id, first ? -Infinity : now);
      this.leaving.delete(p.id);
      // the first look locks onto everyone in turn; later, whoever the monitor has just confirmed
      if (p.confirmed && !this.locks.has(p.id)) this.locks.set(p.id, first ? now + INTRO_MS + 160 + i * 110 : now);
      if (!p.confirmed) this.locks.delete(p.id);
      // a sit down or stand up: first seen now, or just ended
      const m = this.moments.get(p.id);
      if (p.moment) {
        if (!m || m.label !== p.moment || m.end !== Infinity) this.moments.set(p.id, { label: p.moment, at: now, end: Infinity, taken: Infinity });
      } else if (m && m.end === Infinity) m.end = now;
    }
    for (const id of [...this.born.keys()]) {
      if (next.has(id)) continue;
      this.born.delete(id); this.locks.delete(id); this.moments.delete(id); this.tracks.delete(id);
    }
    this.from = from;
    this.to = next;
    this.source = source;
    this.arrived = now;
    this.glide = Math.max(1, glide);
  }

  private progress(now: number) {
    // a glide of 1 ms or less means "be there now": the snapshot is drawn as it is, not a frame late
    if (this.reduceMotion || this.glide <= 1) return 1;
    return ease(Math.min(1, Math.max(0, (now - this.arrived) / this.glide)));
  }

  /** Match the canvas to its box and the screen's pixel density. */
  fit() {
    const box = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(box.width), h = Math.round(box.height);
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    this.width = w; this.height = h; this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
  }

  /** The view inside the canvas: its own proportions at one scale, centred, never stretched. */
  private place(src: LiveSource | null) {
    const W = this.width, H = this.height;
    const A = src?.size ? src.size[0] / src.size[1] : 16 / 9;
    const [u0, v0, u1, v1] = viewOf(src);
    const aspect = (A * (u1 - u0)) / (v1 - v0);
    const f: Frame = W / H > aspect ? { x: (W - H * aspect) / 2, y: 0, w: H * aspect, h: H } : { x: 0, y: (H - W / aspect) / 2, w: W, h: W / aspect };
    this.frame = f;
    this.aspect = A;
    this.sx = f.w / (u1 - u0);
    this.sy = f.h / (v1 - v0);
    this.ox = f.x - u0 * this.sx;
    this.oy = f.y - v0 * this.sy;
  }

  /** Where each person is drawn, in canvas pixels, as the last draw() placed them: for an overlay
   *  on the stage, such as the dashboard's card for the person under the pointer. */
  boxesAt(now: number): Map<number, { x1: number; y1: number; x2: number; y2: number }> {
    const out = new Map<number, { x1: number; y1: number; x2: number; y2: number }>();
    const src = this.source;
    if (!src || !this.frame.w) return out;
    const k = this.progress(now);
    for (const p of src.people) {
      const s = this.shown.get(p.id);
      if (s) { out.set(p.id, { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 }); continue; }
      const a = this.from.get(p.id), b = this.to.get(p.id);
      if (!b) continue;
      const box = (a ? mix(a, b, k) : b).box;
      out.set(p.id, { x1: this.X(box[0]), y1: this.Y(box[1]), x2: this.X(box[2]), y2: this.Y(box[3]) });
    }
    return out;
  }

  /** The id of the person drawn at canvas point (x, y), nearest first. */
  personAt(x: number, y: number): number | null {
    if (!this.source || !this.width) return null;
    let best: number | null = null, bottom = -Infinity;
    for (const [id, b] of this.boxesAt(this.drawnAt)) {
      if (x < b.x1 - 6 || x > b.x2 + 6 || y < b.y1 - 30 || y > b.y2 + 6) continue;
      if (b.y2 > bottom) { bottom = b.y2; best = id; }
    }
    return best;
  }

  /**
   * The moment chip on the stage ("P2 stood up"), if one is showing: its centre and size in canvas
   * CSS px, as the last draw() placed it. With someone in focus, theirs; otherwise the newest.
   * `take` hands it over: the stage stops drawing it (it fades out in about 0.2 s) because the
   * caller now shows it, for instance flying into the log.
   */
  chipAt(now: number, take = false): StageChip | null {
    const live = this.chips.filter((c) => {
      const m = this.moments.get(c.id);
      return !!m && m.end === Infinity && m.taken > now;
    });
    if (!live.length) return null;
    const c = live.find((x) => x.id === this.focus) ?? live.reduce((a, b) => (b.at > a.at ? b : a));
    if (take) this.moments.get(c.id)!.taken = now;
    return { id: c.id, text: c.text, x: c.x, y: c.y, w: c.w, h: c.h };
  }

  /** The mapping the last draw() used (frame fractions to canvas CSS px: x = ox + u * sx), for a
   *  layer drawn under the stage with the same camera (stage3d.ts). */
  mapping() {
    return { ox: this.ox, oy: this.oy, sx: this.sx, sy: this.sy, width: this.width, height: this.height, dpr: this.dpr };
  }

  private X(u: number) { return this.ox + u * this.sx; }
  private Y(v: number) { return this.oy + v * this.sy; }

  draw(now: number) {
    const { ctx } = this;
    this.fit();
    const W = this.width, H = this.height;
    if (!W || !H) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const src = this.source;
    this.place(src);
    if (this.external) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    } else this.room();
    const dt = Math.max(0, now - this.drawnAt);
    this.drawnAt = now;
    if (!src) { this.shown.clear(); this.chips = []; return; }
    const k = this.progress(now);
    // a run that has gone quiet for a moment is drawn faded until the next frame arrives
    const catching = src.running && !src.stale && src.age > 2;
    const quiet = catching || src.stale ? 0.45 : 1;
    const inFocus = this.focus !== null && src.people.some((p) => p.id === this.focus) ? this.focus : null;

    // everyone as drawn this frame: glided, smoothed, placed
    const list: Shown[] = [];
    this.shown.clear();
    for (const p of src.people) {
      const a = this.from.get(p.id), b = this.to.get(p.id);
      if (!b) continue;
      const tr = this.smooth(p.id, a ? mix(a, b, k) : b, now);
      const target = (inFocus === null || inFocus === p.id ? 1 : DIM) * (p.confirmed ? 1 : 0.5) * quiet;
      tr.lit = this.reduceMotion || dt > 1000 || Number.isNaN(tr.lit) ? target : lerp(tr.lit, target, 1 - Math.exp(-dt / LIT_MS));
      const born = this.born.get(p.id) ?? -Infinity;
      const fade = this.reduceMotion ? 1 : clamp((now - born) / FADE_MS, 0, 1);
      const s = this.shownOf(p, tr.pose!, tr.torso, fade, tr.lit);
      list.push(s);
      this.shown.set(p.id, s);
    }
    // far people first, so nearer ones (lower feet) are drawn over them
    list.sort((a, b) => a.y2 - b.y2);
    this.remember(list, now);
    const gone: Shown[] = [];
    for (const [id, g] of this.leaving) {
      const left = 1 - (now - g.at) / FADE_MS;
      if (left <= 0) { this.leaving.delete(id); continue; }
      gone.push(this.shownOf(g.p, g.pose, g.torso, left, g.lit));
    }

    // the floor: light pools, trails, conversation arcs, shadows, rings, moments
    if (!this.external) this.floor([...gone, ...list], src, now);
    // the bodies, far to near, each with its onion skins behind it and its marks on top
    if (!this.external) for (const s of gone) this.body(s);
    this.bodies.clear();
    for (const s of list) this.bodies.set(s.p.id, { x: s.x1 + (s.x2 - s.x1) * 0.15, y: s.y1, w: (s.x2 - s.x1) * 0.7, h: s.y2 - s.y1 });
    for (const s of list) {
      // the person under the pointer: a faint wash of their posture colour behind them
      if (this.hover === s.p.id) {
        ctx.globalAlpha = s.fade * s.lit;
        ctx.fillStyle = rgba(s.colour, 0.08);
        ctx.fillRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
        ctx.globalAlpha = 1;
      }
      if (!this.external) {
        if (!this.reduceMotion) this.echoes(s, now);
        this.body(s);
      }
      this.marks(s, now);
    }
    // the words last, in one pass: the moment chips first, then people nearest first
    const placed: Rect[] = [];
    for (const s of list) if (s.head) placed.push({ x: s.head[0] - s.head[2], y: s.head[1] - s.head[2], w: 2 * s.head[2], h: 2 * s.head[2] });
    this.chips = [];
    for (let i = list.length - 1; i >= 0; i--) this.momentChip(list[i], now, placed);
    for (let i = list.length - 1; i >= 0; i--) this.chip(list[i], now, placed);
    this.corners(src, catching);
  }

  /* ------------------------------------------------------------------ the people, smoothed */

  /** Glided pose in, smoothed pose out (the 1€ filter), with the torso remembered. */
  private smooth(id: number, d: Drawn, now: number): Track {
    let tr = this.tracks.get(id);
    const pts = d.points;
    const raw = RAW;
    for (let i = 0; i < 17; i++) { raw[2 * i] = pts ? pts[i][0] : 0; raw[2 * i + 1] = pts ? pts[i][1] : 0; }
    raw[34] = d.box[0]; raw[35] = d.box[1]; raw[36] = d.box[2]; raw[37] = d.box[3];
    const A = this.aspect;
    let fresh = !tr;
    if (!tr) {
      tr = { x: new Float64Array(38), dx: new Float64Array(38), c: new Float64Array(17), t: now, torso: 0, au: 0, av: 0, lit: Number.NaN, pose: null };
      this.tracks.set(id, tr);
    }
    const dt = (now - tr.t) / 1000;
    // the same moment drawn again (a pause, a resize): as it was
    if (tr.pose && dt === 0 && !fresh) return tr;
    const T = tr.torso || boxTorso(d.box);
    // someone who jumped (a skip in the story, or a new person under an old id) starts afresh
    if (!fresh) {
      const du = ((raw[34] + raw[36]) - (tr.x[34] + tr.x[36])) / 2, dv = ((raw[35] + raw[37]) - (tr.x[35] + tr.x[37])) / 2;
      if (Math.hypot(du * A, dv) > 1.5 * T || !!pts !== !!tr.pose?.pts) fresh = true;
    }
    const still = fresh || this.reduceMotion || dt <= 0 || dt > 0.25;
    if (still) {
      tr.x.set(raw);
      tr.dx.fill(0);
      for (let i = 0; i < 17; i++) tr.c[i] = pts ? pts[i][2] : 0;
    } else {
      const ad = lowpass(EURO_D, dt), ac = 1 - Math.exp(-dt / CONF_S);
      for (let j = 0; j < 19; j++) {
        const ix = 2 * j, iy = ix + 1;
        if (j < 17) {
          const conf = pts ? pts[j][2] : 0, was = tr.c[j];
          tr.c[j] = was + (conf - was) * ac;
          // a point the monitor could not see is not smoothed; it starts afresh where it reappears
          if (conf < SEEN || was < SEEN) { tr.x[ix] = raw[ix]; tr.x[iy] = raw[iy]; tr.dx[ix] = 0; tr.dx[iy] = 0; continue; }
        }
        const ex = tr.x[ix], ey = tr.x[iy];
        const vx = (tr.dx[ix] += ad * ((raw[ix] - ex) / dt - tr.dx[ix]));
        const vy = (tr.dx[iy] += ad * ((raw[iy] - ey) / dt - tr.dx[iy]));
        const a = lowpass(EURO_MIN + (EURO_BETA * Math.hypot(vx * A, vy)) / T, dt);
        tr.x[ix] = ex + a * (raw[ix] - ex);
        tr.x[iy] = ey + a * (raw[iy] - ey);
      }
    }
    tr.t = now;
    const box: Box = [tr.x[34], tr.x[35], Math.max(tr.x[36], tr.x[34] + 1e-4), Math.max(tr.x[37], tr.x[35] + 1e-4)];
    let out: Float64Array | null = null;
    if (pts) {
      out = new Float64Array(51);
      for (let i = 0; i < 17; i++) { out[i * 3] = tr.x[2 * i]; out[i * 3 + 1] = tr.x[2 * i + 1]; out[i * 3 + 2] = tr.c[i]; }
    }
    tr.pose = { box, pts: out };
    // the size: the torso, remembered at its longest, so sitting down or leaning never thins anyone;
    // it lets go only as the feet move across the floor
    const now_ = out ? torsoOf(out, A) : null;
    // the feet: the ankles seen, else the foot of the box (an arm reaching out moves the box, not them)
    const ankles = out ? meanOf(out, 15, 16) : null;
    const fu = ankles ? ankles[0] : (box[0] + box[2]) / 2, fv = ankles ? ankles[1] : box[3];
    if (fresh || !tr.torso) {
      tr.torso = now_ ?? boxTorso(box);
      tr.au = fu; tr.av = fv;
    } else {
      const walked = Math.hypot((fu - tr.au) * A, fv - tr.av);
      if (walked > TORSO_STEP * tr.torso) {
        tr.torso *= Math.exp(-walked / (TORSO_WALK * tr.torso));
        tr.au = fu; tr.av = fv;
      }
      if (now_ !== null) tr.torso = Math.max(now_, tr.torso);
    }
    return tr;
  }

  /** One person in canvas px: their box, feet, head and size. */
  private shownOf(p: LivePerson, pose: Pose, torso: number, fade: number, lit: number): Shown {
    const T = clamp(torso * this.sy, 4, this.height * 0.45);
    const b = pose.box, pts = pose.pts;
    const x1 = this.X(b[0]), y1 = this.Y(b[1]), x2 = this.X(b[2]), y2 = this.Y(b[3]);
    // the feet: under the ankles seen, else at the foot of the box
    let fx = (x1 + x2) / 2, fy = y2 - T * 0.04, feet = false;
    if (pts) {
      let n = 0, sx = 0, low = -Infinity;
      for (const i of [15, 16]) if (pts[i * 3 + 2] >= SEEN) { n++; sx += pts[i * 3]; low = Math.max(low, pts[i * 3 + 1]); }
      if (n) { fx = this.X(sx / n); fy = Math.min(y2, this.Y(low)) + T * 0.06; feet = true; }
    }
    const v = (fy - this.oy) / this.sy;
    return {
      p, pose, T, colour: (p.posture && own(POSTURE_COLOUR, p.posture)) || NEUTRAL, fade, lit,
      // feet cut off by the frame's lower edge (someone close to the camera): nothing is put on a
      // floor the camera does not see
      ground: feet || b[3] < 0.975 ? 1 : 0,
      fx, fy, flat: flatAt(v), rx: T * 1.05, x1, y1, x2, y2, head: pts ? this.headOf(pts, T) : null,
    };
  }

  /** The head's centre and radius in px: where the face points are, else above the shoulders. */
  private headOf(pts: Float64Array, T: number): [number, number, number] | null {
    let n = 0, u = 0, v = 0;
    for (let i = 0; i <= 4; i++) if (pts[i * 3 + 2] >= SEEN) { n++; u += pts[i * 3]; v += pts[i * 3 + 1]; }
    const r = T * HEAD_R;
    if (n) return [this.X(u / n), this.Y(v / n), r];
    const sh = meanOf(pts, 5, 6);
    if (!sh) return null;
    const hp = meanOf(pts, 11, 12);
    // up the torso's line, or straight up
    let ux = 0, uy = -1;
    if (hp) {
      const dx = (sh[0] - hp[0]) * this.sx, dy = (sh[1] - hp[1]) * this.sy, d = Math.hypot(dx, dy);
      if (d > 1) { ux = dx / d; uy = dy / d; }
    }
    return [this.X(sh[0]) + ux * T * 0.62, this.Y(sh[1]) + uy * T * 0.62, r];
  }

  /** Keep each person's last moments: frames for the onion skins, the feet for the trail. */
  private remember(list: Shown[], now: number) {
    const here = new Set<number>();
    for (const s of list) {
      const { p, pose } = s;
      here.add(p.id);
      let h = this.past.get(p.id);
      if (!h) { h = { frames: [], trail: [], walking: -Infinity, drops: [], moving: -Infinity }; this.past.set(p.id, h); }
      const last = h.frames[h.frames.length - 1];
      if (!last || now - last.t >= 14) h.frames.push({ t: now, pose });
      while (h.frames.length > 1 && now - h.frames[0].t > 520) h.frames.shift();
      if (p.posture === 'walking') h.walking = now;
      const u = (s.fx - this.ox) / this.sx, v = (s.fy - this.oy) / this.sy;
      const tl = h.trail[h.trail.length - 1];
      if (!tl || Math.abs(u - tl.u) + Math.abs(v - tl.v) > 0.0025 || now - tl.t > 200) h.trail.push({ t: now, u, v });
      while (h.trail.length > 1 && now - h.trail[0].t > TRAIL_MS) h.trail.shift();
      // the knees moving fast against the hips (in torso lengths a second): a sit down or stand up
      const drop = pose.pts ? kneeDrop(pose.pts, this.aspect) : null;
      if (drop !== null) {
        h.drops.push({ t: now, v: drop });
        while (h.drops.length > 2 && now - h.drops[0].t > 300) h.drops.shift();
        const a = h.drops[0];
        if (now - a.t > 150 && Math.abs(drop - a.v) / ((now - a.t) / 1000) > 0.7) h.moving = now + 260;
      }
    }
    for (const id of [...this.past.keys()]) if (!here.has(id)) this.past.delete(id);
  }

  /* ------------------------------------------------------------------ the room */

  /** The room (backdrop), drawn once into its own canvas and copied in every frame after. */
  private room() {
    const W = this.width, H = this.height, f = this.frame;
    const key = `${W}x${H}@${this.dpr}|${this.ox.toFixed(2)},${this.oy.toFixed(2)},${this.sx.toFixed(2)},${this.sy.toFixed(2)}|${f.x.toFixed(1)},${f.y.toFixed(1)}`;
    if (key !== this.bgKey || !this.bg) {
      const c = this.bg ?? document.createElement('canvas');
      c.width = Math.max(1, Math.round(W * this.dpr));
      c.height = Math.max(1, Math.round(H * this.dpr));
      const g = c.getContext('2d');
      if (!g) { this.backdrop(this.ctx); return; }
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.backdrop(g);
      this.bg = c;
      this.bgKey = key;
    }
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // a full clear first, although the room covers every pixel: it is what lets the browser drop
    // the frames it has not painted yet (a stage drawn off screen would otherwise pile them up and
    // paint them all at once when it scrolls into view)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private backdrop(g: CanvasRenderingContext2D) {
    const W = this.width, H = this.height, f = this.frame;
    const hy = this.Y(HORIZON);
    // deep navy, darkest above the horizon
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#05090f');
    bg.addColorStop(clamp(hy / H, 0.001, 0.999), '#0a1522');
    bg.addColorStop(1, '#0d1a2a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // a haze where the floor meets the fog
    const haze = g.createLinearGradient(0, hy - H * 0.12, 0, hy + H * 0.2);
    haze.addColorStop(0, 'rgba(110, 145, 190, 0)');
    haze.addColorStop(0.38, 'rgba(110, 145, 190, 0.055)');
    haze.addColorStop(1, 'rgba(110, 145, 190, 0)');
    g.fillStyle = haze;
    g.fillRect(0, hy - H * 0.12, W, H * 0.32);
    this.grid(g);
    // a soft light in the middle of the room
    const cx = f.x + f.w * 0.5, cy = f.y + f.h * 0.64;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, f.w * 0.62);
    glow.addColorStop(0, 'rgba(80, 120, 170, 0.16)');
    glow.addColorStop(1, 'rgba(80, 120, 170, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    // outside the camera's view the room is only drawn, not seen: it falls away into the dark
    if (f.x > 1 || f.y > 1) {
      g.fillStyle = 'rgba(5, 9, 15, 0.55)';
      if (f.x > 1) { g.fillRect(0, 0, f.x, H); g.fillRect(f.x + f.w, 0, W - f.x - f.w, H); }
      if (f.y > 1) { g.fillRect(0, 0, W, f.y); g.fillRect(0, f.y + f.h, W, H - f.y - f.h); }
    }
    // a vignette, as a lens has
    const R = Math.max(W, H * (16 / 9));
    const vg = g.createRadialGradient(W / 2, H * 0.58, H * 0.3, W / 2, H * 0.58, R * 0.78);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    // a light grain, at the screen's own pixels
    const noise = grain();
    const pattern = noise && g.createPattern(noise, 'repeat');
    if (pattern) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 0.06;
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = pattern;
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.restore();
    }
  }

  /** The floor: hairlines across (every GRID_M metres of depth, fading into the fog) and lines
   *  running away from the camera to the vanishing point, all through the view. */
  private grid(g: CanvasRenderingContext2D) {
    const W = this.width, H = this.height;
    const vb = (H - this.oy) / this.sy; // the canvas's bottom edge, in frame heights
    if (vb <= HORIZON + 0.01) return;
    const depthAt = (v: number) => { const rd = (v - 0.5) / FY; return (CAM_H * (COS - rd * SIN)) / (rd * COS + SIN); };
    const rowAt = (z: number) => 0.5 + (FY * (CAM_H * COS - z * SIN)) / (CAM_H * SIN + z * COS);
    const zb = depthAt(vb);
    g.lineWidth = 1;
    // across: alpha falls with distance, and lines closer than 3 px are skipped
    let lastY = Infinity;
    for (let z = Math.ceil(zb / GRID_M) * GRID_M; z < FOG_M; z += GRID_M) {
      const y = Math.round(this.Y(rowAt(z))) + 0.5;
      if (lastY - y < 3) continue;
      lastY = y;
      const a = 0.1 * Math.exp(-(z - zb) / 7);
      if (a < 0.006) break;
      g.strokeStyle = `rgba(160, 190, 225, ${a.toFixed(3)})`;
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    // away: from the fog to the canvas's foot, brighter as they come nearer
    const vFar = rowAt(FOG_M);
    const yTop = this.Y(vFar);
    const fade = g.createLinearGradient(0, yTop, 0, H);
    fade.addColorStop(0, 'rgba(160, 190, 225, 0)');
    fade.addColorStop(0.3, 'rgba(160, 190, 225, 0.035)');
    fade.addColorStop(1, 'rgba(160, 190, 225, 0.1)');
    g.strokeStyle = fade;
    const focal = FY / this.aspect; // the focal length in frame widths
    const gb = ((vb - 0.5) / FY) * COS + SIN; // per metre across at the canvas's foot
    const uAt = (x: number, gg: number) => 0.5 + (focal * x * gg) / CAM_H;
    const gTop = ((vFar - 0.5) / FY) * COS + SIN;
    const xL = ((((0 - this.ox) / this.sx) - 0.5) * CAM_H) / (focal * gb), xR = ((((W - this.ox) / this.sx) - 0.5) * CAM_H) / (focal * gb);
    g.beginPath();
    for (let i = Math.floor(xL / GRID_M) - 1; i <= Math.ceil(xR / GRID_M) + 1; i++) {
      const x = i * GRID_M;
      g.moveTo(this.X(uAt(x, gTop)), yTop);
      g.lineTo(this.X(uAt(x, gb)), H);
    }
    g.stroke();
  }

  /* ------------------------------------------------------------------ the floor */

  /** A gradient made once in unit space and kept: the transform at fill time places and sizes it,
   *  so a frame creates none (and parses no colours). */
  private grad(key: string, make: (g: CanvasRenderingContext2D) => CanvasGradient) {
    let g = this.grads.get(key);
    if (!g) { g = make(this.ctx); this.grads.set(key, g); }
    return g;
  }

  /** A pool of light in `colour`, w × h device px: its colour fading out to the edge, the contact
   *  shadow over its middle 36 %. Kept for the sizes in use (people mostly stay put). */
  private pool(colour: string, w: number, h: number) {
    const key = `${colour}|${w}|${h}`;
    let c = this.pools.get(key);
    if (c) { this.pools.delete(key); this.pools.set(key, c); return c; }
    c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (g) {
      g.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2);
      const pool = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      pool.addColorStop(0, rgba(colour, 0.36)); pool.addColorStop(0.5, rgba(colour, 0.11)); pool.addColorStop(1, rgba(colour, 0));
      g.fillStyle = pool;
      g.fillRect(-1, -1, 2, 2);
      const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 0.365);
      shadow.addColorStop(0, 'rgba(0, 0, 0, 0.6)'); shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = shadow;
      g.fillRect(-1, -1, 2, 2);
    }
    this.pools.set(key, c);
    if (this.pools.size > 40) this.pools.delete(this.pools.keys().next().value!);
    return c;
  }

  /** Back to plain canvas px after a transform that placed a gradient or flattened a ring. */
  private plain() { this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }

  /** A soft round spot on the floor: a unit gradient stretched to rx × (rx × flat) at (x, y). */
  private spot(x: number, y: number, rx: number, flat: number, alpha: number, fill: CanvasGradient) {
    if (alpha <= 0.004 || rx <= 0) return;
    const { ctx } = this, d = this.dpr;
    ctx.setTransform(d * rx, 0, 0, d * rx * flat, d * x, d * y);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
  }

  /** A ring on the floor, `width` px across at its front and back and wider at its sides, as a line
   *  painted on a floor seen at that angle is. */
  private ring(x: number, y: number, r: number, flat: number, width: number, colour: string, alpha: number) {
    if (alpha <= 0.004) return;
    const { ctx } = this, d = this.dpr;
    ctx.setTransform(d, 0, 0, d * flat, d * x, d * y);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width / flat;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  }

  /** Everything on the floor, under every body: pools of light with their contact shadows, the
   *  amber glow of a moment (added to the light: the only glow), the trail of whoever is walking,
   *  conversation arcs, posture rings, seat shadows and a moment's rings. */
  private floor(all: Shown[], src: LiveSource, now: number) {
    const { ctx } = this;
    // each person's pool of light in their posture colour with the contact shadow at its heart,
    // flattened to the floor's perspective at their feet: made at its size on screen and copied
    // pixel for pixel (a browser painting the canvas without a GPU pays for every scaled pixel)
    const d = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const s of all) {
      const a = s.fade * s.lit * s.ground;
      if (a <= 0.004) continue;
      // sizes in steps of 4 px, so someone walking reuses a pool for a while (a soft edge hides the step)
      const R = s.rx * 1.7 * d;
      const w = Math.max(4, Math.round(R / 2) * 4), h = Math.max(4, Math.round((R * s.flat) / 2) * 4);
      ctx.globalAlpha = a;
      ctx.drawImage(this.pool(s.colour, w, h), Math.round(s.fx * d - w / 2), Math.round(s.fy * d - h / 2));
    }
    this.plain();
    ctx.globalAlpha = 1;
    // the glow of a moment, added to the light: an amber band round the ring
    const glow = this.grad('glow', (g) => {
      const r = g.createRadialGradient(0, 0, 0.5625, 0, 0, 1);
      r.addColorStop(0, rgba(AMBER, 0)); r.addColorStop(0.42, rgba(AMBER, 0.5)); r.addColorStop(1, rgba(AMBER, 0));
      return r;
    });
    ctx.globalCompositeOperation = 'lighter';
    for (const s of all) {
      const m = this.moments.get(s.p.id);
      if (!m) continue;
      const k = this.momentLevel(m, now) * s.fade * s.lit * s.ground;
      const boost = this.reduceMotion ? 1 : 1 + 0.9 * clamp(1 - (now - m.at) / PULSE_MS, 0, 1);
      this.spot(s.fx, s.fy, s.rx * 1.6, s.flat, Math.min(0.5, 0.2 * boost * k) / 0.5, glow);
    }
    this.plain();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!this.reduceMotion) for (const s of all) this.trail(s, now);
    this.talk(all, src, now);
    const seat = this.grad('seat', (g) => {
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      r.addColorStop(0, 'rgba(150, 175, 205, 0.28)'); r.addColorStop(1, 'rgba(150, 175, 205, 0)');
      return r;
    });
    for (const s of all) {
      const a = s.fade * s.lit * s.ground;
      // the ring in the posture colour
      this.ring(s.fx, s.fy, s.rx * 0.8, s.flat, 2, s.colour, 0.95 * a);
      // seated: a soft seat shadow under the hips, so nobody sits on air. It is there only while
      // the thighs are level (knees about as high as the hips): someone rising leaves it behind
      const pts = s.pose.pts;
      const hips = pts && s.p.posture === 'sitting' ? meanOf(pts, 11, 12) : null;
      const drop = hips ? kneeDrop(pts!, this.aspect) : null;
      const seated = drop === null ? 0 : clamp((0.75 - drop) / 0.35, 0, 1);
      if (hips) this.spot(this.X(hips[0]), this.Y(hips[1]) + s.T * 0.2, s.T * 0.75, 0.32, a * seated, seat);
    }
    // a moment: two amber rings go out once, then one stays while it lasts
    for (const s of all) {
      const m = this.moments.get(s.p.id);
      if (!m) continue;
      const k = this.momentLevel(m, now) * s.fade * s.lit * s.ground;
      if (k <= 0.01) continue;
      const age = now - m.at;
      if (!this.reduceMotion) {
        for (let i = 0; i < 2; i++) {
          const q = (age - i * 230) / (PULSE_MS - 250);
          if (q >= 0 && q < 1) this.ring(s.fx, s.fy, s.rx * (0.85 + 1.2 * ease(q)), s.flat, 2.4 - q, AMBER, 0.9 * Math.pow(1 - q, 1.4) * s.fade * s.lit * s.ground);
        }
      }
      const steady = this.reduceMotion ? 1 : clamp((age - 150) / 300, 0, 1);
      this.ring(s.fx, s.fy, s.rx * 1.18, s.flat, 2.2, AMBER, 0.95 * steady * k);
    }
    this.plain();
    ctx.globalAlpha = 1;
  }

  /** How much of a moment shows: all of it while it lasts, then fading once it has ended. */
  private momentLevel(m: Moment, now: number) {
    if (m.end === Infinity) return 1;
    if (this.reduceMotion) return 0;
    return clamp(1 - (now - m.end) / MOMENT_OUT_MS, 0, 1);
  }

  /** Where someone walked over the last second and a half: a faint white line on the floor that
   *  fades out behind them, only while they walk. */
  private trail(s: Shown, now: number) {
    const h = this.past.get(s.p.id);
    if (!h || h.trail.length < 3) return;
    const out = (1 - clamp((now - h.walking) / 1000, 0, 1)) * s.fade * s.lit * s.ground;
    if (out <= 0.02) return;
    const { ctx } = this;
    const t0 = h.trail[0], t1 = h.trail[h.trail.length - 1];
    const x0 = this.X(t0.u), y0 = this.Y(t0.v), x1 = this.X(t1.u), y1 = this.Y(t1.v);
    if (Math.abs(x1 - x0) + Math.abs(y1 - y0) < 2) return;
    // older is fainter: from nothing at the tail to its full strength at the feet
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(232, 240, 248, 0)');
    g.addColorStop(1, `rgba(232, 240, 248, ${(0.32 * out).toFixed(3)})`);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let i = 1; i < h.trail.length; i++) ctx.lineTo(this.X(h.trail[i].u), this.Y(h.trail[i].v));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    ctx.stroke();
  }

  /** A conversation: a soft arc on the floor from one ring to the next, bowed out in front of the
   *  pair, dotted (the monitor infers it) with the dots drifting slowly from one to the other. */
  private talk(all: Shown[], src: LiveSource, now: number) {
    const { ctx } = this;
    const by = new Map<number, Shown>();
    for (const s of all) if (s.fade >= 1 && s.ground) by.set(s.p.id, s);
    const c = Math.cos(0.7), sn = Math.sin(0.7);
    for (const group of src.groups) {
      const members = group.map((id) => by.get(id)).filter((s): s is Shown => !!s).sort((a, b) => a.fx - b.fx);
      for (let i = 1; i < members.length; i++) {
        const a = members[i - 1], b = members[i];
        // from the front of one ring to the front of the other, in the floor's own perspective
        const ra = a.rx * 0.8, rb = b.rx * 0.8;
        const ax = a.fx + ra * c, ay = a.fy + ra * sn * a.flat;
        const bx = b.fx - rb * c, by2 = b.fy + rb * sn * b.flat;
        const flat = (a.flat + b.flat) / 2;
        const bow = (Math.abs(bx - ax) * 0.42 + (ra + rb) * 0.2) * flat;
        const mx = (ax + bx) / 2, my = (ay + by2) / 2 + 2 * bow;
        const lit = Math.max(a.lit, b.lit);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by2);
        ctx.strokeStyle = rgba(TALK, 0.07 * lit);
        ctx.lineWidth = Math.max(4, (ra + rb) * 0.14);
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.setLineDash([2.5, 5]);
        ctx.lineDashOffset = this.reduceMotion ? 0 : -(now / 140) % 7.5;
        ctx.strokeStyle = rgba(TALK, 0.7 * lit);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  /* ------------------------------------------------------------------ the bodies */

  private body(s: Shown) {
    const { ctx } = this;
    if (s.fade <= 0) return;
    ctx.globalAlpha = s.fade;
    if (s.pose.pts) this.figure(s.pose.pts, s.T, s.lit);
    else {
      // a box without body points: the tracker's corners, faint, and nothing made up inside them
      this.brackets(s.x1, s.y1, s.x2, s.y2, '#dfe7f1', 0, 1.25, 0.45 * s.lit);
    }
    ctx.globalAlpha = 1;
  }

  /** The figure's points in px, with each point's visibility. */
  private toPx(pts: Float64Array) {
    const P = this.P;
    for (let i = 0; i < 17; i++) {
      P[i * 3] = this.X(pts[i * 3]);
      P[i * 3 + 1] = this.Y(pts[i * 3 + 1]);
      P[i * 3 + 2] = vis(pts[i * 3 + 2]);
    }
    return P;
  }

  /**
   * One figure: its silhouette edge once round everything, then the limbs behind the body (the
   * far side of someone seen side-on drawn a little darker), the torso, neck and head, then the
   * near limbs with an edge along their long sides so they separate from the body they cross, and
   * a small mark on the head towards the nose. `lit` sinks the whole figure towards the room.
   */
  private figure(pts: Float64Array, T: number, lit: number) {
    const { ctx } = this;
    const P = this.toPx(pts);
    const alpha = ctx.globalAlpha;
    const side = facing(P, T);
    // front on (the face seen): every limb in front of the body; back on: every limb behind it
    const faceSeen = P[2] > 0 || (P[5] > 0 && P[8] > 0);
    const caps = this.capsules(P, T, side, faceSeen);
    const torso = torsoShape(P, T);
    const head = this.headOf(pts, T);
    const neck = head ? meanOf(pts, 5, 6) : null;
    const nx0 = neck ? this.X(neck[0]) : 0, ny0 = neck ? this.Y(neck[1]) : 0;
    const neckEnd = head && neck ? [nx0 + (head[0] - nx0) * 0.62, ny0 + (head[1] - ny0) * 0.62] : null;

    // the silhouette: one dark edge round the whole figure, as one fill of its outline grown by
    // EDGE_W (every part wound the same way, so the fill covers their union once)
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const c of caps) if (c.k >= 0.5) capsulePath(ctx, c.ax, c.ay, c.bx, c.by, c.ra + EDGE_W, c.rb + EDGE_W);
    if (neckEnd) capsulePath(ctx, nx0, ny0, neckEnd[0], neckEnd[1], T * 0.085 + EDGE_W, T * 0.08 + EDGE_W);
    if (head) { ctx.moveTo(head[0] + head[2] + EDGE_W, head[1]); ctx.arc(head[0], head[1], head[2] + EDGE_W, 0, TAU); }
    if (torso) roundedPath(ctx, torso.q, torso.wide / 2 + EDGE_W);
    ctx.fillStyle = EDGE;
    ctx.fill();
    const paper = shades(PAPER, lit, 0);
    const limb = this.limbShade(PAPER, lit, 0), farLimb = this.limbShade(PAPER_FAR, lit, 1);
    // behind the body
    for (const c of caps) if (c.behind) this.capsule(c, c.far ? farLimb : limb, alpha, false);
    if (torso) {
      ctx.beginPath();
      roundedPath(ctx, torso.q, torso.wide / 2);
      const g = ctx.createLinearGradient(torso.cx - T * 0.5, torso.top - T * 0.12, torso.cx + T * 0.4, torso.bottom);
      g.addColorStop(0, paper[0]); g.addColorStop(0.55, paper[1]); g.addColorStop(1, paper[2]);
      ctx.fillStyle = g;
      ctx.globalAlpha = alpha * torso.k;
      ctx.fill();
      ctx.globalAlpha = alpha;
    } else {
      // part of the torso hidden (a desk, another person, the frame's edge): one side of it, shoulder
      // to hip, where that is seen; else a bar across the shoulders
      const side5 = Math.min(P[17], P[35]), side6 = Math.min(P[20], P[38]);
      const [i, j, k] = side5 >= side6 ? [5, 11, side5] : [6, 12, side6];
      if (k > 0) this.capsule({ ax: P[i * 3], ay: P[i * 3 + 1], bx: P[j * 3], by: P[j * 3 + 1], ra: T * 0.17, rb: T * 0.15, k, behind: true, far: false }, limb, alpha, false);
      else if (P[17] > 0 && P[20] > 0) this.capsule({ ax: P[15], ay: P[16], bx: P[18], by: P[19], ra: T * 0.13, rb: T * 0.13, k: Math.min(P[17], P[20]), behind: true, far: false }, limb, alpha, false);
    }
    if (neckEnd) this.capsule({ ax: nx0, ay: ny0, bx: neckEnd[0], by: neckEnd[1], ra: T * 0.085, rb: T * 0.08, k: 1, behind: true, far: false }, limb, alpha, false);
    if (head) {
      // a sphere: the unit gradient, lit from above left, placed on the head at fill time
      const [hx, hy, r] = head;
      const q = Math.round(clamp(lit, 0, 1) * 40);
      ctx.beginPath(); ctx.arc(hx, hy, r, 0, TAU);
      ctx.setTransform(this.dpr * r, 0, 0, this.dpr * r, this.dpr * hx, this.dpr * hy);
      ctx.fillStyle = this.grad(`head${q}`, (g) => {
        const sh = shades(PAPER, q / 40, 0);
        const rg = g.createRadialGradient(-0.35, -0.4, 0.1, 0, 0, 1);
        rg.addColorStop(0, sh[0]); rg.addColorStop(0.6, sh[1]); rg.addColorStop(1, sh[2]);
        return rg;
      });
      ctx.fill();
      this.plain();
    }
    // in front of the body
    for (const c of caps) if (!c.behind) this.capsule(c, limb, alpha, true);
    // which way the head faces: a small mark towards the nose
    if (head && P[2] > 0) {
      const [hx, hy, r] = head;
      const dx = (P[0] - hx) / r, dy = (P[1] - hy) / r, d = Math.hypot(dx, dy);
      const k = d > 1 ? 1 / d : 1;
      ctx.globalAlpha = alpha * P[2];
      ctx.fillStyle = EDGE;
      ctx.beginPath(); ctx.arc(hx + dx * k * r * 0.62, hy + dy * k * r * 0.28, r * 0.15, 0, TAU); ctx.fill();
      ctx.globalAlpha = alpha;
    }
  }

  /** The limbs seen, as capsules in px, each marked behind or in front of the body. */
  private capsules(P: Float64Array, T: number, side: number, faceSeen: boolean) {
    const out: Cap[] = [];
    for (const [i0, i1, wa, wb] of LIMBS) {
      const k = Math.min(P[i0 * 3 + 2], P[i1 * 3 + 2]);
      if (k <= 0) continue;
      // seen side-on, the far side is the one away from the way they face: facing right, their left
      const far = side !== 0 && isLeft(i0) === side > 0;
      out.push({ ax: P[i0 * 3], ay: P[i0 * 3 + 1], bx: P[i1 * 3], by: P[i1 * 3 + 1], ra: T * wa * 0.5, rb: T * wb * 0.5, k, far, behind: far || (side === 0 && !faceSeen), joint: i0 === 7 || i0 === 8 || i0 === 13 || i0 === 14 });
    }
    return out;
  }

  /** The shading across a limb, made once per light level: a unit gradient from the lit side
   *  (y = -1) to the shaded side (y = 1), placed on each limb by the transform at fill time. */
  private limbShade(base: Shades, lit: number, set: number) {
    const q = Math.round(clamp(lit, 0, 1) * 40);
    return this.grad(`limb${set}|${q}`, (g) => {
      const sh = shades(base, q / 40, set);
      const lg = g.createLinearGradient(0, -1, 0, 1);
      lg.addColorStop(0, sh[0]); lg.addColorStop(0.5, sh[1]); lg.addColorStop(1, sh[2]);
      return lg;
    });
  }

  /** One limb, shaded across its width as a cylinder lit from above left. */
  private capsule(c: Cap, shade: CanvasGradient, alpha: number, near: boolean) {
    const { ctx } = this, d = this.dpr;
    const dx = c.bx - c.ax, dy = c.by - c.ay, len = Math.hypot(dx, dy);
    const ux = len > 1e-3 ? dx / len : 1, uy = len > 1e-3 ? dy / len : 0;
    // the normal towards the light (above left), whichever way the bone runs
    let nx = -uy, ny = ux;
    if (nx + ny * 0.6 > 0) { nx = -nx; ny = -ny; }
    const r = Math.max(0.5, (c.ra + c.rb) / 2);
    ctx.globalAlpha = alpha * c.k;
    ctx.beginPath();
    capsulePath(ctx, c.ax, c.ay, c.bx, c.by, c.ra, c.rb);
    // the unit gradient's y runs from the lit side (m + n r) to the shaded side (m - n r)
    ctx.setTransform(d * ux, d * uy, -d * nx * r, -d * ny * r, d * (c.ax + c.bx) / 2, d * (c.ay + c.by) / 2);
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (c.joint && len > 2) {
      // an elbow or a knee: a fine seam where this limb meets the one above it, as a jointed
      // mannequin has (the half of the joint that faces the upper limb)
      const a = Math.atan2(-uy, -ux);
      ctx.globalAlpha = alpha * c.k * 0.55;
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(c.ax, c.ay, c.ra * 0.96, a - 1.25, a + 1.25); ctx.stroke();
      ctx.globalAlpha = alpha * c.k;
    }
    if (near && len > 2) {
      // the long sides only, so the limb separates from the body it crosses
      const px = -uy, py = ux;
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(c.ax + px * c.ra, c.ay + py * c.ra); ctx.lineTo(c.bx + px * c.rb, c.by + py * c.rb);
      ctx.moveTo(c.ax - px * c.ra, c.ay - py * c.ra); ctx.lineTo(c.bx - px * c.rb, c.by - py * c.rb);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;
  }

  /** Onion skins while someone sits down or stands up: three faint white copies 120 ms apart. */
  private echoes(s: Shown, now: number) {
    const h = this.past.get(s.p.id);
    if (!h || now > h.moving || h.frames.length < 3) return;
    const k = clamp((h.moving - now) / 260, 0, 1) * s.fade * s.lit;
    const { ctx } = this;
    for (const [lag, strength] of ECHOES) {
      const target = now - lag;
      let best = h.frames[0];
      for (const f of h.frames) if (Math.abs(f.t - target) < Math.abs(best.t - target)) best = f;
      if (!best.pose.pts || Math.abs(best.t - target) > 70) continue;
      ctx.fillStyle = `rgba(236, 242, 249, ${(strength * k).toFixed(3)})`;
      ctx.beginPath();
      this.silhouette(best.pose.pts, s.T);
      ctx.fill();
    }
  }

  /** A figure's outline as one path (every part wound the same way, so a single fill covers the
   *  union once): for the faint ghosts of the onion skins. */
  private silhouette(pts: Float64Array, T: number) {
    const { ctx } = this;
    const P = this.toPx(pts);
    for (const [i0, i1, wa, wb] of LIMBS) {
      if (P[i0 * 3 + 2] < 0.5 || P[i1 * 3 + 2] < 0.5) continue;
      capsulePath(ctx, P[i0 * 3], P[i0 * 3 + 1], P[i1 * 3], P[i1 * 3 + 1], T * wa * 0.5, T * wb * 0.5);
    }
    const torso = torsoShape(P, T);
    if (torso) roundedPath(ctx, torso.q, torso.wide / 2);
    const head = this.headOf(pts, T);
    if (head) { ctx.moveTo(head[0] + head[2], head[1]); ctx.arc(head[0], head[1], head[2], 0, TAU); }
  }

  /** The tracker's marks on a person: the hovered person's corners, the search brackets of someone
   *  not confirmed yet, and the four corners locking on when they are. */
  private marks(s: Shown, now: number) {
    const { p, colour, x1, y1, x2, y2 } = s;
    if (this.hover === p.id) this.brackets(x1, y1, x2, y2, colour, 0, 2.25, s.fade * s.lit);
    if (!p.confirmed) this.brackets(x1, y1, x2, y2, NEUTRAL, 7, 1.25, 0.9 * s.fade, true);
    else if (!this.reduceMotion) {
      const lock = this.lockOf(p.id, now);
      if (lock >= 0 && lock < 1) {
        const k = clamp(lock, 0, 1);
        const fade = k < 0.62 ? 1 : 1 - (k - 0.62) / 0.38;
        this.brackets(x1, y1, x2, y2, colour, (1 - expo(k / 0.62)) * 22 + 3, 2, fade * s.fade);
      }
    }
  }

  private lockOf(id: number, now: number) {
    if (this.reduceMotion) return 1;
    const at = this.locks.get(id);
    return at === undefined ? 1 : (now - at) / LOCK_MS;
  }

  /** Four corner brackets around a box, `out` px outside it. */
  private brackets(x1: number, y1: number, x2: number, y2: number, colour: string, out: number, width: number, alpha: number, dashed = false) {
    if (alpha <= 0) return;
    const { ctx } = this;
    const c = clamp(Math.min(x2 - x1, y2 - y1) * 0.18, 7, 20);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dashed) ctx.setLineDash([2, 4]);
    ctx.beginPath();
    const a = x1 - out, b = y1 - out, cc = x2 + out, dd = y2 + out;
    for (const [x, y, dx, dy] of [[a, b, 1, 1], [cc, b, -1, 1], [a, dd, 1, -1], [cc, dd, -1, -1]]) {
      ctx.moveTo(x, y + dy * c); ctx.lineTo(x, y); ctx.lineTo(x + dx * c, y);
    }
    ctx.stroke();
    if (dashed) ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ the words */

  private measure(font: string, text: string) {
    const key = `${font}|${text}`;
    let w = this.widths.get(key);
    if (w === undefined) {
      this.ctx.font = font;
      w = this.ctx.measureText(text).width;
      this.widths.set(key, w);
    }
    return w;
  }

  /** A sit down or stand up just now: a short chip beside the person, at the floor's height
   *  ("P2 stood up"), right of the amber ring or else left of it. */
  private momentChip(s: Shown, now: number, placed: Rect[]) {
    const m = this.moments.get(s.p.id);
    if (!m) return;
    const inK = this.reduceMotion ? 1 : clamp((now - m.at) / CHIP_IN_MS, 0, 1);
    const end = Math.min(m.end, m.taken);
    const outK = end === Infinity ? 1 : this.reduceMotion ? 0 : clamp(1 - (now - end) / (m.taken <= m.end ? CHIP_OUT_MS : MOMENT_OUT_MS), 0, 1);
    const k = Math.min(inK, outK) * s.fade;
    if (k <= 0) return;
    const { ctx } = this;
    const W = this.width, H = this.height;
    const tiny = W < 480;
    const text = `P${s.p.id} ${m.label === 'sit down' ? 'sat down' : 'stood up'}`;
    const font = `700 ${tiny ? 11.5 : 13}px ${SANS}`;
    const h = tiny ? 22 : 26, w = (tiny ? 26 : 30) + this.measure(font, text);
    const reach = s.rx * 1.18 + (tiny ? 6 : 10);
    const tries: [number, number][] = [
      [s.fx + reach, s.fy - h / 2],
      [s.fx - reach - w, s.fy - h / 2],
      [s.fx - w / 2, s.fy + s.rx * 1.18 * s.flat + 6],
      [s.fx - w / 2, s.fy - s.rx * 1.18 * s.flat - h - 6],
    ];
    const band = this.band();
    const inside = ([x, y]: [number, number]) => x >= 6 && x + w <= W - 6 && y >= band && y + h <= H - 4;
    const free = (t: [number, number]) => inside(t) && !placed.some((r) => overlaps(r, { x: t[0], y: t[1], w, h }));
    const pick = tries.find(free) ?? tries.find(inside) ?? [clamp(tries[0][0], 6, W - w - 6), clamp(tries[0][1], band, H - h - 4)];
    const [x, y] = pick;
    placed.push({ x, y, w, h });
    const cx = x + w / 2, cy = y + h / 2;
    const pop = this.reduceMotion ? 1 : 0.86 + 0.14 * ease(inK);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
    ctx.globalAlpha = k * s.lit;
    roundRect(ctx, -w / 2, -h / 2, w, h, h / 2);
    ctx.fillStyle = 'rgba(8, 16, 26, 0.92)';
    ctx.fill();
    ctx.strokeStyle = rgba(AMBER, 0.85);
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(-w / 2 + (tiny ? 11 : 13), 0, tiny ? 3.5 : 4.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f6f8fb';
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, -w / 2 + (tiny ? 20 : 23), 0.5);
    ctx.restore();
    if (end === Infinity) this.chips.push({ id: s.p.id, text, x: cx, y: cy, w, h, at: m.at });
  }

  /** The label above the head: "P3  Sitting · at a computer", in the monitor's own words, on a
   *  dark chip with the posture's dot and a leader line down to the head. It snaps on when the
   *  corners lock. A phone-sized stage keeps only the id and the dot. */
  private chip(s: Shown, now: number, placed: Rect[]) {
    const { p } = s;
    const lock = this.lockOf(p.id, now);
    const shown = this.reduceMotion || !p.confirmed ? 1 : clamp((lock - 0.38) / 0.2, 0, 1);
    const alpha = s.fade * shown * s.lit * (p.confirmed ? 1 : 0.85);
    if (alpha <= 0.01) return;
    const { ctx } = this;
    const W = this.width, H = this.height;
    const tiny = W < 480, small = W < 560;
    const id = `P${p.id}`;
    let words = '';
    if (!tiny) {
      words = p.confirmed ? (p.posture ? label(p.posture) : 'Unclear') : 'arriving';
      if (p.confirmed && !small && p.activity) words += ` · ${own(ACTIVITY_WORD, p.activity) ?? p.activity}`;
    }
    const size = tiny ? 11.5 : 12.5;
    const idFont = `800 ${size}px ${SANS}`, wordFont = `600 ${size}px ${SANS}`;
    const idW = this.measure(idFont, id), wordsW = words ? this.measure(wordFont, words) : 0;
    const h = tiny ? 20 : 24, pad = tiny ? 8 : 10, dot = tiny ? 3 : 3.6, gap = 6;
    const w = pad + dot * 2 + gap + idW + (words ? gap + 1 + wordsW : 0) + pad + 1;
    const hx = s.head ? s.head[0] : (s.x1 + s.x2) / 2;
    // a 3D person's head (with its hair) reaches a little above the points' head
    const top = s.head ? s.head[1] - s.head[2] * (this.external ? 1.9 : 1) : s.y1;
    const band = this.band();
    const x0 = clamp(hx - w / 2, 6, W - w - 6);
    const y0 = Math.max(band, top - (tiny ? 12 : 18) - h);
    // above the head first, then a little to either side, then higher, then under the feet where the
    // stage has room for it, then further to the side; each try inside the stage. First choice: a
    // spot that also keeps clear of everyone else's body; if the stage is too crowded, clear of
    // labels and faces will do
    const free = ([cx, cy]: [number, number]) => cx >= 6 && cx + w <= W - 6 && cy >= band
      && cy + h <= H - 4 && !placed.some((r) => overlaps(r, { x: cx, y: cy, w, h }));
    const others = [...this.bodies].filter(([pid]) => pid !== p.id).map(([, r]) => r);
    const roomy = (t: [number, number]) => free(t) && !others.some((r) => overlaps(r, { x: t[0], y: t[1], w, h }));
    const tries: [number, number][] = [[x0, y0], [x0 - 0.6 * w, y0], [x0 + 0.6 * w, y0]];
    for (let i = 1; i <= 3; i++) tries.push([x0, y0 - i * (h + 6)]);
    for (let i = 0; i < 3; i++) tries.push([x0, s.fy + s.rx * 0.8 * s.flat + 10 + i * (h + 6)]);
    for (const k of [1, 1.5]) tries.push([x0 - k * w, y0], [x0 + k * w, y0]);
    const [x, y] = tries.find(roomy) ?? tries.find(free) ?? [x0, Math.min(H - h - 4, y0)];
    placed.push({ x, y, w, h });
    ctx.globalAlpha = alpha;
    // the leader line, from the chip's nearest edge to just above the head (or below the feet)
    const below = y > top;
    const lx = clamp(hx, x + h / 2, x + w - h / 2), ly = below ? y : y + h;
    const tx = hx, ty = below ? s.fy + s.rx * 0.8 * s.flat + 2 : top - 3;
    if (Math.abs(ty - ly) > 3 || Math.abs(tx - lx) > 3) {
      ctx.strokeStyle = CHIP_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(tx, ty); ctx.stroke();
    }
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = CHIP_BG;
    ctx.fill();
    ctx.strokeStyle = p.confirmed ? CHIP_LINE : 'rgba(184, 194, 206, 0.5)';
    ctx.lineWidth = 1;
    if (!p.confirmed) ctx.setLineDash([2, 3]);
    ctx.stroke();
    if (!p.confirmed) ctx.setLineDash([]);
    ctx.fillStyle = p.confirmed ? s.colour : NEUTRAL;
    ctx.beginPath(); ctx.arc(x + pad + dot, y + h / 2, dot, 0, TAU); ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = CHIP_TEXT;
    ctx.font = idFont;
    const tx0 = x + pad + dot * 2 + gap;
    ctx.fillText(id, tx0, y + h / 2 + 0.5);
    if (words) {
      ctx.fillStyle = p.confirmed ? CHIP_WORDS : '#a9bccd';
      ctx.font = wordFont;
      ctx.fillText(words, tx0 + idW + gap + 1, y + h / 2 + 0.5);
    }
    ctx.globalAlpha = 1;
  }

  /** The strip along the top that the camera's name and the count keep (labels stay under it). */
  private band() { return this.frame.y + (this.height < 300 ? 30 : 40); }

  /** The camera's name top left and the count top right, so a screenshot explains itself. The count
   *  is the confirmed people of this very snapshot: the same number the page shows beside it. */
  private corners(src: LiveSource, catching: boolean) {
    const { ctx } = this;
    const f = this.frame;
    const y = f.y + (this.height < 300 ? 17 : 26);
    // a little shade under the two lines, so they read over a figure
    const shade = ctx.createLinearGradient(0, f.y, 0, f.y + 52);
    shade.addColorStop(0, 'rgba(5, 9, 15, 0.55)');
    shade.addColorStop(1, 'rgba(5, 9, 15, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(f.x, f.y, f.w, 52);
    ctx.textBaseline = 'middle';
    if (f.w >= 520) {
      ctx.font = `500 11.5px ${MONO}`;
      ctx.fillStyle = 'rgba(214, 226, 238, 0.72)';
      ctx.textAlign = 'left';
      ctx.fillText(src.source, f.x + 20, y);
    }
    const confirmed = src.people.filter((p) => p.confirmed).length;
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(catching ? 'Catching up…' : `${confirmed} in view`, f.x + f.w - 20, y);
    ctx.textAlign = 'left';
  }
}

/* ------------------------------------------------------------------ geometry */

interface Cap { ax: number; ay: number; bx: number; by: number; ra: number; rb: number; k: number; far: boolean; behind: boolean; joint?: boolean }

const RAW = new Float64Array(38);

function mix(a: Drawn, b: Drawn, k: number): Drawn {
  if (k >= 1) return b;
  const box = a.box.map((v, i) => lerp(v, b.box[i], k)) as Box;
  if (!a.points || !b.points) return { box, points: b.points };
  return { box, points: b.points.map((p, i) => [lerp(a.points![i][0], p[0], k), lerp(a.points![i][1], p[1], k), p[2]] as Point) };
}

/** The part of the frame to show: the source's view if it is sound, else the whole frame. */
function viewOf(src: LiveSource | null): [number, number, number, number] {
  const v = src?.view;
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return [0, 0, 1, 1];
  const [u0, v0, u1, v1] = v;
  return u1 - u0 >= 0.05 && v1 - v0 >= 0.05 ? [u0, v0, u1, v1] : [0, 0, 1, 1];
}

/** How flat a circle on the floor looks at frame row v: the sine of the angle the camera looks
 *  down at it (the drawn floor's camera). */
function flatAt(v: number) {
  return clamp(Math.sin(Math.atan((v - 0.5) / FY) + TILT), 0.12, 0.62);
}

/** The mean of two points (frame fractions) where both are seen, or the one seen. */
function meanOf(pts: Float64Array, i: number, j: number): [number, number] | null {
  const a = pts[i * 3 + 2] >= SEEN, b = pts[j * 3 + 2] >= SEEN;
  if (a && b) return [(pts[i * 3] + pts[j * 3]) / 2, (pts[i * 3 + 1] + pts[j * 3 + 1]) / 2];
  if (a) return [pts[i * 3], pts[i * 3 + 1]];
  if (b) return [pts[j * 3], pts[j * 3 + 1]];
  return null;
}

/** The torso's length in frame heights (shoulders' middle to hips' middle, or one side's). */
function torsoOf(pts: Float64Array, A: number): number | null {
  const ok = (i: number) => pts[i * 3 + 2] >= SEEN;
  const len = (ax: number, ay: number, bx: number, by: number) => Math.hypot((ax - bx) * A, ay - by);
  if (ok(5) && ok(6) && ok(11) && ok(12)) {
    return len((pts[15] + pts[18]) / 2, (pts[16] + pts[19]) / 2, (pts[33] + pts[36]) / 2, (pts[34] + pts[37]) / 2);
  }
  if (ok(5) && ok(11)) return len(pts[15], pts[16], pts[33], pts[34]);
  if (ok(6) && ok(12)) return len(pts[18], pts[19], pts[36], pts[37]);
  return null;
}

/** A torso guessed from the box alone, about a third of a person's height. */
const boxTorso = (b: Box) => Math.max(0.01, (b[3] - b[1]) / 3.2);

/** The torso as drawn (px): shoulders, a waist, the hips pulled in a little (the hip points sit at
 *  the joints, inside the body's outline); then rounded by a stroke `wide` across. */
function torsoShape(P: Float64Array, T: number) {
  const k = Math.min(P[17], P[20], P[35], P[38]);
  if (k <= 0) return null;
  const s5x = P[15], s5y = P[16], s6x = P[18], s6y = P[19];
  const h11x = P[33], h11y = P[34], h12x = P[36], h12y = P[37];
  const hx = (h11x + h12x) / 2, hy = (h11y + h12y) / 2, sx = (s5x + s6x) / 2, sy = (s5y + s6y) / 2;
  const pull = 0.72;
  const H11: [number, number] = [hx + (h11x - hx) * pull, hy + (h11y - hy) * pull];
  const H12: [number, number] = [hx + (h12x - hx) * pull, hy + (h12y - hy) * pull];
  const waist = (px: number, py: number, qx: number, qy: number): [number, number] => {
    const wx = px + (qx - px) * 0.58, wy = py + (qy - py) * 0.58;
    const cx = sx + (hx - sx) * 0.58, cy = sy + (hy - sy) * 0.58;
    return [cx + (wx - cx) * 0.78, cy + (wy - cy) * 0.78];
  };
  const q: [number, number][] = [[s5x, s5y], [s6x, s6y], waist(s6x, s6y, H12[0], H12[1]), H12, H11, waist(s5x, s5y, H11[0], H11[1])];
  return { q, wide: T * 0.2, k, cx: (sx + hx) / 2, cy: (sy + hy) / 2, top: Math.min(s5y, s6y), bottom: Math.max(H11[1], H12[1]) };
}

/**
 * Which way someone faces on screen, from the points alone (so it works for a real camera too):
 * the nose's offset from the shoulders' middle, +1 well to the right, -1 to the left, 0 when they
 * face the camera, have their back to it, or the nose is not seen.
 */
function facing(P: Float64Array, T: number): number {
  if (P[2] <= 0 || P[17] <= 0 || P[20] <= 0) return 0;
  const mid = (P[15] + P[18]) / 2;
  const span = Math.abs(P[15] - P[18]);
  const off = (P[0] - mid) / Math.max(T * 0.14, span * 0.5);
  // a wide pair of shoulders means front or back on, whatever the nose does
  const side = clamp(off, -1, 1) * clamp(1.6 - span / Math.max(1, T * 0.5), 0, 1);
  return Math.abs(side) < 0.25 ? 0 : side;
}

/** How far the knees sit below the hips, in torso lengths (the monitor's own posture measure). */
function kneeDrop(pts: Float64Array, A: number): number | null {
  const hips = meanOf(pts, 11, 12), knees = meanOf(pts, 13, 14), shoulders = meanOf(pts, 5, 6);
  if (!hips || !knees || !shoulders) return null;
  const torso = Math.hypot((shoulders[0] - hips[0]) * A, shoulders[1] - hips[1]);
  return torso > 0.01 ? (knees[1] - hips[1]) / torso : null;
}

/** A tapered capsule as one contour, wound clockwise on screen: along one side, round the far end,
 *  back along the other side, round the near end. Every part of a figure is wound the same way, so
 *  one fill covers a union of parts once (no holes, no doubled alpha). */
function capsulePath(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, ra: number, rb: number) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  if (len < 1e-3) { const r = Math.max(ra, rb); ctx.moveTo(ax + r, ay); ctx.arc(ax, ay, r, 0, TAU); return; }
  const a = Math.atan2(dy, dx), q = Math.PI / 2;
  ctx.moveTo(ax + ra * Math.cos(a - q), ay + ra * Math.sin(a - q));
  ctx.arc(bx, by, rb, a - q, a + q);
  ctx.arc(ax, ay, ra, a + q, a + 3 * q);
  ctx.closePath();
}

/** A polygon grown by r with rounded corners (what stroking it 2r wide with round joins and then
 *  filling would cover), as one clockwise contour. */
function roundedPath(ctx: CanvasRenderingContext2D, q: [number, number][], r: number) {
  let area = 0;
  for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const pts = area >= 0 ? q : [...q].reverse();
  const n = pts.length;
  // each edge's outward normal (for a clockwise polygon on screen: the edge turned to its left)
  const nx: number[] = [], ny: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    nx.push((b[1] - a[1]) / d); ny.push(-(b[0] - a[0]) / d);
  }
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i], j = (i + n - 1) % n;
    // a corner turning outwards gets its arc; one turning inwards (the waist) is simply cut
    const turn = nx[j] * ny[i] - ny[j] * nx[i];
    if (i === 0) ctx.moveTo(px + nx[j] * r, py + ny[j] * r); else ctx.lineTo(px + nx[j] * r, py + ny[j] * r);
    if (turn > 0) ctx.arc(px, py, r, Math.atan2(ny[j], nx[j]), Math.atan2(ny[i], nx[i]));
    else ctx.lineTo(px + nx[i] * r, py + ny[i] * r);
  }
  ctx.closePath();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* ------------------------------------------------------------------ colour */

const rgbOf = new Map<string, string>();
function rgba(hex: string, a: number) {
  let rgb = rgbOf.get(hex);
  if (!rgb) {
    const n = parseInt(hex.slice(1), 16);
    rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    rgbOf.set(hex, rgb);
  }
  return `rgba(${rgb}, ${Math.round(clamp(a, 0, 1) * 1000) / 1000})`;
}

/** The body's shades sunk towards the room's navy by `lit` (1: as they are), cached by step. */
const shadeCache = new Map<number, Shades>();
function shades(base: Shades, lit: number, key: number): Shades {
  const q = Math.round(clamp(lit, 0, 1) * 40);
  const id = key * 64 + q;
  let s = shadeCache.get(id);
  if (!s) {
    const k = q / 40;
    s = base.map((hex) => {
      const n = parseInt(hex.slice(1), 16);
      const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(ROOM[i] + (v - ROOM[i]) * k));
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
    }) as unknown as Shades;
    shadeCache.set(id, s);
  }
  return s;
}

/** A light film grain: a small tile of noise, made once. */
let noiseTile: HTMLCanvasElement | null | undefined;
function grain(): HTMLCanvasElement | null {
  if (noiseTile !== undefined) return noiseTile;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return (noiseTile = null);
  const img = g.createImageData(128, 128);
  let s = 1234567;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const v = (s >> 16) & 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (noiseTile = c);
}
