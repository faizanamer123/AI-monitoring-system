/**
 * The simulated camera: one pinhole, matched to the floor the live stage draws
 * (src/scripts/liveStage.ts, backdrop): the floor's horizon sits at 0.38 of the frame's height and
 * its perspective lines meet on the frame's centre line, so the principal point is the frame's
 * centre and the camera is tilted down just enough to put the horizon there.
 *
 *   mounted 2.6 m above the floor (a usual wall mount), vertical field of view 58° (about 89°
 *   across at 16:9), tilted down atan((0.5 - 0.38) / fy) = 7.58°, frame 1280 × 720.
 *
 * The tilt, the field of view and the horizon are fixed by the drawn floor; the height is not.
 * At 2.6 m a head 3-4 m further back shows clearly above a nearer one, so someone walking behind
 * two people standing is not a box inside theirs (the monitor drops a box that lies mostly
 * inside another, office/perception.py drop_nested). Below about 2.3 m every head sits at the
 * horizon and that walker would vanish.
 *
 * World coordinates are metres: x to the right of the camera's view, y up from the floor, z
 * away from the camera along the floor. The frame's lower edge meets the floor 3.5 m out; the
 * scene keeps everyone between about 4 m (feet at v = 0.93) and 9.5 m (v = 0.63).
 * project() returns frame fractions (u right, v down) and the depth along the optical axis.
 */
export const CAM_HEIGHT = 2.6;
export const CAM_VFOV = 58;
export const FRAME: [number, number] = [1280, 720];
export const HORIZON = 0.38;

/** focal length in frame heights and in frame widths (square pixels) */
const FY = 0.5 / Math.tan(((CAM_VFOV / 2) * Math.PI) / 180);
const FX = (FY * FRAME[1]) / FRAME[0];
/** the tilt that puts the horizon of the floor at HORIZON */
export const CAM_TILT = Math.atan((0.5 - HORIZON) / FY);
const COS = Math.cos(CAM_TILT);
const SIN = Math.sin(CAM_TILT);

/** Writes [u, v, depth] for the world point (x, y, z) into `out` at `at`; returns the depth. */
export function projectInto(x: number, y: number, z: number, out: Float64Array | number[], at = 0): number {
  const dy = y - CAM_HEIGHT;
  const down = -dy * COS - z * SIN;
  const depth = -dy * SIN + z * COS;
  const d = depth > 0.05 ? depth : 0.05;
  out[at] = 0.5 + (FX * x) / d;
  out[at + 1] = 0.5 + (FY * down) / d;
  out[at + 2] = depth;
  return depth;
}

export function project(p: [number, number, number]): [number, number, number] {
  const out = [0, 0, 0];
  projectInto(p[0], p[1], p[2], out);
  return out as [number, number, number];
}

/** The floor point (x, z) seen at frame fraction (u, v), or null above the horizon. */
export function floorAt(u: number, v: number): [number, number] | null {
  // the ray through (u, v) in camera axes, then into the world
  const rx = (u - 0.5) / FX, rd = (v - 0.5) / FY;
  // direction = right * rx + down * rd + forward * 1
  const dy = -rd * COS - SIN;
  const dz = -rd * SIN + COS;
  if (dy >= -1e-6) return null;
  const s = -CAM_HEIGHT / dy;
  return [rx * s, dz * s];
}
