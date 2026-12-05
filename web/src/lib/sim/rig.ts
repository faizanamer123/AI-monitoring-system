/**
 * The body: 15 COCO-17 points per pose (the eyes are placed from the nose and ears at the end), in
 * the person's own frame. x is the person's left, y is up from the floor, z is forward, all in body
 * heights; a Pose is a Float64Array of 45 numbers.
 *
 * Motion capture gives the points directly (src/lib/sim/clips.data.ts). On top of a clip this
 * module re-attaches parts of another clip (an arm and the head, carried in the thorax frame:
 * typing arms on a seated body, a phone at the ear on a walking one), solves arms and legs with
 * two-bone IK so their lengths never change, turns the head, and leans the trunk.
 */
export type Pose = Float64Array;

export const NOSE = 0, LEAR = 1, REAR = 2, LSH = 3, RSH = 4, LEL = 5, REL = 6, LWR = 7, RWR = 8;
export const LHIP = 9, RHIP = 10, LKNEE = 11, RKNEE = 12, LANK = 13, RANK = 14;
/** the COCO-17 index of each of the 15 points */
export const COCO_OF = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
export const POINTS = 15;

export const pose = (): Pose => new Float64Array(POINTS * 3);

export function copy(src: Pose, dst: Pose): Pose {
  dst.set(src);
  return dst;
}

/** dst = a + (b - a) * w, for every point */
export function mix(a: Pose, b: Pose, w: number, dst: Pose): Pose {
  for (let i = 0; i < 45; i++) dst[i] = a[i] + (b[i] - a[i]) * w;
  return dst;
}

export const get = (p: Pose, i: number, out: number[]) => {
  out[0] = p[i * 3]; out[1] = p[i * 3 + 1]; out[2] = p[i * 3 + 2];
  return out;
};
export const put = (p: Pose, i: number, x: number, y: number, z: number) => {
  p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
};

/** A thorax frame: origin at the shoulders' midpoint; x to the left along the shoulders, y up the
 *  spine (from the hips' midpoint), z forward. 12 numbers: origin, x, y, z. */
export type Frame = Float64Array;
export const frame = (): Frame => new Float64Array(12);

export function thorax(p: Pose, f: Frame): Frame {
  const ox = (p[9] + p[12]) / 2, oy = (p[10] + p[13]) / 2, oz = (p[11] + p[14]) / 2;
  const hx = (p[27] + p[30]) / 2, hy = (p[28] + p[31]) / 2, hz = (p[29] + p[32]) / 2;
  let xx = p[9] - p[12], xy = p[10] - p[13], xz = p[11] - p[14];
  let n = Math.hypot(xx, xy, xz) || 1;
  xx /= n; xy /= n; xz /= n;
  let yx = ox - hx, yy = oy - hy, yz = oz - hz;
  const d = yx * xx + yy * xy + yz * xz;
  yx -= d * xx; yy -= d * xy; yz -= d * xz;
  n = Math.hypot(yx, yy, yz) || 1;
  yx /= n; yy /= n; yz /= n;
  // z = x × y (the clips keep CMU's handedness: left × up = forward)
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
  f[0] = ox; f[1] = oy; f[2] = oz;
  f[3] = xx; f[4] = xy; f[5] = xz;
  f[6] = yx; f[7] = yy; f[8] = yz;
  f[9] = zx; f[10] = zy; f[11] = zz;
  return f;
}

/** Carry vector v (given in frame `from`) into frame `to`: out = R_to · R_fromᵀ · v. */
export function carry(from: Frame, to: Frame, vx: number, vy: number, vz: number, out: number[]) {
  const a = vx * from[3] + vy * from[4] + vz * from[5];
  const b = vx * from[6] + vy * from[7] + vz * from[8];
  const c = vx * from[9] + vy * from[10] + vz * from[11];
  out[0] = a * to[3] + b * to[6] + c * to[9];
  out[1] = a * to[4] + b * to[7] + c * to[10];
  out[2] = a * to[5] + b * to[8] + c * to[11];
  return out;
}

/** A point of `layer` (index i) re-attached to `base`: relative to `anchor` in the layer, carried
 *  from the layer's thorax frame into the base's, added to the base's own anchor. */
export function attach(layer: Pose, lf: Frame, bf: Frame, i: number, anchor: number[], baseAnchor: number[], out: number[]) {
  carry(lf, bf, layer[i * 3] - anchor[0], layer[i * 3 + 1] - anchor[1], layer[i * 3 + 2] - anchor[2], out);
  out[0] += baseAnchor[0]; out[1] += baseAnchor[1]; out[2] += baseAnchor[2];
  return out;
}

/**
 * Two-bone IK: from root S with bone lengths a then b, reach target T, bending towards `pole`.
 * Writes the middle joint (elbow or knee) and the end (wrist or ankle; T itself unless out of
 * reach) into `mid` and `end`.
 */
export function ik(S: number[], T: number[], a: number, b: number, pole: number[], mid: number[], end: number[]) {
  let dx = T[0] - S[0], dy = T[1] - S[1], dz = T[2] - S[2];
  let D = Math.hypot(dx, dy, dz);
  const max = (a + b) * 0.9995, min = Math.abs(a - b) + 1e-4;
  if (D < 1e-6) { dx = 0; dy = -1; dz = 0; D = 1e-6; }
  const ux = dx / D, uy = dy / D, uz = dz / D;
  const reach = Math.min(max, Math.max(min, D));
  // the bend direction: the pole, less its component along the reach
  let vx = pole[0] - S[0], vy = pole[1] - S[1], vz = pole[2] - S[2];
  const along = vx * ux + vy * uy + vz * uz;
  vx -= along * ux; vy -= along * uy; vz -= along * uz;
  let n = Math.hypot(vx, vy, vz);
  if (n < 1e-6) {
    // no usable pole: bend forward, or down if the reach itself is forward
    vx = 0; vy = Math.abs(uz) > 0.9 ? -1 : 0; vz = Math.abs(uz) > 0.9 ? 0 : 1;
    const al = vx * ux + vy * uy + vz * uz;
    vx -= al * ux; vy -= al * uy; vz -= al * uz;
    n = Math.hypot(vx, vy, vz) || 1;
  }
  vx /= n; vy /= n; vz /= n;
  const cos = (a * a + reach * reach - b * b) / (2 * a * reach);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  mid[0] = S[0] + a * (cos * ux + sin * vx);
  mid[1] = S[1] + a * (cos * uy + sin * vy);
  mid[2] = S[2] + a * (cos * uz + sin * vz);
  end[0] = S[0] + ux * reach; end[1] = S[1] + uy * reach; end[2] = S[2] + uz * reach;
}

/** Turn the face points about the neck: yaw (towards the person's left, radians), pitch (nose
 *  down, positive), roll (towards the left shoulder). */
export function turnHead(p: Pose, yaw: number, pitch: number, roll: number) {
  if (!yaw && !pitch && !roll) return;
  // pivot: a little above the shoulders' midpoint (the top of the neck)
  const px = (p[9] + p[12]) / 2, py = (p[10] + p[13]) / 2 + 0.035, pz = (p[11] + p[14]) / 2;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  for (const i of [NOSE, LEAR, REAR]) {
    let x = p[i * 3] - px, y = p[i * 3 + 1] - py, z = p[i * 3 + 2] - pz;
    // roll about z (forward): left shoulder down
    let x1 = x * cr + y * sr, y1 = -x * sr + y * cr;
    x = x1; y = y1;
    // pitch about x (left): nose down
    const y2 = y * cp - z * sp, z2 = y * sp + z * cp;
    y = y2; z = z2;
    // yaw about y (up): towards the left
    x1 = x * cy + z * sy;
    const z3 = -x * sy + z * cy;
    p[i * 3] = px + x1; p[i * 3 + 1] = py + y; p[i * 3 + 2] = pz + z3;
  }
}

/** Lean the trunk back (positive) or forward about the hips' midpoint: everything above the hips. */
export function lean(p: Pose, angle: number) {
  if (!angle) return;
  const hy = (p[28] + p[31]) / 2, hz = (p[29] + p[32]) / 2;
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let i = 0; i <= RWR; i++) {
    const y = p[i * 3 + 1] - hy, z = p[i * 3 + 2] - hz;
    p[i * 3 + 1] = hy + y * c + z * s;
    p[i * 3 + 2] = hz - y * s + z * c;
  }
}

/** Mirror a pose left for right. */
export function mirrorPose(p: Pose) {
  const swap = (a: number, b: number) => {
    for (let k = 0; k < 3; k++) { const t = p[a * 3 + k]; p[a * 3 + k] = p[b * 3 + k]; p[b * 3 + k] = t; }
  };
  swap(LEAR, REAR); swap(LSH, RSH); swap(LEL, REL); swap(LWR, RWR); swap(LHIP, RHIP); swap(LKNEE, RKNEE); swap(LANK, RANK);
  for (let i = 0; i < POINTS; i++) p[i * 3] = -p[i * 3];
}

/** Segment lengths of a pose: upper arm, forearm, thigh, shin (means of both sides). */
export function lengths(p: Pose) {
  const d = (a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
  return {
    upper: (d(LSH, LEL) + d(RSH, REL)) / 2,
    fore: (d(LEL, LWR) + d(REL, RWR)) / 2,
    thigh: (d(LHIP, LKNEE) + d(RHIP, RKNEE)) / 2,
    shin: (d(LKNEE, LANK) + d(RKNEE, RANK)) / 2,
  };
}

/** A person placed in the world: root on the floor (x, z) in metres, facing `heading` (radians,
 *  0 = away from the camera, positive = turning to the camera's right), `height` in metres. */
export interface Place { x: number; z: number; heading: number; height: number }

/**
 * The 17 COCO points in world metres (x right, y up, z away from the camera), written into
 * `out` (51 numbers). The eyes sit between the nose and the ears, a little above them.
 */
export function toWorld(p: Pose, at: Place, out: Float64Array) {
  const fx = Math.sin(at.heading), fz = Math.cos(at.heading);
  // the person's left in world terms (x right, z away): facing away, their left is the camera's left
  const lx = -fz, lz = fx;
  const h = at.height;
  for (let i = 0; i < POINTS; i++) {
    const l = p[i * 3] * h, y = p[i * 3 + 1] * h, f = p[i * 3 + 2] * h;
    const c = COCO_OF[i] * 3;
    out[c] = at.x + l * lx + f * fx;
    out[c + 1] = y;
    out[c + 2] = at.z + l * lz + f * fz;
  }
  // eyes: 42 % of the way from the nose to each ear, 3 cm up
  for (const [eye, ear] of [[1, 3], [2, 4]]) {
    for (let k = 0; k < 3; k++) out[eye * 3 + k] = out[k] + 0.42 * (out[ear * 3 + k] - out[k]);
    out[eye * 3 + 1] += 0.03;
  }
}
