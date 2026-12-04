/**
 * The monitor's present tense, as serve_dashboard.py's /api/live serves it.
 *
 * office/live.py rewrites <runs>/live/<source>.json a few times a second while a source
 * runs: who is in view this moment, their posture and activity and for how long, who is in
 * conversation with whom, the objects the activity rules use, and the 17 body points the
 * posture was read from. Boxes and points are fractions of the frame. No image ever reaches
 * the page: the live view draws stick figures from these numbers.
 *
 * The JSON is treated as untrusted: every field is checked and coerced here, and labels only
 * ever reach the DOM as text.
 */
import { ACTIVITIES, POSTURES, type Activity, type Posture } from './events.ts';

export type Box = [number, number, number, number];
export type Point = [number, number, number];

export interface LivePerson {
  id: number;
  /** false while the id is younger than the monitor's --confirm-s: shown, not counted */
  confirmed: boolean;
  posture: Posture | null;
  postureS: number;
  inViewS: number;
  activity: Activity | null;
  activityS: number | null;
  with: number[];
  /** a sit down / stand up in the last few seconds */
  moment: 'sit down' | 'stand up' | null;
  box: Box;
  points: Point[] | null;
}

export interface LiveThing { name: string; box: Box }

export interface LiveSource {
  source: string;
  session: string;
  /** a live camera (wall-clock time) rather than a video file */
  camera: boolean;
  running: boolean;
  /** no fresh write for a few seconds, or stopped */
  stale: boolean;
  /** seconds since the monitor last wrote this file, as the server measured it */
  age: number;
  /** seconds into the source */
  t: number | null;
  /** a video's length in seconds; null for a camera */
  duration: number | null;
  fps: number | null;
  size: [number, number] | null;
  people: LivePerson[];
  groups: number[][];
  things: LiveThing[];
}

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const unit = (v: unknown) => Math.min(1.5, Math.max(-0.5, num(v)));
const text = (v: unknown, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T | null =>
  (options as readonly unknown[]).includes(v) ? (v as T) : null;

function box(v: unknown): Box | null {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const [x1, y1, x2, y2] = v.map(unit);
  return x2 > x1 && y2 > y1 ? [x1, y1, x2, y2] : null;
}

function points(v: unknown): Point[] | null {
  if (!Array.isArray(v) || v.length !== 17) return null;
  return v.map((p) => (Array.isArray(p) && p.length === 3 ? [unit(p[0]), unit(p[1]), num(p[2])] : [0, 0, 0]) as Point);
}

function person(v: unknown): LivePerson | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  const b = box(p.box);
  if (!b || !Number.isInteger(p.id)) return null;
  const activity = oneOf(p.activity, ACTIVITIES);
  return {
    id: p.id as number,
    confirmed: p.confirmed !== false,
    posture: oneOf(p.posture, POSTURES),
    postureS: Math.max(0, num(p.posture_s)),
    inViewS: Math.max(0, num(p.in_view_s)),
    activity,
    activityS: activity ? Math.max(0, num(p.activity_s)) : null,
    with: Array.isArray(p.with) ? p.with.filter((i): i is number => Number.isInteger(i)) : [],
    moment: oneOf(p.moment, ['sit down', 'stand up'] as const),
    box: b,
    points: points(p.points),
  };
}

/** /api/live -> the sources it lists, running ones first. Anything malformed is skipped. */
export function parseLive(data: unknown): LiveSource[] {
  const sources = (data as { sources?: unknown })?.sources;
  if (!Array.isArray(sources)) return [];
  const out: LiveSource[] = [];
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    const d = s as Record<string, unknown>;
    const name = text(d.source);
    if (!name) continue;
    const size = Array.isArray(d.size) && d.size.length === 2 ? [num(d.size[0]), num(d.size[1])] as [number, number] : null;
    out.push({
      source: name,
      session: text(d.session),
      camera: d.camera === true,
      running: d.state === 'running',
      stale: d.stale !== false,
      age: Math.max(0, num(d.age)),
      t: typeof d.t === 'number' ? d.t : null,
      duration: typeof d.duration === 'number' && d.duration > 0 ? d.duration : null,
      fps: typeof d.fps === 'number' ? d.fps : null,
      size: size && size[0] > 0 && size[1] > 0 ? size : null,
      people: (Array.isArray(d.people) ? d.people : []).map(person).filter((p): p is LivePerson => !!p),
      groups: (Array.isArray(d.groups) ? d.groups : [])
        .filter(Array.isArray).map((g) => (g as unknown[]).filter((i): i is number => Number.isInteger(i)))
        .filter((g) => g.length >= 2),
      things: (Array.isArray(d.things) ? d.things : []).map((t) => {
        const r = t as Record<string, unknown> | null;
        const b = r ? box(r.box) : null;
        return b ? { name: text(r!.name, 40), box: b } : null;
      }).filter((t): t is LiveThing => !!t),
    });
  }
  return out.sort((a, b) => Number(a.stale) - Number(b.stale) || a.source.localeCompare(b.source, 'en', { numeric: true }));
}

export interface LiveCounts {
  inView: number;
  /** ids the monitor has not confirmed yet */
  arriving: number;
  sitting: number;
  standing: number;
  walking: number;
  /** posture not readable right now */
  unreadable: number;
  working: number;
  using_phone: number;
  on_call: number;
  /** people in a conversation */
  talking: number;
  /** conversations (groups of two or more) */
  conversations: number;
}

export function countsOf(source: LiveSource): LiveCounts {
  const people = source.people.filter((p) => p.confirmed);
  const count = (f: (p: LivePerson) => boolean) => people.filter(f).length;
  const ids = new Set(people.map((p) => p.id));
  return {
    inView: people.length,
    arriving: source.people.length - people.length,
    sitting: count((p) => p.posture === 'sitting'),
    standing: count((p) => p.posture === 'standing'),
    walking: count((p) => p.posture === 'walking'),
    unreadable: count((p) => p.posture === null),
    working: count((p) => p.activity === 'working'),
    using_phone: count((p) => p.activity === 'using_phone'),
    on_call: count((p) => p.activity === 'on_call'),
    talking: count((p) => p.with.length > 0),
    conversations: source.groups.filter((g) => g.filter((i) => ids.has(i)).length >= 2).length,
  };
}

/* ------------------------------------------------------------------ the simulated view */

// COCO-17 body points of a person of height 1 standing on (0, 0), facing the camera; the
// person's left is +x. Sitting is the front view of someone on a chair, knees towards us.
const STAND: [number, number][] = [
  [0, -0.93], [0.02, -0.95], [-0.02, -0.95], [0.045, -0.94], [-0.045, -0.94],
  [0.11, -0.81], [-0.11, -0.81], [0.14, -0.62], [-0.14, -0.62], [0.15, -0.45], [-0.15, -0.45],
  [0.075, -0.5], [-0.075, -0.5], [0.08, -0.27], [-0.08, -0.27], [0.085, 0], [-0.085, 0],
];
const SIT: [number, number][] = [
  [0, -0.72], [0.02, -0.74], [-0.02, -0.74], [0.045, -0.73], [-0.045, -0.73],
  [0.11, -0.6], [-0.11, -0.6], [0.16, -0.44], [-0.16, -0.44], [0.09, -0.35], [-0.09, -0.35],
  [0.08, -0.3], [-0.08, -0.3], [0.13, -0.25], [-0.13, -0.25], [0.11, 0], [-0.11, 0],
];

interface Pose { posture: Posture; activity: Activity | null; phase: number; turn: number }

/** Body points for a pose, scaled to `height` (a fraction of the frame) at feet (x, y). */
export function bodyPoints(x: number, y: number, height: number, aspect: number, pose: Pose): Point[] {
  const base = pose.posture === 'sitting' ? SIT : STAND;
  const pts = base.map(([px, py]) => [px, py] as [number, number]);
  const sway = Math.sin(pose.phase * 0.9) * 0.006;
  if (pose.posture === 'walking') {
    const s = Math.sin(pose.phase);
    pts[13][0] += 0.05 * s; pts[15][0] += 0.11 * s; pts[14][0] -= 0.05 * s; pts[16][0] -= 0.11 * s;
    pts[15][1] -= Math.max(0, s) * 0.03; pts[16][1] -= Math.max(0, -s) * 0.03;
    pts[9][0] -= 0.06 * s; pts[10][0] += 0.06 * s; pts[7][0] -= 0.03 * s; pts[8][0] += 0.03 * s;
  }
  if (pose.activity === 'on_call') { pts[10] = [-0.06, base === SIT ? -0.7 : -0.91]; pts[8] = [-0.15, base === SIT ? -0.58 : -0.78]; }
  if (pose.activity === 'using_phone') {
    const chest = base === SIT ? -0.47 : -0.6;
    pts[9] = [0.035, chest]; pts[10] = [-0.035, chest]; pts[7] = [0.15, chest + 0.12]; pts[8] = [-0.15, chest + 0.12];
    pts[0][1] += 0.015;
  }
  if (pose.activity === 'working') { pts[9] = [0.07, -0.37 + sway]; pts[10] = [-0.07, -0.37 - sway]; }
  // the head turns towards whoever they are talking to
  for (const i of [0, 1, 2]) pts[i][0] += pose.turn * 0.03;
  return pts.map(([px, py], i) => [x + (px / aspect) * height + (i < 5 ? sway : 0), y + py * height + (i < 11 ? sway : 0), 0.9]);
}

function boxOf(pts: Point[], pad: number): Box {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad * 1.6, Math.max(...xs) + pad, Math.max(...ys) + pad * 0.4];
}

const CYCLE = 48;
const ASPECT = 16 / 9;
/** seconds into the sample run at which the simulated live view starts (sample.ts: 15 min) */
const NOW_T = 600;

/**
 * A SIMULATED live view for the sample data: five people on a 48-second loop, following the
 * monitor's rules (working only while seated, a sit down / stand up when posture flips, two
 * standing people facing each other in conversation, someone walking across). Never a
 * recording; the page labels it as simulated.
 */
export function simulatedLive(seconds: number): LiveSource {
  const c = ((seconds % CYCLE) + CYCLE) % CYCLE;
  const people: LivePerson[] = [];
  const things: LiveThing[] = [
    { name: 'laptop', box: [0.165, 0.6, 0.265, 0.665] },
    { name: 'laptop', box: [0.735, 0.6, 0.835, 0.665] },
  ];
  const add = (id: number, x: number, y: number, h: number, pose: Pose, extra: Partial<LivePerson>) => {
    const pts = bodyPoints(x, y, h, ASPECT, pose);
    people.push({
      id, confirmed: true, posture: pose.posture, postureS: 0, inViewS: 0, activity: pose.activity, activityS: null,
      with: [], moment: null, box: boxOf(pts, 0.018), points: pts, ...extra,
    });
  };

  // The simulated "now" sits ten minutes into the sample's 15-minute run (NOW_T), and every time in
  // view started inside that run, so Right now never contradicts the run summarised below it.
  // P1 at the left desk, at the computer the whole time
  add(1, 0.215, 0.79, 0.42, { posture: 'sitting', activity: 'working', phase: seconds * 1.3, turn: 0 },
    { postureS: 470 + seconds, inViewS: 545 + seconds, activityS: 300 + seconds });
  // P2 at the right desk: phone, then the computer, stands up for a call, sits back down
  const up = c >= 30 && c < 40;
  const p2: Activity | null = up ? 'on_call' : c < 14 ? 'using_phone' : c >= 16 ? 'working' : null;
  add(2, 0.785, up ? 0.88 : 0.79, up ? 0.52 : 0.42, { posture: up ? 'standing' : 'sitting', activity: p2, phase: seconds * 1.1, turn: 0 }, {
    postureS: up ? c - 30 : c >= 40 ? c - 40 : 380 + c,
    inViewS: 590 + seconds,
    activityS: p2 === 'using_phone' ? 8 + c : p2 === 'working' ? (c >= 40 ? c - 40 : c - 16) : p2 === 'on_call' ? c - 30 : null,
    moment: c >= 30 && c < 34 ? 'stand up' : c >= 40 && c < 44 ? 'sit down' : null,
  });
  if (p2 === 'using_phone') things.push({ name: 'cell phone', box: [0.772, 0.52, 0.798, 0.565] });
  if (p2 === 'on_call') things.push({ name: 'cell phone', box: [0.79, 0.37, 0.81, 0.42] });
  // P4 and P5 standing together in the middle, facing each other
  // the two standing near the middle are a step closer to the camera than the desks, not a giant's stride
  add(4, 0.445, 0.93, 0.55, { posture: 'standing', activity: null, phase: seconds * 0.8, turn: -1 },
    { postureS: 95 + seconds, inViewS: 140 + seconds, with: [5] });
  add(5, 0.548, 0.925, 0.54, { posture: 'standing', activity: null, phase: seconds * 0.8 + 2, turn: 1 },
    { postureS: 88 + seconds, inViewS: 132 + seconds, with: [4] });
  // P7 walks across the back of the room for the first sixteen seconds of each loop
  if (c >= 2 && c < 16) {
    const x = -0.02 + ((c - 2) / 14) * 1.04;
    add(7, x, 0.62, 0.36, { posture: 'walking', activity: null, phase: seconds * 7, turn: 0 },
      { postureS: c - 2, inViewS: c - 2, confirmed: c >= 5 });
  }
  return {
    source: 'sample-cam-A', session: 'sample', camera: false, running: true, stale: false, age: 0,
    t: NOW_T + seconds, duration: null, fps: 9.6, size: [1280, 720], people, groups: [[4, 5]], things,
  };
}
