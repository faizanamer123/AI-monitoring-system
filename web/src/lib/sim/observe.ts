/**
 * What the monitor would report for a body in the world: its 17 points as frame fractions, each
 * with a confidence, and the tracker's box (research-motion.md, rules 24, 25 and 27).
 *
 * - Confidence follows what the camera can see: the face points fall as the head turns away
 *   (the far eye first), the limbs on the far side of someone seen side-on are less sure than the
 *   near ones, and a point outside the frame is a guess at its edge.
 * - Every point carries the pose model's own jitter, in shares of the person's height on screen
 *   (measured on the project's yolo11n-pose: face 0.15 %, shoulders and hips 0.3 %, elbows 0.5 %,
 *   wrists 1.0 %; points under 0.5 confidence three times that), plus a slow drift. All of it is a
 *   function of time and the person's seed (noise.ts), so a frame always looks the same.
 * - The box is the body's outline, crown to soles and out to the hands, padded a little and cut
 *   at the frame's edges.
 */
import type { Box, Point } from '../live.ts';
import { projectInto } from './camera.ts';
import { drift, jitter, smoothstep } from './noise.ts';

/** fast jitter (share of height) per COCO point, after the display's light smoothing */
const FAST = [0.0011, 0.0011, 0.0011, 0.0013, 0.0013, 0.0022, 0.0022, 0.0035, 0.0035, 0.0065, 0.0065, 0.0024, 0.0024, 0.0026, 0.0026, 0.0024, 0.0024];
/** slow drift (share of height) */
const SLOW = [0.0015, 0.0015, 0.0015, 0.002, 0.002, 0.0025, 0.0025, 0.003, 0.003, 0.0035, 0.0035, 0.0035, 0.0035, 0.0035, 0.0035, 0.003, 0.003];
const LEFT = [5, 7, 9, 11, 13, 15];
const RIGHT = [6, 8, 10, 12, 14, 16];

export interface Seen {
  points: Point[];
  box: Box;
  /** the person's height on screen (frame heights) */
  size: number;
  /** share of the body's width inside the frame */
  inside: number;
}

const uvd = new Float64Array(3);
const proj = new Float64Array(17 * 3);
const hull = new Float64Array(3);

/**
 * world: 51 numbers (17 points, metres), facing: the body's heading (radians), height: metres,
 * seed: the person's noise seed, t: seconds (the noise clock).
 */
export function observe(world: Float64Array, heading: number, height: number, seed: number, t: number): Seen {
  // the points on screen
  for (let i = 0; i < 17; i++) projectInto(world[i * 3], world[i * 3 + 1], world[i * 3 + 2], proj, i * 3);
  // the box: the projected points and the body's hull (crown, soles and toes, fingertips)
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  const take = (x: number, y: number, z: number) => {
    projectInto(x, y, z, hull);
    if (hull[0] < x1) x1 = hull[0];
    if (hull[0] > x2) x2 = hull[0];
    if (hull[1] < y1) y1 = hull[1];
    if (hull[1] > y2) y2 = hull[1];
  };
  for (let i = 0; i < 17; i++) take(world[i * 3], world[i * 3 + 1], world[i * 3 + 2]);
  const ex = (world[9] + world[12]) / 2, ey = (world[10] + world[13]) / 2, ez = (world[11] + world[14]) / 2;
  take(ex, ey + 0.13 * (height / 1.75), ez);
  const fx = Math.sin(heading), fz = Math.cos(heading);
  for (const a of [15, 16]) {
    const ax = world[a * 3], az = world[a * 3 + 2];
    take(ax - fx * 0.05, 0, az - fz * 0.05);
    take(ax + fx * 0.15, 0.02, az + fz * 0.15);
  }
  for (const [w, e] of [[9, 7], [10, 8]]) {
    const dx = world[w * 3] - world[e * 3], dy = world[w * 3 + 1] - world[e * 3 + 1], dz = world[w * 3 + 2] - world[e * 3 + 2];
    const n = Math.hypot(dx, dy, dz) || 1;
    take(world[w * 3] + (dx / n) * 0.08, world[w * 3 + 1] + (dy / n) * 0.08, world[w * 3 + 2] + (dz / n) * 0.08);
  }
  const size = Math.max(0.02, y2 - y1);
  const width = Math.max(1e-4, x2 - x1);
  const inside = Math.max(0, Math.min(1, x2) - Math.max(0, x1)) / width;

  // which way the body and the head face, relative to the camera (on the floor plane)
  const cx = -ex, cz = -ez;
  const cn = Math.hypot(cx, cz) || 1;
  const tcx = cx / cn, tcz = cz / cn;
  // body: its left (left shoulder minus right) against the direction to the camera
  let lx = world[15] - world[18], lz = world[17] - world[20];
  let ln = Math.hypot(lx, lz) || 1;
  lx /= ln; lz /= ln;
  const leftNear = lx * tcx + lz * tcz; // +1: the left side faces the camera
  // head: nose against the ears' midpoint
  const hx = world[0] - (world[9] + world[12]) / 2, hz = world[2] - (world[11] + world[14]) / 2;
  ln = Math.hypot(hx, hz) || 1;
  const faceOn = (hx * tcx + hz * tcz) / ln; // +1: looking at the camera

  const points: Point[] = new Array(17);
  for (let i = 0; i < 17; i++) {
    let conf: number;
    if (i === 0) conf = 0.22 + 0.7 * smoothstep(-0.5, 0.15, faceOn);
    else if (i <= 4) {
      // an eye or an ear: how much its side of the head faces the camera
      const sx = world[i * 3] - ex, sz = world[i * 3 + 2] - ez;
      const sn = Math.hypot(sx, sz) || 1;
      const side = (sx * tcx + sz * tcz) / sn;
      conf = i <= 2
        ? (0.22 + 0.7 * smoothstep(-0.5, 0.15, faceOn)) * (0.6 + 0.4 * smoothstep(-0.6, 0.0, side))
        : 0.3 + 0.62 * smoothstep(-0.65, 0.0, side);
    } else {
      // the limbs of someone side-on: the far side is less sure
      const far = LEFT.includes(i) ? -leftNear : RIGHT.includes(i) ? leftNear : 0;
      conf = 0.93 - 0.24 * smoothstep(0.3, 0.95, far) - (i === 9 || i === 10 ? 0.05 : 0);
    }
    const u = proj[i * 3], v = proj[i * 3 + 1];
    const out = u < 0 || u > 1 || v < 0 || v > 1;
    conf += 0.035 * drift(seed, 300 + i, t, 0.7);
    if (out) conf = 0.06 + 0.05 * (drift(seed, 400 + i, t) + 1);
    conf = Math.min(0.99, Math.max(0.01, conf));
    const loose = conf < 0.5 ? 3 : 1;
    const jx = (FAST[i] * jitter(seed, i * 2, t) * loose + SLOW[i] * drift(seed, i * 2, t)) * size;
    const jy = (FAST[i] * jitter(seed, i * 2 + 1, t) * loose + SLOW[i] * drift(seed, i * 2 + 1, t)) * size;
    // the frame's aspect: x is in frame widths, so the same distance is 9/16 as large
    const px = Math.min(0.999, Math.max(0.001, u + jx * (9 / 16)));
    const py = Math.min(0.999, Math.max(0.001, v + jy));
    points[i] = [round(px), round(py), round(conf)];
  }
  // the box, padded like the tracker's, its edges breathing a little
  const pad = 0.012 * size;
  const bj = (ch: number) => 0.0025 * size * drift(seed, 500 + ch, t, 0.9);
  const box: Box = [
    round(Math.max(0, x1 - pad * (9 / 16) + bj(0) * (9 / 16))),
    round(Math.max(0.001, y1 - pad + bj(1))),
    round(Math.min(1, x2 + pad * (9 / 16) + bj(2) * (9 / 16))),
    round(Math.min(1.0, y2 + pad * 0.5 + bj(3))),
  ];
  return { points, box, size, inside };
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/** A rectangle on the floor plane or a box in the room, seen by the camera: its 2D bounds. */
export function boundsOf(corners: number[][]): Box {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const [x, y, z] of corners) {
    projectInto(x, y, z, uvd);
    x1 = Math.min(x1, uvd[0]); x2 = Math.max(x2, uvd[0]);
    y1 = Math.min(y1, uvd[1]); y2 = Math.max(y2, uvd[1]);
  }
  return [round(x1), round(y1), round(x2), round(y2)];
}

