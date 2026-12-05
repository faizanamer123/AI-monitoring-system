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
import { simulatedLabels, simulatedScene } from './sim/scene.ts';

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
  /** the part of the camera's frame to show, [u0, v0, u1, v1] in frame fractions; a real
   *  monitor sends none, so its whole frame is shown */
  view?: [number, number, number, number];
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

/**
 * A SIMULATED live view for the sample data (src/lib/sim/): five people on a 96-second loop,
 * moving with captured human motion (the CMU Graphics Lab Motion Capture Database), seen through
 * one camera and reported the way the monitor reports them: body points with confidences and the
 * pose model's own jitter, tracker boxes, and labels that follow the monitor's rules and delays
 * (working only while seated, a sit down / stand up when posture flips, two people standing
 * turned to each other in conversation, someone walking across). Never a recording; the page
 * labels it as simulated.
 *
 * `seconds` is the story's clock; `motion` the clock of the ambient motion (gestures, typing),
 * the same unless a caller plays the story faster than life (the landing's teaser).
 */
export function simulatedLive(seconds: number, motion = seconds): LiveSource {
  return simulatedScene(seconds, motion);
}

/** The simulated view's labels alone, without body points: cheap, for working out its loop. */
export function simulatedStates(seconds: number): LiveSource {
  return simulatedLabels(seconds);
}
