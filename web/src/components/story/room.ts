/**
 * Geometry of the drawn room (Room.astro), shared with the tour (RoomTour.astro), which places its
 * HTML labels on the same boxes. The room is 1200 x 600 user units, seen from the monitor's camera
 * high on the front wall, in one-point perspective. People are the monitor's COCO-17 bodies
 * (lib/poses, plus local poses for a second walking step, a speaker and a listener).
 */
import { POSES, SKELETON, type Pt } from '../../lib/poses';

export const W = 1200;
export const H = 600;

type Pose = Pt[];
const body = (head: Pt, rest: Pt[]): Pose => {
  const [hx, hy] = head;
  return [[hx - 2, hy + 1], [hx - 4, hy - 2], [hx + 1, hy - 2], [hx - 7, hy], [hx + 5, hy], ...rest];
};
const P: Record<string, Pose> = {
  standing: POSES.standing.pts,
  walkA: POSES.walking.pts,
  walkB: body([2, -60], [[10, -44], [-6, -44], [-8, -25], [16, -24], [-10, -7], [20, -6], [7, 0], [-5, 0], [-10, 22], [16, 22], [-18, 46], [24, 48]]),
  sitting: POSES.sitting.pts,
  sittingDown: POSES.sittingDown.pts,
  phone: POSES.phoneInHand.pts,
  call: POSES.onCall.pts,
  talk: body([3, -60], [[9, -44], [-9, -44], [16, -26], [-12, -22], [24, -34], [-12, -2], [7, 0], [-7, 0], [8, 26], [-8, 26], [8, 50], [-8, 50]]),
  talk2: body([3, -59], [[9, -44], [-9, -44], [17, -24], [-12, -22], [26, -26], [-12, -2], [7, 0], [-7, 0], [8, 26], [-8, 26], [8, 50], [-8, 50]]),
  listen: body([-1, -60], [[9, -44], [-9, -44], [11, -24], [-11, -24], [3, -15], [-3, -15], [7, 0], [-7, 0], [8, 26], [-8, 26], [8, 50], [-8, 50]]),
};

export interface Box { x: number; y: number; w: number; h: number }
export interface Placed { pts: Pt[]; box: Box; head: Pt; s: number }

/** scale a pose and stand its lowest point (the feet) at (x, feetY); boxes padded like the tracker's */
export function put(pose: keyof typeof P, x: number, feetY: number, s: number, mirror = false): Placed {
  const src = P[pose];
  const low = Math.max(...src.map((p) => p[1]));
  const pts = src.map(([px, py]) => [x + (mirror ? -px : px) * s, feetY + (py - low) * s] as Pt);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = 8 * s;
  const x1 = Math.min(...xs) - pad, x2 = Math.max(...xs) + pad;
  const y1 = Math.min(...ys) - 12 * s, y2 = Math.max(...ys) + 5 * s;
  return { pts, s, box: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, head: [pts[0][0] + 2 * s * (mirror ? -1 : 1), pts[0][1] - 1.5 * s] };
}
/** further back (smaller feetY) is smaller */
export const depth = (feetY: number) => 1.2 + (feetY - 262) * 0.0055;

// ---------------------------------------------------------------- the cast
export const S = { p5: depth(300), pair: depth(318), p3: depth(352), p4: depth(372), p7: depth(388) };
export const CAST = {
  p5: put('call', 990, 300, S.p5),
  p1: put('talk', 470, 318, S.pair),
  p1b: put('talk2', 470, 318, S.pair),
  p2: put('listen', 556, 318, S.pair, true),
  p3sit: put('sitting', 690, 352, S.p3, true),
  p3low: put('sittingDown', 692, 352, S.p3, true),
  p3stand: put('standing', 686, 352, S.p3, true),
  p4: put('phone', 1100, 372, S.p4),
  p7a: put('walkA', 330, 388, S.p7),
  p7b: put('walkB', 330, 388, S.p7),
};
/** where P7 comes in: the doorway's floor, and the scale there */
export const DOOR_FEET: Pt = [216, 262];
export const P7_FEET: Pt = [330, 388];

const grow = (b: Box, k = 1): Box => ({ x: b.x - k, y: b.y - k, w: b.w + 2 * k, h: b.h + 2 * k });
const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
/** the tracker's box on each person (P3 at work also takes in the screen) */
export const BOXES = {
  p7: grow(union(CAST.p7a.box, CAST.p7b.box)),
  p1: grow(union(CAST.p1.box, CAST.p1b.box)),
  p2: grow(CAST.p2.box),
  p3: grow(CAST.p3sit.box),
  p3work: union(grow(CAST.p3sit.box), { x: 760, y: 200, w: 92, h: 92 }),
  p4: grow(CAST.p4.box),
  p5: grow(CAST.p5.box),
} satisfies Record<string, Box>;
export type BoxKey = keyof typeof BOXES;

/** the line between the two people in conversation, and the top of its arc */
const apexY = Math.min(BOXES.p1.y, BOXES.p2.y) - 30;
export const LINK = {
  d: `M${(CAST.p1.head[0] + 4).toFixed(1)} ${(BOXES.p1.y - 2).toFixed(1)}Q${((CAST.p1.head[0] + CAST.p2.head[0]) / 2).toFixed(1)} ${(apexY - 14).toFixed(1)} ${(CAST.p2.head[0] - 4).toFixed(1)} ${(BOXES.p2.y - 2).toFixed(1)}`,
  apex: [(CAST.p1.head[0] + CAST.p2.head[0]) / 2, apexY] as Pt,
};

// ---------------------------------------------------------------- drawing helpers (SVG strings)
const f = (n: number) => n.toFixed(1);
const bones = (p: Placed) => SKELETON.map(([a, b]) => `M${f(p.pts[a][0])} ${f(p.pts[a][1])}L${f(p.pts[b][0])} ${f(p.pts[b][1])}`).join('');
const neck = (p: Placed) => `M${f((p.pts[5][0] + p.pts[6][0]) / 2)} ${f((p.pts[5][1] + p.pts[6][1]) / 2)}L${f(p.head[0])} ${f(p.head[1] + 7 * p.s)}`;
const torso = (p: Placed) => `M${f(p.pts[5][0])} ${f(p.pts[5][1])}L${f(p.pts[6][0])} ${f(p.pts[6][1])}L${f(p.pts[12][0])} ${f(p.pts[12][1])}L${f(p.pts[11][0])} ${f(p.pts[11][1])}Z`;

/** a soft body (one translucent volume) with the skeleton and its joints drawn on top in hairlines */
export function figure(p: Placed) {
  const s = p.s;
  const limbs = bones(p) + neck(p);
  const joints = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((k) => `<circle class="rm-joint" cx="${f(p.pts[k][0])}" cy="${f(p.pts[k][1])}" r="${f(1.5 * s)}"/>`).join('');
  return `<g class="rm-vol"><path d="${limbs}" stroke-width="${f(10.5 * s)}"/><path d="${torso(p)}" stroke-width="${f(7 * s)}"/><circle cx="${f(p.head[0])}" cy="${f(p.head[1])}" r="${f(6.4 * s)}"/></g>` +
    `<path class="rm-bone" d="${limbs}"/><circle class="rm-skull" cx="${f(p.head[0])}" cy="${f(p.head[1])}" r="${f(6.4 * s)}"/>${joints}`;
}

export const shadow = (x: number, feetY: number, s: number, wide = 1) =>
  `<ellipse cx="${f(x)}" cy="${f(feetY + 2)}" rx="${f(25 * s * wide)}" ry="${f(4.2 * s)}"/>`;

/** the lock-on mark: a hairline box and four brackets that close in (proportioned like the hero's
 *  HudBox: short arms, a small rounded corner) */
export function lock(b: Box, key: string) {
  const L = Math.min(12, b.w / 4, b.h / 5);
  const r = 3;
  const { x, y, w, h } = b;
  return `<g class="rm-lock rm-lock--${key}" data-lock="${key}">` +
    `<rect class="rm-lock__box" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}"/>` +
    `<path class="rm-lock__c rm-lock__c--tl" d="M${f(x)} ${f(y + L)}V${f(y + r)}q0 -${r} ${r} -${r}H${f(x + L)}"/>` +
    `<path class="rm-lock__c rm-lock__c--tr" d="M${f(x + w - L)} ${f(y)}H${f(x + w - r)}q${r} 0 ${r} ${r}V${f(y + L)}"/>` +
    `<path class="rm-lock__c rm-lock__c--br" d="M${f(x + w)} ${f(y + h - L)}V${f(y + h - r)}q0 ${r} -${r} ${r}H${f(x + w - L)}"/>` +
    `<path class="rm-lock__c rm-lock__c--bl" d="M${f(x + L)} ${f(y + h)}H${f(x + r)}q-${r} 0 -${r} -${r}V${f(y + h - L)}"/>` +
    `</g>`;
}
