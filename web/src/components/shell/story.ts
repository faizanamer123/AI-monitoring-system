/**
 * Data for the hero story ("the frame becomes a row", web/meta/COMPETITION.md signature 1).
 *
 * The stick figures are the pose model's real output for the hero photo (src/data/heroPose.json:
 * yolo11n-pose on the generated picture, 17 points per person, in photo pixels). They are drawn the
 * way the product draws them: a bone only where both ends were seen with confidence above 0.4
 * (office_monitor.py draw(), src/scripts/liveStage.ts SEEN), a head ring where the face points are,
 * a soft body under the bones. The boxes and the labels are the hand-placed ones from SLOTS.hero:
 * they show what the monitor marks; they are not detections.
 */
import pose from '../../data/heroPose.json';
import { SLOTS, type Box } from '../../data/photos';

export const W = pose.width;
export const H = pose.height;
const SEEN = 0.4;
const BONES: [number, number][] = [
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

export type Tone = Box['tone'];
/** box colours on photos (HudBox): standing is violet on photos, as the owner asked */
export const TONE: Record<Tone, { c: string; light: string }> = {
  sitting: { c: '#3987e5', light: '#8cc1f5' },
  standing: { c: '#8b5cf6', light: '#c4b5fd' },
  walking: { c: '#d95926', light: '#ff9a70' },
};

type Pt = [number, number];

export interface Figure {
  id: string;
  tone: Tone;
  /** the label in plain words, after the id */
  words: string;
  box: Box;
  bones: [Pt, Pt][];
  joints: Pt[];
  head: { x: number; y: number; r: number };
  neck: [Pt, Pt] | null;
  /** soft body width, photo pixels */
  soft: number;
  /** the figure's extent (bones and head), photo pixels */
  ext: { x1: number; y1: number; x2: number; y2: number };
  /** which printed row the figure collapses into */
  row: number;
}

/** plain words for the labels, after the person number (the monitor writes "P3 sitting | working") */
const WORDS: Record<string, string> = { P3: 'sitting · at a computer', P5: 'standing · on a call', P7: 'walking' };

/** Example rows for the paper strip: made up for this page and labelled as an example. A sit down
 *  and a leave are moments (amber); the others are what a person is doing. */
export const ROWS = [
  { time: '09:02', id: 'P3', what: 'sat down', moment: 'm-sit-down' },
  { time: '09:03', id: 'P3', what: 'at a computer' },
  { time: '09:04', id: 'P5', what: 'on a call' },
  { time: '09:05', id: 'P7', what: 'left the room', moment: 'm-exit' },
] as const;

const iou = (a: number[], b: number[]) => {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = ix * iy;
  return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter);
};

const mean = (pts: number[][]): Pt | null =>
  pts.length ? [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length] : null;

export const FIGURES: Figure[] = SLOTS.hero.boxes.map((box) => {
  const id = box.label.split(' ')[0];
  const rect = [box.x, box.y, box.x + box.w, box.y + box.h];
  const person = [...pose.people].sort((a, b) => iou(b.box, rect) - iou(a.box, rect))[0];
  const pts = person.points;
  const seen = (i: number) => pts[i][2] >= SEEN;
  const bones = BONES.filter(([a, b]) => seen(a) && seen(b)).map(([a, b]) => [[pts[a][0], pts[a][1]], [pts[b][0], pts[b][1]]] as [Pt, Pt]);
  const joints = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].filter(seen).map((i) => [pts[i][0], pts[i][1]] as Pt);

  // the head as the dashboard's live stage draws it: a ring where the face points are, sized from
  // the ears when both were seen, else from the person's height
  const [bx1, by1, bx2, by2] = person.box;
  const bh = by2 - by1;
  const byHeight = bh * 0.07;
  const r = seen(3) && seen(4)
    ? Math.max(5, Math.min(byHeight * 1.4, Math.abs(pts[3][0] - pts[4][0]) * 0.62))
    : Math.max(5, Math.min(byHeight, (bx2 - bx1) * 0.2));
  const face = mean([0, 1, 2, 3, 4].filter(seen).map((i) => pts[i]));
  const [hx, hy] = face ?? [(bx1 + bx2) / 2, by1 + r * 1.2];
  const shoulders = mean([5, 6].filter(seen).map((i) => pts[i]));
  const neck: [Pt, Pt] | null = shoulders ? [shoulders, [hx, hy + r]] : null;

  const xs = [...joints.map((p) => p[0]), hx - r, hx + r];
  const ys = [...joints.map((p) => p[1]), hy - r, hy + r];
  const ext = { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
  const row = ROWS.findIndex((rw) => rw.id === id);

  return {
    id, tone: box.tone, words: WORDS[id] ?? box.label.split(' ').slice(1).join(' '), box,
    // one skeleton style for everyone: the soft body is the same width on every figure (scaled by
    // person height, the near seated P3 read as a thick neon outline beside thin P5 and P7)
    bones, joints, head: { x: hx, y: hy, r }, neck, soft: 12, ext, row,
  };
});

/** "M x y L x y" for every bone plus the neck, as one path */
export const bonePath = (f: Figure) =>
  [...f.bones, ...(f.neck ? [f.neck] : [])].map(([a, b]) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`).join('');

/** The part of the photo a frame shows: the people and the desk, without most of the empty wall and
 *  ceiling. Frames cover it like preserveAspectRatio="xMaxYMid slice" (right edge kept, centred
 *  vertically); every frame used keeps all three people in view (aspect 0.8 to 1.5). */
export const CROP = { x: 470, y: 210, w: 1066, h: 814 };
export const VIEWBOX = `${CROP.x} ${CROP.y} ${CROP.w} ${CROP.h}`;

/** where a photo point lands in a frame showing CROP, for CSS inside the frame (a size container):
 *  left = 100cqw - ax · k, top = 50cqh + ay · k, with k = max(100cqw / CROP.w, 100cqh / CROP.h) */
export const anchor = (x: number, y: number) => ({ ax: (CROP.x + CROP.w - x).toFixed(1), ay: (y - (CROP.y + CROP.h / 2)).toFixed(1) });
