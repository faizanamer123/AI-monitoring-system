/**
 * Stick figures in the monitor's own vocabulary: COCO-17 keypoints joined by the
 * SKELETON pairs from office/perception.py, a box coloured by posture and a
 * "P3 sitting | working" label. Used by every illustration on the site.
 *
 * Keypoints are in a 100-unit-tall local frame (hip centre near y=0, head near y=-50);
 * place() scales and moves them into a scene.
 */
export type Pt = [number, number];
export type Posture = 'sitting' | 'standing' | 'walking';

// office/perception.py SKELETON, by keypoint index
export const SKELETON: [number, number][] = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

// on-ink series colours: the illustrations always sit on the ink background
export const POSTURE_COLOR: Record<Posture, string> = { sitting: '#3987e5', standing: '#8b5cf6', walking: '#d95926' };

function body(head: Pt, rest: Pt[]): Pt[] {
  const [hx, hy] = head;
  return [[hx - 2, hy + 1], [hx - 4, hy - 2], [hx + 1, hy - 2], [hx - 7, hy], [hx + 5, hy], ...rest];
}

/** Body points 5..16: L/R shoulder, elbow, wrist, hip, knee, ankle. */
export const POSES: Record<string, { posture: Posture; pts: Pt[] }> = {
  standing: { posture: 'standing', pts: body([0, -60], [[9, -44], [-9, -44], [12, -22], [-12, -22], [12, -2], [-12, -2], [7, 0], [-7, 0], [8, 26], [-8, 26], [8, 50], [-8, 50]]) },
  walking: { posture: 'walking', pts: body([2, -60], [[10, -44], [-6, -44], [18, -24], [-12, -26], [20, -6], [-16, -8], [7, 0], [-5, 0], [20, 22], [-12, 22], [24, 48], [-22, 46]]) },
  sitting: { posture: 'sitting', pts: body([-4, -58], [[8, -42], [-8, -42], [-4, -20], [-14, -22], [-20, -14], [-28, -15], [8, 0], [-2, 0], [-22, 2], [-30, 2], [-22, 28], [-30, 28]]) },
  onCall: { posture: 'standing', pts: body([0, -60], [[9, -44], [-9, -44], [18, -30], [-12, -22], [8, -58], [-12, -2], [7, 0], [-7, 0], [8, 26], [-8, 26], [8, 50], [-8, 50]]) },
  phoneInHand: { posture: 'standing', pts: body([0, -60], [[9, -44], [-9, -44], [14, -24], [-14, -24], [4, -30], [-4, -30], [7, 0], [-7, 0], [8, 26], [-8, 26], [8, 50], [-8, 50]]) },
  sittingDown: { posture: 'sitting', pts: body([-2, -54], [[9, -40], [-7, -40], [8, -18], [-10, -20], [4, -4], [-14, -6], [8, 2], [-4, 2], [-12, 10], [-20, 12], [-12, 34], [-20, 36]]) },
};

export interface Placed {
  pts: Pt[];
  box: { x: number; y: number; w: number; h: number };
  head: Pt;
}

/** Scale (units → px) and move a pose; box padded like the tracker's. */
export function place(name: keyof typeof POSES, x: number, y: number, scale = 1, mirror = false): Placed {
  const pts = POSES[name].pts.map(([px, py]) => [x + (mirror ? -px : px) * scale, y + py * scale] as Pt);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = 7 * scale;
  const x1 = Math.min(...xs) - pad, x2 = Math.max(...xs) + pad;
  const y1 = Math.min(...ys) - 11 * scale, y2 = Math.max(...ys) + 5 * scale;
  return { pts, box: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, head: [pts[0][0] + 2 * scale * (mirror ? -1 : 1), pts[0][1] - 1 * scale] };
}
