/**
 * The live stage: what the monitor sees right now, drawn as stick figures on a drawn floor.
 *
 * Every mark comes from /api/live (office/live.py): the 17 body points per person, the
 * tracker's box, posture, activity, conversation partners and the objects the activity rules
 * use. No image is drawn because none is sent: this is the privacy promise made visible, in the
 * register of space-intelligence products (stick figures, a drawn floor), not of camera walls.
 *
 * The camera's frame keeps its own shape inside the canvas (fractions of the frame are mapped
 * into a fitted rectangle, never stretched), and the drawn floor runs past it to the canvas edges.
 * Figures are drawn like a pen would: limbs as tapered strokes in the posture colour whose weight
 * follows the figure's size on screen (nearer is heavier), a soft filled torso, a head with a rim,
 * a thin light line for the bones. People the monitor has not confirmed are drawn faint inside
 * open search brackets and are not counted; when it confirms them, four corners close in and lock
 * on, and their label snaps on. Between two snapshots (about half a second apart) the figures
 * glide; a sit down or stand up sends one amber ring out from the hips (amber is the moment
 * colour, used for nothing else). Under reduced motion all of that becomes a plain jump.
 *
 * Every label (people, objects, the conversation mark) is placed in one pass that keeps them clear
 * of each other; a label pushed away from its person gets a thin leader line back to the head.
 * Colour carries posture only; activity, conversation and moments are words and shapes.
 */
import { label } from '../lib/events';
import type { Box, LivePerson, LiveSource, Point } from '../lib/live';

const POSTURE_COLOUR: Record<string, string> = { sitting: '#2a78d6', standing: '#1baf7a', walking: '#eb6834' };
const NEUTRAL = '#8fa6ba';
const ACCENT = '#9cc9ec';
const AMBER = '#f59e0b';
const INK = '#0a1622';
const INK0 = '#05090f';
const BONE = '#eef4f8';
const MONO = '"Fira Code Variable", "Fira Code", ui-monospace, monospace';
const SANS = '"Manrope Variable", "Manrope", system-ui, sans-serif';
const BONES: [number, number][] = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];
/** the tapered limbs: [from, to, share of the limb weight] */
const LIMBS: [number, number, number][] = [
  [5, 7, 0.72], [7, 9, 0.56], [6, 8, 0.72], [8, 10, 0.56], [11, 13, 0.9], [13, 15, 0.68], [12, 14, 0.9], [14, 16, 0.68],
];
const SEEN = 0.4;
const FADE_MS = 300;
const RING_MS = 900;
const LOCK_MS = 760;
/** the page's own load intro takes the first moment; the first lock-on waits for it */
const INTRO_MS = 420;
const ACTIVITY_WORD: Record<string, string> = { working: 'at a computer', using_phone: 'on the phone', on_call: 'on a call' };
/** COCO's object names in plain words */
const THING_WORD: Record<string, string> = { 'cell phone': 'phone', tv: 'screen', laptop: 'laptop', keyboard: 'keyboard', mouse: 'mouse', cup: 'cup', hand: 'hand' };

interface Drawn { box: Box; points: Point[] | null }
interface Chip { p: LivePerson; colour: string; x1: number; y1: number; x2: number; y2: number; hx: number; hy: number; alpha: number; lock: number }
interface Rect { x: number; y: number; w: number; h: number }
interface Frame { x: number; y: number; w: number; h: number }
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 3 && b.y < a.y + a.h + 3;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => 1 - Math.pow(1 - k, 3);
const expo = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const shortDur = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
const own = <T>(table: Record<string, T>, key: string) => (Object.hasOwn(table, key) ? table[key] : undefined);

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
  private ghosts = new Map<number, { d: Drawn; p: LivePerson; at: number }>();
  /** when each id's current sit down / stand up was first seen: one ring per moment */
  private rings = new Map<number, { label: string; at: number }>();
  /** each person's body on the stage this frame, in px, so labels can keep clear of it */
  private bodies = new Map<number, Rect>();
  /** when the corners lock onto each confirmed id (its label snaps on then) */
  private locks = new Map<number, number>();
  private arrived = 0;
  private glide = 500;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private frame: Frame = { x: 0, y: 0, w: 0, h: 0 };
  /** when the view itself first locked on (the frame's corners close in once) */
  private opened = -1;
  /** the person under the pointer (or the list row under it): only they get a box */
  hover: number | null = null;
  reduceMotion = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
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
        const a = this.from.get(p.id), b = this.to.get(p.id);
        if (b) this.ghosts.set(p.id, { d: a ? mix(a, b, k) : b, p, at: now });
      }
    }
    if (!same) { this.locks.clear(); this.born.clear(); }
    if (this.opened < 0 && source) this.opened = now + INTRO_MS;
    // start each figure from where it is drawn right now, so a late snapshot never jumps back
    const from = new Map<number, Drawn>();
    const first = !same;
    const order = [...(source?.people ?? [])].sort((a, b) => a.box[0] - b.box[0]);
    for (const [i, p] of order.entries()) {
      const target = next.get(p.id)!;
      const a = this.from.get(p.id), b = this.to.get(p.id);
      from.set(p.id, a && b ? mix(a, b, k) : b ?? target);
      if (!this.born.has(p.id)) this.born.set(p.id, first ? -Infinity : now);
      this.ghosts.delete(p.id);
      // the first look locks onto everyone in turn; later, whoever the monitor has just confirmed
      if (p.confirmed && !this.locks.has(p.id)) this.locks.set(p.id, first ? now + INTRO_MS + 160 + i * 110 : now);
      if (!p.confirmed) this.locks.delete(p.id);
    }
    for (const id of [...this.born.keys()]) if (!next.has(id)) { this.born.delete(id); this.locks.delete(id); }
    for (const p of source?.people ?? []) {
      const ring = this.rings.get(p.id);
      if (!p.moment) this.rings.delete(p.id);
      else if (!ring || ring.label !== p.moment) this.rings.set(p.id, { label: p.moment, at: now });
    }
    this.from = from;
    this.to = next;
    this.source = source;
    this.arrived = now;
    this.glide = Math.max(1, glide);
  }

  private progress(now: number) {
    if (this.reduceMotion) return 1;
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

  /** The camera's frame inside the canvas, in its own proportions (16:9 when the size is unknown). */
  private fitFrame(src: LiveSource | null): Frame {
    const W = this.width, H = this.height;
    const aspect = src?.size ? src.size[0] / src.size[1] : 16 / 9;
    if (W / H > aspect) { const w = H * aspect; return { x: (W - w) / 2, y: 0, w, h: H }; }
    const h = W / aspect;
    return { x: 0, y: (H - h) / 2, w: W, h };
  }

  /** Where each person is drawn at `now`, in canvas pixels, as the last draw() framed them: for an
   *  overlay on the stage, such as the dashboard's card for the person under the pointer. */
  boxesAt(now: number): Map<number, { x1: number; y1: number; x2: number; y2: number }> {
    const out = new Map<number, { x1: number; y1: number; x2: number; y2: number }>();
    const src = this.source, f = this.frame;
    if (!src || !f.w || !f.h) return out;
    const k = this.progress(now);
    for (const p of src.people) {
      const a = this.from.get(p.id), b = this.to.get(p.id);
      if (!b) continue;
      const d = a ? mix(a, b, k) : b;
      out.set(p.id, { x1: f.x + d.box[0] * f.w, y1: f.y + d.box[1] * f.h, x2: f.x + d.box[2] * f.w, y2: f.y + d.box[3] * f.h });
    }
    return out;
  }

  /** The id of the person drawn at canvas point (x, y), nearest first. */
  personAt(x: number, y: number): number | null {
    const src = this.source;
    if (!src || !this.width) return null;
    const f = this.frame;
    const X = (v: number) => f.x + v * f.w, Y = (v: number) => f.y + v * f.h;
    const hits = src.people
      .map((p) => ({ p, d: this.to.get(p.id) }))
      .filter(({ d }) => d && x >= X(d.box[0]) - 6 && x <= X(d.box[2]) + 6 && y >= Y(d.box[1]) - 30 && y <= Y(d.box[3]) + 6)
      .sort((a, b) => b.d!.box[3] - a.d!.box[3]);
    return hits[0]?.p.id ?? null;
  }

  draw(now: number) {
    const { ctx } = this;
    this.fit();
    const W = this.width, H = this.height;
    if (!W || !H) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const src = this.source;
    const f = (this.frame = this.fitFrame(src));
    this.backdrop(W, H, f);
    if (!src) return;
    const k = this.progress(now);
    const at = (id: number): Drawn | null => {
      const a = this.from.get(id), b = this.to.get(id);
      return b ? (a ? mix(a, b, k) : b) : null;
    };
    const X = (v: number) => f.x + v * f.w, Y = (v: number) => f.y + v * f.h;
    // a run that has gone quiet for a moment is drawn faded until the next frame arrives
    const catching = src.running && !src.stale && src.age > 2;
    ctx.save();
    if (catching || src.stale) ctx.globalAlpha = 0.45;

    for (const thing of src.things) this.thingBox(thing.box, X, Y);

    // groups of three or more share one soft outline; every pair gets a dotted arc between heads
    const heads = new Map<number, [number, number]>();
    // every head is kept clear of labels, so a label moved aside never covers someone's face
    const faces: Rect[] = [];
    // and, where there is room, clear of other people's bodies too (see chip())
    this.bodies.clear();
    for (const p of src.people) {
      const d = at(p.id);
      if (!d) continue;
      const [hx, hy] = headOf(d, X, Y);
      const r = headR(d, X, Y);
      heads.set(p.id, [hx, hy]);
      faces.push({ x: hx - r, y: hy - r, w: 2 * r, h: 2 * r });
      // the body's core: its box less 15 % each side, so grazing a box's empty corner doesn't count
      const bw = X(d.box[2]) - X(d.box[0]);
      this.bodies.set(p.id, { x: X(d.box[0]) + bw * 0.15, y: Y(d.box[1]), w: bw * 0.7, h: Y(d.box[3]) - Y(d.box[1]) });
    }
    const marks: Rect[] = [];
    for (const group of src.groups) {
      const members = group.map((i) => ({ i, d: at(i) })).filter((m): m is { i: number; d: Drawn } => !!m.d);
      if (members.length >= 3) this.groupOutline(members.map((m) => m.d), X, Y);
      const pts = members.map((m) => heads.get(m.i)!).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < pts.length; i++) marks.push(this.talk(pts[i - 1], pts[i], now));
    }

    // far people first, so nearer ones (lower feet) are drawn over them
    const order = [...src.people].sort((a, b) => (at(a.id)?.box[3] ?? 0) - (at(b.id)?.box[3] ?? 0));
    const chips: Chip[] = [];
    for (const g of this.ghosts.values()) {
      const fade = 1 - (now - g.at) / FADE_MS;
      if (fade <= 0) continue;
      this.person(g.p, g.d, X, Y, now, fade);
    }
    for (const id of [...this.ghosts.keys()]) if (now - this.ghosts.get(id)!.at > FADE_MS) this.ghosts.delete(id);
    for (const p of order) {
      const d = at(p.id);
      if (!d) continue;
      const born = this.born.get(p.id) ?? -Infinity;
      const alpha = this.reduceMotion ? 1 : Math.min(1, (now - born) / FADE_MS);
      chips.push(this.person(p, d, X, Y, now, alpha));
    }
    // labels last, in one pass: the conversation marks where they are, then people nearest first,
    // then the objects' names wherever they still fit
    const placed: Rect[] = [...marks, ...faces];
    for (const c of chips.reverse()) placed.push(...this.chip(c, placed));
    if (W >= 480) for (const thing of src.things) { const r = this.thingTag(thing.name, thing.box, X, Y, placed); if (r) placed.push(r); }
    ctx.restore();

    this.frameCorners(f, now);
    this.corners(src, f, catching);
  }

  private backdrop(W: number, H: number, f: Frame) {
    const { ctx } = this;
    ctx.fillStyle = INK0;
    ctx.fillRect(0, 0, W, H);
    // light from the screens in the room, falling from above the middle of the frame
    const light = ctx.createRadialGradient(f.x + f.w * 0.5, f.y + f.h * 0.3, 0, f.x + f.w * 0.5, f.y + f.h * 0.3, Math.max(f.w, f.h) * 0.85);
    light.addColorStop(0, '#13293c');
    light.addColorStop(0.55, '#0a1824');
    light.addColorStop(1, INK0);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, W, H);
    // a drawn floor in perspective, meeting at a horizon a little above the middle of the frame;
    // it runs on past the frame to the canvas edges
    const vp = f.y + f.h * 0.38, cx = f.x + f.w / 2;
    const fade = ctx.createLinearGradient(0, vp, 0, f.y + f.h);
    fade.addColorStop(0, 'rgba(169, 188, 205, 0.02)');
    fade.addColorStop(1, 'rgba(169, 188, 205, 0.11)');
    ctx.strokeStyle = fade;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i <= 9; i++) {
      const y = Math.round(vp + (f.y + f.h - vp) * Math.pow(i / 9, 1.75)) + 0.5;
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    const spread = Math.ceil(W / (f.w * 0.17)) + 2;
    for (let i = -spread; i <= spread; i++) {
      ctx.moveTo(cx + i * f.w * 0.035, vp);
      ctx.lineTo(cx + i * f.w * 0.2, f.y + f.h);
    }
    ctx.stroke();
    // the horizon itself, a touch brighter, fading at both ends
    const line = ctx.createLinearGradient(f.x, 0, f.x + f.w, 0);
    line.addColorStop(0, 'rgba(156, 201, 236, 0)');
    line.addColorStop(0.5, 'rgba(156, 201, 236, 0.16)');
    line.addColorStop(1, 'rgba(156, 201, 236, 0)');
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(f.x, Math.round(vp) + 0.5); ctx.lineTo(f.x + f.w, Math.round(vp) + 0.5);
    ctx.stroke();
    // outside the camera's frame the room is only drawn, not seen: it falls away into the dark
    if (f.x > 1 || f.y > 1) {
      ctx.fillStyle = 'rgba(5, 9, 15, 0.55)';
      if (f.x > 1) { ctx.fillRect(0, 0, f.x, H); ctx.fillRect(f.x + f.w, 0, W - f.x - f.w, H); }
      if (f.y > 1) { ctx.fillRect(0, 0, W, f.y); ctx.fillRect(0, f.y + f.h, W, H - f.y - f.h); }
    }
    // a vignette, as a lens has
    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vig.addColorStop(0, 'rgba(5, 9, 15, 0)');
    vig.addColorStop(1, 'rgba(5, 9, 15, 0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  /** The camera's frame, marked by four corners that close in once when the view first opens. */
  private frameCorners(f: Frame, now: number) {
    const { ctx } = this;
    const k = this.reduceMotion || this.opened < 0 ? 1 : clamp((now - this.opened) / 900, 0, 1);
    const off = (1 - expo(k)) * 18;
    const inset = 12, arm = Math.min(26, f.w * 0.04);
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.3 * k;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const x1 = f.x + inset - off, y1 = f.y + inset - off, x2 = f.x + f.w - inset + off, y2 = f.y + f.h - inset + off;
    for (const [x, y, dx, dy] of [[x1, y1, 1, 1], [x2, y1, -1, 1], [x1, y2, 1, -1], [x2, y2, -1, -1]]) {
      ctx.moveTo(x, y + dy * arm); ctx.lineTo(x, y); ctx.lineTo(x + dx * arm, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** The camera's name top left and the count top right, so a screenshot explains itself. The count
   *  is the confirmed people of this very snapshot: the same number the page shows beside it. */
  private corners(src: LiveSource, f: Frame, catching: boolean) {
    const { ctx } = this;
    const small = f.w < 520;
    const y = f.y + 30;
    ctx.save();
    // a little shade under the two lines, so they read over a figure
    const shade = ctx.createLinearGradient(0, f.y, 0, f.y + 56);
    shade.addColorStop(0, 'rgba(5, 9, 15, 0.6)');
    shade.addColorStop(1, 'rgba(5, 9, 15, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(f.x, f.y, f.w, 56);
    ctx.textBaseline = 'middle';
    if (!small) {
      ctx.font = `500 12px ${MONO}`;
      ctx.fillStyle = 'rgba(232, 240, 246, 0.82)';
      ctx.textAlign = 'left';
      ctx.fillText(src.source, f.x + 22, y);
    }
    const confirmed = src.people.filter((p) => p.confirmed).length;
    ctx.font = `700 12px ${SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(catching ? 'Catching up…' : `${confirmed} in view`, f.x + f.w - 22, y);
    ctx.restore();
  }

  private thingBox(b: Box, X: (v: number) => number, Y: (v: number) => number) {
    const { ctx } = this;
    const x = X(b[0]), y = Y(b[1]), w = X(b[2]) - x, h = Y(b[3]) - y;
    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(156, 201, 236, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
    ctx.restore();
  }

  /** An object's name, in plain words ("phone", not COCO's "cell phone"), under its box or above
   *  it, and only where it clears every label already placed. */
  private thingTag(name: string, b: Box, X: (v: number) => number, Y: (v: number) => number, placed: Rect[]): Rect | null {
    const { ctx } = this;
    const word = own(THING_WORD, name) ?? name;
    ctx.save();
    ctx.font = `500 12px ${MONO}`;
    const w = ctx.measureText(word).width + 10, h = 18;
    const x = clamp(X(b[0]), 4, this.width - w - 4);
    const tries = [Y(b[3]) + 3, Y(b[1]) - h - 3];
    const y = tries.find((ty) => ty > 36 && ty + h < this.height - 2 && !placed.some((r) => overlaps(r, { x, y: ty, w, h })));
    if (y === undefined) { ctx.restore(); return null; }
    ctx.fillStyle = 'rgba(5, 9, 15, 0.78)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(169, 188, 205, 0.95)';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, x + 5, y + h / 2 + 0.5);
    ctx.restore();
    return { x, y, w, h };
  }

  private groupOutline(members: Drawn[], X: (v: number) => number, Y: (v: number) => number) {
    const { ctx } = this;
    const x1 = Math.min(...members.map((d) => X(d.box[0]))) - 14, x2 = Math.max(...members.map((d) => X(d.box[2]))) + 14;
    const y1 = Math.min(...members.map((d) => Y(d.box[1]))) - 10, y2 = Math.max(...members.map((d) => Y(d.box[3]))) + 8;
    ctx.save();
    ctx.fillStyle = 'rgba(156, 201, 236, 0.05)';
    ctx.strokeStyle = 'rgba(156, 201, 236, 0.26)';
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1.25;
    roundRect(ctx, x1, y1, x2 - x1, y2 - y1, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** A dotted arc between two heads and a small speech mark at its top. Returns the mark's box, so
   *  the people's labels keep clear of it. */
  private talk(a: [number, number], b: [number, number], now: number): Rect {
    const { ctx } = this;
    const mid = (a[0] + b[0]) / 2;
    const lift = Math.max(18, Math.abs(b[0] - a[0]) * 0.35);
    const top = Math.min(a[1], b[1]) - lift;
    ctx.save();
    ctx.strokeStyle = ACCENT;
    ctx.globalAlpha *= 0.85;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.setLineDash([1, 6]);
    if (!this.reduceMotion) ctx.lineDashOffset = -(now / 90) % 7;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1] - 6);
    ctx.quadraticCurveTo(mid, top, b[0], b[1] - 6);
    ctx.stroke();
    ctx.setLineDash([]);
    const y = (a[1] + b[1]) / 4 + top / 2 - 6;
    ctx.fillStyle = INK;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.25;
    roundRect(ctx, mid - 13, y - 9, 26, 16, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.arc(mid + dx, y - 1, 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    return { x: mid - 13, y: y - 9, w: 26, h: 16 };
  }

  private person(p: LivePerson, d: Drawn, X: (v: number) => number, Y: (v: number) => number, now: number, alpha: number): Chip {
    const { ctx } = this;
    const colour = p.posture ? POSTURE_COLOUR[p.posture] : NEUTRAL;
    const x1 = X(d.box[0]), y1 = Y(d.box[1]), x2 = X(d.box[2]), y2 = Y(d.box[3]);
    const bw = x2 - x1, bh = y2 - y1;
    // nearer people (lower on the floor, larger on screen) are drawn heavier and a touch clearer
    const depth = clamp((d.box[3] - 0.45) / 0.55, 0, 1);
    const limb = clamp(bh * 0.05, 3, 15);
    const bone = clamp(bh * 0.0068, 1.1, 2.8);
    const pts = d.points;
    const head = headOf(d, X, Y);
    const lock = this.reduceMotion ? 1 : this.locks.has(p.id) ? (now - this.locks.get(p.id)!) / LOCK_MS : 1;
    ctx.save();
    ctx.globalAlpha *= alpha * (p.confirmed ? 0.84 + 0.16 * depth : 0.42);

    // the floor under the feet: a soft dark shadow, not a glow
    const sx = (x1 + x2) / 2;
    const shadow = ctx.createRadialGradient(sx, y2, 0, sx, y2, bw * 0.62);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(sx, y2, bw * 0.62, Math.max(3, bh * 0.035), 0, 0, Math.PI * 2);
    ctx.fill();

    // only the person under the pointer gets the tracker's box
    if (this.hover === p.id) {
      ctx.fillStyle = hexA(colour, 0.08);
      ctx.fillRect(x1, y1, bw, bh);
      this.brackets(x1, y1, x2, y2, colour, 0, 2.5, 1);
    }

    if (pts) {
      const ok = (i: number) => pts[i][2] >= SEEN;
      const P = (i: number): [number, number] => [X(pts[i][0]), Y(pts[i][1])];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // the torso, softly filled between shoulders and hips
      if (ok(5) && ok(6) && ok(11) && ok(12)) {
        const [ax, ay] = P(5), [bx, by] = P(6), [cx, cy] = P(12), [dx, dy] = P(11);
        const g = ctx.createLinearGradient(0, Math.min(ay, by), 0, Math.max(cy, dy));
        g.addColorStop(0, hexA(colour, 0.42));
        g.addColorStop(1, hexA(colour, 0.2));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexA(colour, 0.85);
        ctx.lineWidth = limb * 0.6;
        ctx.stroke();
      }
      // the limbs: tapered strokes in the posture colour, heavier for the thighs than the forearms
      ctx.strokeStyle = hexA(colour, 0.88);
      for (const [a, b, share] of LIMBS) {
        if (!ok(a) || !ok(b)) continue;
        ctx.lineWidth = limb * share;
        ctx.beginPath();
        ctx.moveTo(...P(a)); ctx.lineTo(...P(b));
        ctx.stroke();
      }
      // the neck
      const neck = mean(pts, [5, 6]);
      const r = headR(d, X, Y);
      if (neck) {
        ctx.lineWidth = limb * 0.5;
        ctx.beginPath();
        ctx.moveTo(X(neck[0]), Y(neck[1])); ctx.lineTo(head[0], head[1] + r * 0.9);
        ctx.stroke();
      }
      // the bones: one thin light line down the middle of every stroke
      ctx.strokeStyle = hexA(BONE, 0.92);
      ctx.lineWidth = bone;
      ctx.beginPath();
      for (const [a, b] of BONES) {
        if (!ok(a) || !ok(b)) continue;
        ctx.moveTo(...P(a)); ctx.lineTo(...P(b));
      }
      if (neck) { ctx.moveTo(X(neck[0]), Y(neck[1])); ctx.lineTo(head[0], head[1] + r); }
      ctx.stroke();
      // the head: where it is, never what it looks like; a little taller than wide, with a rim
      ctx.beginPath();
      ctx.ellipse(head[0], head[1], r, r * 1.14, 0, 0, Math.PI * 2);
      ctx.fillStyle = hexA(colour, 0.55);
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, bone);
      ctx.strokeStyle = hexA(BONE, 0.92);
      ctx.stroke();
      // the body points at the joints
      for (const i of [7, 8, 9, 10, 13, 14, 15, 16]) {
        if (!ok(i)) continue;
        ctx.beginPath();
        ctx.arc(...P(i), Math.max(1.6, bone * 1.15), 0, Math.PI * 2);
        ctx.fillStyle = BONE;
        ctx.fill();
      }
    }

    // not confirmed yet: open search brackets, a little outside the box, and no count
    if (!p.confirmed) this.brackets(x1, y1, x2, y2, NEUTRAL, 7, 1.25, 0.9, true);
    // confirmed just now: four corners close in on the box, lock, then let go
    else if (lock < 1) {
      const k = clamp(lock, 0, 1);
      const a = k < 0.62 ? 1 : 1 - (k - 0.62) / 0.38;
      if (lock >= 0) this.brackets(x1, y1, x2, y2, colour, (1 - expo(k / 0.62)) * 22 + 3, 2, a);
    }

    // a sit down or stand up just now: one amber ring from the hips
    const ring = this.rings.get(p.id);
    if (ring && !this.reduceMotion) {
      const k = (now - ring.at) / RING_MS;
      if (k >= 0 && k < 1) {
        const hip = pts ? mean(pts, [11, 12]) : null;
        const cx = hip ? X(hip[0]) : (x1 + x2) / 2, cy = hip ? Y(hip[1]) : (y1 + y2) / 2;
        ctx.strokeStyle = hexA(AMBER, 0.9 * (1 - k));
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 4 + k * 30, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return { p, colour, x1, y1, x2, y2, hx: head[0], hy: head[1] - headR(d, X, Y) * 1.2, alpha, lock };
  }

  /** Four corner brackets around a box, `out` px outside it. */
  private brackets(x1: number, y1: number, x2: number, y2: number, colour: string, out: number, width: number, alpha: number, dashed = false) {
    const { ctx } = this;
    const c = clamp(Math.min(x2 - x1, y2 - y1) * 0.18, 7, 20);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([2, 4]);
    ctx.beginPath();
    const a = x1 - out, b = y1 - out, cc = x2 + out, dd = y2 + out;
    for (const [x, y, dx, dy] of [[a, b, 1, 1], [cc, b, -1, 1], [a, dd, 1, -1], [cc, dd, -1, -1]]) {
      ctx.moveTo(x, y + dy * c); ctx.lineTo(x, y); ctx.lineTo(x + dx * c, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** The label above the box: "P3  Sitting · at a computer · 12 min", in the monitor's own words.
   *  It snaps on when the corners lock; a label moved clear of another gets a leader line.
   *  Returns the rectangles it used, so later labels keep clear of them. */
  private chip({ p, colour, x1, y1, x2, y2, hx, hy, alpha, lock }: Chip, placed: Rect[]): Rect[] {
    const { ctx } = this;
    // before its lock the label waits; it snaps on as the corners close
    const shown = this.reduceMotion || !p.confirmed ? 1 : clamp((lock - 0.38) / 0.2, 0, 1);
    if (shown <= 0) return [];
    ctx.save();
    ctx.globalAlpha *= alpha * shown * (p.confirmed ? 1 : 0.8);
    const small = this.width < 560;
    // a phone-sized stage keeps only the id and the posture dot; the list under it has the words
    const tiny = this.width < 480;
    const id = `P${p.id}`;
    const parts = tiny ? [] : p.confirmed ? [p.posture ? label(p.posture) : 'Unclear'] : ['arriving'];
    if (p.confirmed && !small && p.activity) parts.push(own(ACTIVITY_WORD, p.activity) ?? p.activity);
    ctx.font = `600 12px ${SANS}`;
    let words = parts.join(' · ');
    // the time in this posture, while the label stays short enough to read at a glance
    const timed = p.confirmed && !small ? `${words} · ${shortDur(p.postureS)}` : words;
    if (ctx.measureText(timed).width <= 190) words = timed;
    const wordsW = ctx.measureText(words).width;
    ctx.font = `600 12px ${MONO}`;
    const idW = ctx.measureText(id).width;
    const h = 22, pad = 8, gap = 7;
    const w = pad + 8 + gap + idW + (words ? gap + wordsW : 0) + pad;
    const x0 = Math.min(Math.max(6, (x1 + x2) / 2 - w / 2), this.width - w - 6);
    const y0 = Math.max(40, y1 - h - 10);
    // above the head first, then higher, then under the feet where the stage has room for it,
    // then sideways at head height. Every try must stay inside the stage: a label squeezed in
    // under the feet of someone near the bottom edge would land on their own legs.
    const free = ([cx, cy]: [number, number]) => cx >= 6 && cx + w <= this.width - 6 && cy >= 40
      && cy + h <= this.height - 4 && !placed.some((r) => overlaps(r, { x: cx, y: cy, w, h }));
    // first choice: a spot that also keeps clear of everyone else's body (a long label over the
    // person behind read as a collision); if the stage is too crowded for that, clear of labels
    // and heads is enough
    const others = [...this.bodies].filter(([pid]) => pid !== p.id).map(([, r]) => r);
    const roomy = (t: [number, number]) => free(t) && !others.some((r) => overlaps(r, { x: t[0], y: t[1], w, h }));
    const tries: [number, number][] = [[x0, y0]];
    for (let i = 1; i <= 3; i++) tries.push([x0, y0 - i * (h + 6)]);
    for (let i = 0; i < 3; i++) tries.push([x0, y2 + 8 + i * (h + 6)]);
    for (const s of [0.6, 1, 1.5]) tries.push([x0 - s * w, y0], [x0 + s * w, y0]);
    const [x, y] = tries.find(roomy) ?? tries.find(free) ?? [x0, Math.min(this.height - h - 4, y2 + 8)];
    // a label pushed away from its person keeps a thin line back to the head
    if (Math.abs(y - y0) > 12 || Math.abs(x - x0) > w / 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 240, 246, 0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const ly = y < hy ? y + h : y;
      ctx.moveTo(clamp(hx, x + 8, x + w - 8), ly);
      ctx.lineTo(hx, y < hy ? hy - 2 : y2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(5, 9, 15, 0.86)';
    ctx.strokeStyle = p.confirmed ? 'rgba(255, 255, 255, 0.16)' : 'rgba(143, 166, 186, 0.45)';
    ctx.lineWidth = 1;
    if (!p.confirmed) ctx.setLineDash([2, 3]);
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x + pad + 4, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(id, x + pad + 8 + gap, y + h / 2 + 0.5);
    ctx.fillStyle = p.confirmed ? '#e8f0f6' : '#a9bccd';
    ctx.font = `600 12px ${SANS}`;
    ctx.fillText(words, x + pad + 8 + gap + idW + gap, y + h / 2 + 0.5);
    const used: Rect[] = [{ x, y, w, h }];
    if (p.moment) {
      const text = p.moment === 'sit down' ? '▼ Sat down' : '▲ Stood up';
      ctx.font = `700 12px ${SANS}`;
      const mw = ctx.measureText(text).width + 16;
      const my = y - h + 1 < 40 ? y + h + 4 : y - h + 1;
      ctx.fillStyle = AMBER;
      roundRect(ctx, x, my, mw, 19, 6);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.fillText(text, x + 8, my + 10);
      used.push({ x, y: my, w: mw, h: 19 });
    }
    ctx.restore();
    return used;
  }
}

function mix(a: Drawn, b: Drawn, k: number): Drawn {
  const box = a.box.map((v, i) => lerp(v, b.box[i], k)) as Box;
  if (!a.points || !b.points) return { box, points: b.points };
  return { box, points: b.points.map((p, i) => [lerp(a.points![i][0], p[0], k), lerp(a.points![i][1], p[1], k), p[2]] as Point) };
}

function mean(pts: Point[], idx: number[]): [number, number] | null {
  const seen = idx.map((i) => pts[i]).filter((p) => p[2] >= SEEN);
  if (!seen.length) return null;
  return [seen.reduce((n, p) => n + p[0], 0) / seen.length, seen.reduce((n, p) => n + p[1], 0) / seen.length];
}

function headR(d: Drawn, X: (v: number) => number, Y: (v: number) => number) {
  const bh = Y(d.box[3]) - Y(d.box[1]);
  const pts = d.points;
  // about 7% of the person's height, checked against the ears when both are seen
  const byHeight = bh * 0.07;
  if (pts && pts[3][2] >= SEEN && pts[4][2] >= SEEN) return Math.max(5, Math.min(byHeight * 1.4, Math.abs(X(pts[3][0]) - X(pts[4][0])) * 0.62));
  return Math.max(5, Math.min(byHeight, (X(d.box[2]) - X(d.box[0])) * 0.2));
}

function headOf(d: Drawn, X: (v: number) => number, Y: (v: number) => number): [number, number] {
  const pts = d.points;
  const face = pts ? mean(pts, [0, 1, 2, 3, 4]) : null;
  if (face) return [X(face[0]), Y(face[1])];
  return [(X(d.box[0]) + X(d.box[2])) / 2, Y(d.box[1]) + headR(d, X, Y) * 1.2];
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

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a))})`;
}
