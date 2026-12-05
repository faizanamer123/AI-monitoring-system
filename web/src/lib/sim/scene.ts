/**
 * The simulated office, as a pure function of time: five people on a 96-second loop, moving with
 * captured human motion (motion.ts, layers.ts), seen through the camera (camera.ts) and reported
 * the way the monitor reports them (observe.ts): 17 points with confidences, a tracker box, the
 * posture and activity labels with the monitor's own delays, conversation partners, sit down /
 * stand up moments, and the objects its rules use.
 *
 * The label timings were read off office_monitor.Rules run over these same points. After any rule
 * change in office/, run `.venv/bin/python web/scripts/sample_rules.py`: it replays the rules over
 * the sample and fails when the two disagree, so the sample never shows what the monitor would not.
 *
 *   P1  sits at the left desk, three-quarter to the camera, working all loop: typing, the mouse,
 *       a sip from a cup, one stretch; glances up when P7 comes in.
 *   P2  sits at the right desk: texts (0-11 s), puts the phone down and works; the phone rings
 *       (about 26.6 s): picks it up, stands, walks round the chair to the window while on the
 *       call, stands there, walks back, sits (about 45 s), puts the phone down and works again,
 *       and picks the phone up once more at the end of the loop.
 *   P4, P5  stand talking in the middle, about a metre apart, each turned some 60 degrees from
 *       the camera towards the other: CMU's two-person recording (18_08 + 19_08), looped. In the
 *       quiet second half P5 leaves the conversation (56 s), walks to the back of the room, waits
 *       there in a relaxed stance (CMU 82_08) while P4 watches, walks back and rejoins P4 (about
 *       73 s); the monitor ends the conversation at 58.6 s and starts it again at 75.9 s.
 *   P7  comes in at the back right at 2 s, is confirmed at 5 s, walks across the back and leaves
 *       at the left edge.
 *
 * Every frame carries `view`, the part of the camera's frame the sample shows (its people about
 * 1.4 times larger); everyone stays inside it, P2's window spot included.
 *
 * Two clocks: `seconds` drives the story (who does what, the labels); `motion` drives the
 * ambient motion (gestures, typing, the conversation). They are the same on the dashboard; the
 * landing's teaser plays the story faster in quiet stretches but keeps the motion at its own
 * speed, so nobody gestures at four times the speed of life.
 */
import type { Activity, Posture } from '../events.ts';
import type { LivePerson, LiveSource, LiveThing } from '../live.ts';
import { applyUpper, base, clipSource, DESK, type Entry, keys, mouse, phoneOnDesk, rest, sip, stretch, type Source } from './layers.ts';
import { clip, turnTo, Walk } from './motion.ts';
import { smoothstep } from './noise.ts';
import { boundsOf, observe } from './observe.ts';
import { projectInto } from './camera.ts';
import { lean, mirrorPose, mix, type Place, pose, type Pose, RHIP, LHIP, toWorld, turnHead } from './rig.ts';

export const CYCLE = 96;
/** seconds into the sample's 15-minute run at which the simulated "now" starts (sample.ts) */
const NOW_T = 600;
const deg = (d: number) => (d * Math.PI) / 180;

/* ------------------------------------------------------------------ the room (metres) */

type Seat = Place;
const SEAT1: Seat = { x: -2.05, z: 4.2, heading: deg(122), height: 1.7 };
const SEAT2: Seat = { x: 2.25, z: 4.4, heading: deg(238), height: 1.78 };
const AT4: Place = { x: -0.44, z: 4.9, heading: deg(118), height: 1.64 };
const AT5: Place = { x: 0.5, z: 4.9, heading: deg(242), height: 1.8 };
const P7_HEIGHT = 1.75;
/** the window spot P2 walks to on the call, and the way it faces */
const WINDOW: [number, number] = [3.7, 6.2];

/** A point in a seat's own frame (x left, z forward, metres) in the room. */
function inRoom(s: Place, l: number, f: number): [number, number] {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  return [s.x + l * -fz + f * fx, s.z + l * fx + f * fz];
}

/** The laptop on a seat's desk, as the camera sees it. */
function laptop(s: Place): LiveThing {
  const c: number[][] = [];
  for (const l of [-0.18, 0.18]) {
    for (const f of [0.44, 0.68]) { const [x, z] = inRoom(s, l, f); c.push([x, DESK, z]); }
    const [x, z] = inRoom(s, l, 0.71);
    c.push([x, DESK + 0.23, z]);
  }
  return { name: 'laptop', box: boundsOf(c) };
}
const LAPTOPS = [laptop(SEAT1), laptop(SEAT2)];

/* ------------------------------------------------------------------ bodies */

interface Body { pose: Pose; place: Place; phone: number[] | null }
const newBody = (): Body => ({ pose: pose(), place: { x: 0, z: 0, heading: 0, height: 1.7 }, phone: null });

/** where a clip's pelvis stands and which way the hips face, at its first or last frame */
function clipEnds(name: 'standup' | 'sitdown', last: boolean) {
  const c = clip(name), p = pose();
  c.frameAt(last ? c.n - 1 : 0, p);
  const l = (p[LHIP * 3] + p[RHIP * 3]) / 2, f = (p[LHIP * 3 + 2] + p[RHIP * 3 + 2]) / 2;
  const dl = p[LHIP * 3] - p[RHIP * 3], df = p[LHIP * 3 + 2] - p[RHIP * 3 + 2];
  return { l, f, yaw: Math.atan2(-df, dl) };
}

/* P2's story, worked out once: the walks start where the clips end and end where they start.
   Up from the desk, round the chair to the window, on the call there, back the same way, down
   into the chair. The walks are brisk and mostly across the picture, as the
   monitor needs a clear 1 torso length a second (or a clear change of size) to call it walking. */
const T_STAND = 29.4;
const P2_H = SEAT2.height;
const up = clipEnds('standup', true), down = clipEnds('sitdown', false);
const standSpot = inRoom(SEAT2, up.l * P2_H, up.f * P2_H);
const sitSpot = inRoom(SEAT2, down.l * P2_H, down.f * P2_H);
const walkA = new Walk({
  points: [standSpot, inRoom(SEAT2, -0.5, 0.34), inRoom(SEAT2, -0.72, -0.25), inRoom(SEAT2, -0.5, -0.95), WINDOW],
  speed: 1.05, height: P2_H, face: SEAT2.heading - up.yaw, endFace: deg(76), turn: 0.9, phase: 0.22,
});
const T_WALK_A = T_STAND + clip('standup').seconds - 0.1;
const T_CALL = T_WALK_A + walkA.duration;
const T_BACK = T_CALL + 4.4;
const atWindow = walkA.placeAt(walkA.duration, { x: 0, z: 0, heading: 0, height: P2_H });
const walkB = new Walk({
  points: [WINDOW, inRoom(SEAT2, -0.5, -0.95), inRoom(SEAT2, -0.72, -0.25), inRoom(SEAT2, -0.5, 0.34), sitSpot],
  speed: 1.05, height: P2_H, face: deg(76), endFace: SEAT2.heading - down.yaw, turn: 1.0, phase: 0.72,
});
const T_SIT = T_BACK + walkB.duration;
const T_SEATED = T_SIT + clip('sitdown').seconds;

type Seg = { t0: number; fade: number; eval: (c: number, m: number, out: Pose, place: Place) => void };
const seatedSeg = (seat: Seat, offset: number, flip: boolean) => (_c: number, m: number, out: Pose, place: Place) => {
  clip('seated').at(m + offset, out);
  if (flip) mirrorPose(out);
  Object.assign(place, seat);
};
const clipSeg = (name: 'standup' | 'sitdown', t0: number, seat: Seat) => (c: number, _m: number, out: Pose, place: Place) => {
  clip(name).at(Math.max(0, c - t0), out);
  Object.assign(place, seat);
};
const walkSeg = (w: Walk, t0: number) => (c: number, _m: number, out: Pose, place: Place) => { w.pose(c - t0, out, place); };
const callSeg = (spot: () => Place) => (_c: number, m: number, out: Pose, place: Place) => {
  clip('call').at(m + 2.0, out);
  Object.assign(place, spot());
};
const P2_BASE: Seg[] = [
  { t0: -Infinity, fade: 0, eval: seatedSeg(SEAT2, 2.1, true) },
  { t0: T_STAND, fade: 0.45, eval: clipSeg('standup', T_STAND, SEAT2) },
  { t0: T_WALK_A, fade: 0.35, eval: walkSeg(walkA, T_WALK_A) },
  { t0: T_CALL, fade: 0.5, eval: callSeg(() => atWindow) },
  { t0: T_BACK, fade: 0.5, eval: walkSeg(walkB, T_BACK) },
  { t0: T_SIT, fade: 0.35, eval: clipSeg('sitdown', T_SIT, SEAT2) },
  { t0: T_SEATED, fade: 0.45, eval: seatedSeg(SEAT2, 2.1, true) },
];

const tmpA = pose(), tmpB = pose();
const placeA: Place = { x: 0, z: 0, heading: 0, height: 1.7 }, placeB: Place = { x: 0, z: 0, heading: 0, height: 1.7 };

/** A base track at time c: the segment in force, crossfaded with its neighbour near a boundary. */
function baseAt(track: Seg[], c: number, m: number, out: Body) {
  let k = 0;
  for (let i = 0; i < track.length; i++) if (track[i].t0 <= c) k = i;
  const seg = track[k], next = track[k + 1];
  seg.eval(c, m, out.pose, out.place);
  // the boundary nearest c, and how far through its crossfade we are
  let other: Seg | null = null, w = 0;
  if (next && c > next.t0 - next.fade / 2) { other = next; w = smoothstep(next.t0 - next.fade / 2, next.t0 + next.fade / 2, c); }
  else if (k > 0 && c < seg.t0 + seg.fade / 2) { other = track[k - 1]; w = 1 - smoothstep(seg.t0 - seg.fade / 2, seg.t0 + seg.fade / 2, c); }
  if (!other || w <= 0) return;
  // blend: this segment towards the other by w
  other.eval(c, m, tmpB, placeB);
  copyPlace(out.place, placeA);
  tmpA.set(out.pose);
  mix(tmpA, tmpB, w, out.pose);
  out.place.x = placeA.x + (placeB.x - placeA.x) * w;
  out.place.z = placeA.z + (placeB.z - placeA.z) * w;
  out.place.heading = turnTo(placeA.heading, placeB.heading, w);
}
const copyPlace = (a: Place, b: Place) => { b.x = a.x; b.z = a.z; b.heading = a.heading; b.height = a.height; };

/* upper-body tracks */
const texting = clipSource('texting', true, 'hands');
const callHold: Source = (() => {
  const src = clipSource('call', true, 'ear', 2.0);
  return (c, out) => {
    src(c, out);
    // the hand holds the phone to the ear: the wrist a hand's length under it, a little forward
    // and out (the clip's own wrist hangs lower than the monitor's 0.5-torso "hand at the head")
    const f = out.face, bf = c.bf, h = c.h;
    for (let i = 0; i < 3; i++) out.wr[1][i] = f[6 + i] - bf[6 + i] * (0.115 / h) + bf[9 + i] * (0.03 / h) - bf[3 + i] * (0.035 / h);
  };
})();
const pickup = clipSource('pickup', false, 'right', 0.9);
const putdown = clipSource('putdown', false, 'right', 0);
const T_PUTDOWN = T_SEATED + 0.3;

const P1_UPPER: Entry[] = [
  { t: 0, src: keys, parts: 'LRH' },
  { t: 7, src: mouse, parts: 'R' },
  { t: 18, src: keys, parts: 'R' },
  { t: 22.5, src: rest, parts: 'LRH', fade: 0.8 },
  { t: 27, src: keys, parts: 'LRH', fade: 0.8 },
  { t: 33, src: sip, parts: 'R', fade: 0.3 },
  { t: 36.8, src: mouse, parts: 'R' },
  { t: 50, src: keys, parts: 'R' },
  { t: 55, src: rest, parts: 'LRH', fade: 0.8 },
  { t: 57.6, src: stretch, parts: 'LR', fade: 0.2 },
  { t: 61, src: keys, parts: 'LRH', fade: 0.8 },
  { t: 68, src: mouse, parts: 'R' },
  { t: 80, src: keys, parts: 'R' },
  { t: 88, src: rest, parts: 'LRH', fade: 0.8 },
  { t: 91, src: keys, parts: 'LRH', fade: 0.8 },
];
const P2_UPPER: Entry[] = [
  { t: 0, src: texting, parts: 'LRH' },
  { t: 10.8, src: phoneOnDesk, parts: 'LRH', fade: 0.7 },
  { t: 11.9, src: keys, parts: 'LRH', fade: 0.6 },
  { t: 19.5, src: mouse, parts: 'R' },
  { t: 24.5, src: keys, parts: 'R' },
  { t: 26.6, src: phoneOnDesk, parts: 'R', fade: 0.6 },
  { t: 27.2, src: pickup, parts: 'RH', fade: 0.4 },
  { t: 27.9, src: callHold, parts: 'RH', fade: 0.5 },
  { t: 27.4, src: rest, parts: 'L', fade: 0.6 },
  { t: T_STAND - 0.1, src: base, parts: 'L', fade: 0.5 },
  { t: T_PUTDOWN, src: putdown, parts: 'RH', fade: 0.5 },
  { t: T_SEATED + 0.2, src: keys, parts: 'L', fade: 0.6 },
  { t: T_PUTDOWN + 1.3, src: keys, parts: 'LRH', fade: 0.6 },
  { t: 60, src: mouse, parts: 'R' },
  { t: 69, src: keys, parts: 'R' },
  { t: 76, src: rest, parts: 'LRH', fade: 0.8 },
  { t: 79, src: keys, parts: 'LRH', fade: 0.8 },
  { t: 85, src: mouse, parts: 'R' },
  { t: 90.5, src: keys, parts: 'R' },
  { t: 93.4, src: phoneOnDesk, parts: 'R', fade: 0.6 },
  { t: 94.2, src: texting, parts: 'LRH', fade: 0.8 },
].sort((a, b) => a.t - b.t);

/* ------------------------------------------------------------------ the people, posed */

const bodies = { 1: newBody(), 2: newBody(), 4: newBody(), 5: newBody(), 7: newBody() } as Record<number, Body>;

function poseP1(c: number, m: number): Body {
  const b = bodies[1];
  seatedSeg(SEAT1, 0, false)(c, m, b.pose, b.place);
  // the stretch leans the trunk back with it
  const s = (((m % CYCLE) + CYCLE) % CYCLE) - 57.6;
  lean(b.pose, deg(13) * smoothstep(0, 1, s) * (1 - smoothstep(2.2, 3.2, s)));
  b.phone = applyUpper(P1_UPPER, m, CYCLE, m, b.pose, SEAT1.height);
  // a glance up at whoever comes in at the back (P7, 3.5-7.5 s)
  const g = smoothstep(3.4, 4.2, c) * (1 - smoothstep(6.8, 7.6, c));
  if (g > 0) turnHead(b.pose, deg(46) * g, deg(-8) * g, 0);
  // a sip tilts the head back a little
  const q = (((m % CYCLE) + CYCLE) % CYCLE) - 33;
  const tilt = smoothstep(0.6, 1.1, q) * (1 - smoothstep(2.3, 2.9, q));
  if (tilt > 0) turnHead(b.pose, 0, deg(-12) * tilt, 0);
  return b;
}

function poseP2(c: number, m: number): Body {
  const b = bodies[2];
  baseAt(P2_BASE, c, m, b);
  b.phone = applyUpper(P2_UPPER, c, CYCLE, m, b.pose, P2_H);
  return b;
}

/* P5's beat in the quiet second half: ends the conversation, turns away and walks to the back
   of the room, stands there a while (CMU 82_08's relaxed stance), walks back and rejoins P4, who
   waits in the same stance meanwhile, watching. Both wrap at 96 s talking, as they began. */
const T5_LEAVE = 56;
const BACK5: [number, number] = [2.9, 7.6];
const FACE_BACK = deg(18);
const walk5out = new Walk({
  points: [[AT5.x, AT5.z], [1.2, 5.55], [2.2, 6.65], BACK5],
  speed: 1.25, height: AT5.height, face: AT5.heading, endFace: FACE_BACK, turn: 1.0, phase: 0.22,
});
const T5_STAND = T5_LEAVE + walk5out.duration;
const T5_RETURN = T5_STAND + 10;
const walk5back = new Walk({
  points: [BACK5, [2.2, 6.65], [1.2, 5.55], [AT5.x, AT5.z]],
  speed: 1.25, height: AT5.height, face: FACE_BACK, endFace: AT5.heading, turn: 1.0, phase: 0.72,
});
const T5_JOIN = T5_RETURN + walk5back.duration;
const atBack: Place = { x: BACK5[0], z: BACK5[1], heading: FACE_BACK, height: AT5.height };

const talkSeg = (id: 4 | 5) => (_c: number, m: number, out: Pose, place: Place) => {
  // the two clips were recorded together: one clock for both keeps their turns in step
  clip(id === 4 ? 'talkA' : 'talkB').at(m + 3.0, out);
  Object.assign(place, id === 4 ? AT4 : AT5);
};
const idleSeg = (at: Place, offset: number, flip: boolean) => (_c: number, m: number, out: Pose, place: Place) => {
  clip('idle').at(m + offset, out);
  if (flip) mirrorPose(out);
  Object.assign(place, at);
};
const P5_BASE: Seg[] = [
  { t0: -Infinity, fade: 0, eval: talkSeg(5) },
  { t0: T5_LEAVE, fade: 0.5, eval: walkSeg(walk5out, T5_LEAVE) },
  { t0: T5_STAND, fade: 0.6, eval: idleSeg(atBack, 1.3, false) },
  { t0: T5_RETURN, fade: 0.5, eval: walkSeg(walk5back, T5_RETURN) },
  { t0: T5_JOIN, fade: 0.7, eval: talkSeg(5) },
];
const P4_BASE: Seg[] = [
  { t0: -Infinity, fade: 0, eval: talkSeg(4) },
  { t0: T5_LEAVE + 1.4, fade: 1.2, eval: idleSeg(AT4, 3.9, true) },
  { t0: T5_JOIN - 0.4, fade: 1.0, eval: talkSeg(4) },
];

/** Where P5 stands (roughly; for P4's eyes to follow), at story time c. */
function whereIs5(c: number, out: Place): Place {
  if (c >= T5_LEAVE && c < T5_STAND) return walk5out.placeAt(c - T5_LEAVE, out);
  if (c >= T5_STAND && c < T5_RETURN) return Object.assign(out, atBack);
  if (c >= T5_RETURN && c < T5_JOIN) return walk5back.placeAt(c - T5_RETURN, out);
  return Object.assign(out, AT5);
}
const seen5: Place = { x: 0, z: 0, heading: 0, height: 1.7 };

function posePair(id: 4 | 5, c: number, m: number): Body {
  const b = bodies[id];
  baseAt(id === 4 ? P4_BASE : P5_BASE, c, m, b);
  // each body is turned from facing the other towards the camera; the head turns back to them.
  // P4 keeps an eye on P5 throughout, wherever P5 is; P5 turns to P4 while they talk
  if (id === 4) {
    whereIs5(c, seen5);
    const to = Math.atan2(seen5.x - b.place.x, seen5.z - b.place.z);
    const yaw = Math.atan2(Math.sin(b.place.heading - to), Math.cos(b.place.heading - to));
    turnHead(b.pose, Math.max(-1.1, Math.min(1.1, yaw * 0.8)), 0, 0);
  } else {
    const talking = 1 - smoothstep(T5_LEAVE - 0.2, T5_LEAVE + 0.5, c) + smoothstep(T5_JOIN - 0.5, T5_JOIN + 0.3, c);
    if (talking > 0) turnHead(b.pose, deg(-22) * Math.min(1, talking), 0, 0);
  }
  b.phone = null;
  return b;
}

const P7_START = 2;
const walk7 = new Walk({
  points: [[5.7, 9.7], [3.6, 9.05], [0.3, 8.7], [-3.2, 8.2], [-6.4, 6.9], [-9.6, 5.9]],
  speed: 1.17, from: 0.55, to: 1.17, accel: 1.2, height: P7_HEIGHT, phase: 0.1,
});
function poseP7(c: number): Body | null {
  if (c < P7_START || c > P7_START + walk7.duration) return null;
  const b = bodies[7];
  walk7.pose(c - P7_START, b.pose, b.place);
  // the head leads the body a little into the curve
  const ahead = walk7.placeAt(Math.min(walk7.duration, c - P7_START + 0.3), { x: 0, z: 0, heading: 0, height: P7_HEIGHT });
  turnHead(b.pose, Math.max(-0.4, Math.min(0.4, -(ahead.heading - b.place.heading))), 0, 0);
  b.phone = null;
  return b;
}

/* ------------------------------------------------------------------ labels (the monitor's delays) */

type Step<T> = [number, T];
/** the label in force at c, and when it began (looking back into the loop before if need be) */
function stepAt<T>(steps: Step<T>[], c: number): [T, number] {
  let k = steps.length - 1;
  for (let i = 0; i < steps.length; i++) if (steps[i][0] <= c) k = i;
  const began = steps[k][0] <= c ? steps[k][0] : steps[k][0] - CYCLE;
  return [steps[k][1], began];
}

// Each table lists only real changes: before its first entry the last one (from the loop before)
// is still in force, so a duration counts from that change, never from the loop's start.
// The change times are the monitor's own: office_monitor.Rules run over these very points and
// boxes (posture votes over 1 s, standing and walking count as one upright state for moments,
// an activity is shown once it has lasted 2 s, a moment for 4 s).
const P2_POSTURE: Step<Posture>[] = [[31.0, 'standing'], [32.6, 'walking'], [34.3, 'standing'], [40.9, 'walking'], [43.3, 'standing'], [46.4, 'sitting']];
const P2_ACTIVITY: Step<Activity | null>[] = [[0.5, 'using_phone'], [12.9, null], [14.9, 'working'], [27.6, null], [31.0, 'on_call'], [47.7, null], [51.0, 'working'], [94.4, null]];
const P2_MOMENTS: Step<'sit down' | 'stand up'>[] = [[31.6, 'stand up'], [47.4, 'sit down']];
const P5_POSTURE: Step<Posture>[] = [[57.1, 'walking'], [59.3, 'standing'], [70.9, 'walking'], [73.5, 'standing']];
/** P4 and P5 in conversation (the monitor's view of it: it ends and starts on its own votes) */
const PAIR: Step<boolean>[] = [[58.6, false], [75.9, true]];
/** the part of the camera's frame the sample shows: its people about 1.4 times larger */
const VIEW: [number, number, number, number] = [0.14, 0.28, 0.86, 1.0];

/* ------------------------------------------------------------------ the frame */

const world = new Float64Array(51);
const SEEDS: Record<number, number> = { 1: 11, 2: 23, 4: 37, 5: 41, 7: 53 };

function seen(id: number, b: Body, m: number) {
  toWorld(b.pose, b.place, world);
  return observe(world, b.place.heading, b.place.height, SEEDS[id], m);
}

function phoneThing(b: Body, style: 'ear' | 'hands'): LiveThing | null {
  if (!b.phone) return null;
  const h = b.place.height, fx = Math.sin(b.place.heading), fz = Math.cos(b.place.heading);
  const l = b.phone[0] * h, y = b.phone[1] * h, f = b.phone[2] * h;
  const x = b.place.x + l * -fz + f * fx, z = b.place.z + l * fx + f * fz;
  const w = style === 'ear' ? 0.045 : 0.06, tall = style === 'ear' ? 0.075 : 0.05;
  return { name: 'cell phone', box: boundsOf([[x - w, y - tall, z - w], [x + w, y + tall, z + w], [x - w, y + tall, z + w], [x + w, y - tall, z - w]]) };
}

type Row = Omit<LivePerson, 'box' | 'points'>;

/** P7 is in view from P7_START until the middle of the body has left the frame at the left edge
 *  (worked out once, from where the walk puts them). */
const P7_END = (() => {
  const pl = { x: 0, z: 0, heading: 0, height: P7_HEIGHT }, uv = [0, 0, 0];
  const out = (c: number) => { walk7.placeAt(c - P7_START, pl); projectInto(pl.x, 1.0, pl.z, uv); return uv[0] < -0.01; };
  let lo = P7_START + 2, hi = P7_START + walk7.duration;
  if (!out(hi)) return hi;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (out(mid)) hi = mid; else lo = mid; }
  return lo;
})();

/** Who is in view at `seconds` and what the monitor says about them: the labels alone. */
function rowsAt(seconds: number): Row[] {
  const c = ((seconds % CYCLE) + CYCLE) % CYCLE;
  const first = seconds < CYCLE;
  const [posture2, since2] = stepAt(P2_POSTURE, c);
  const [activity2, act2] = stepAt(P2_ACTIVITY, c);
  const [moment2, at2] = stepAt(P2_MOMENTS, c);
  const [posture5, since5] = stepAt(P5_POSTURE, c);
  const [together] = stepAt(PAIR, c);
  const rows: Row[] = [
    // P1 at the left desk, at the computer the whole loop
    { id: 1, confirmed: true, posture: 'sitting', postureS: 470 + seconds, inViewS: 545 + seconds, activity: 'working', activityS: 300 + seconds, with: [], moment: null },
    // P2 at the right desk: the phone, the computer, a call on foot, back to the desk. Before its
    // first change in this run, P2 had been sitting (and on the phone) since well before "now"
    {
      id: 2, confirmed: true, posture: posture2, postureS: first && since2 < 0 ? 380 + seconds : c - since2,
      inViewS: 590 + seconds, activity: activity2,
      activityS: activity2 === null ? null : first && act2 < 0 ? 8 + seconds : c - act2,
      with: [], moment: c - at2 >= 0 && c - at2 < 4 ? moment2 : null,
    },
    // P4 and P5 talking in the middle; P5 walks off to the back for a while and comes back
    { id: 4, confirmed: true, posture: 'standing', postureS: 95 + seconds, inViewS: 140 + seconds, activity: null, activityS: null, with: together ? [5] : [], moment: null },
    {
      id: 5, confirmed: true, posture: posture5, postureS: first && since5 < 0 ? 88 + seconds : c - since5,
      inViewS: 132 + seconds, activity: null, activityS: null, with: together ? [4] : [], moment: null,
    },
  ];
  // P7 across the back: a new track reads as standing until the monitor has seen it move
  if (c >= P7_START && c < P7_END) {
    const moving = c >= P7_START + 0.7;
    rows.push({
      id: 7, confirmed: c >= P7_START + 3, posture: moving ? 'walking' : 'standing',
      postureS: moving ? c - P7_START - 0.7 : c - P7_START, inViewS: c - P7_START, activity: null, activityS: null, with: [], moment: null,
    });
  }
  return rows;
}

const frameOf = (seconds: number, people: LivePerson[], things: LiveThing[]): LiveSource => {
  const c = ((seconds % CYCLE) + CYCLE) % CYCLE;
  return {
    source: 'sample-cam-A', session: 'sample', camera: false, running: true, stale: false, age: 0,
    t: NOW_T + seconds, duration: null, fps: 9.6, size: [1280, 720], people,
    groups: stepAt(PAIR, c)[0] ? [[4, 5]] : [], things, view: [...VIEW],
  };
};

/**
 * The labels alone (no body points, a placeholder box): what changes and when, for anything that
 * only needs the story, such as the teaser's loop (proof/loop.ts). Same people, same labels.
 */
export function simulatedLabels(seconds: number): LiveSource {
  return frameOf(seconds, rowsAt(seconds).map((r) => ({ ...r, box: [0, 0, 1, 1], points: null })), []);
}

/**
 * The simulated live view at `seconds` (the story's clock) with its ambient motion at `motion`
 * (defaults to the same clock). Deterministic: the same arguments always give the same frame.
 */
export function simulatedScene(seconds: number, motion = seconds): LiveSource {
  const c = ((seconds % CYCLE) + CYCLE) % CYCLE;
  const m = motion;
  const people: LivePerson[] = [];
  const things: LiveThing[] = LAPTOPS.map((t) => ({ name: t.name, box: [...t.box] as LiveThing['box'] }));
  for (const row of rowsAt(seconds)) {
    const b = row.id === 1 ? poseP1(c, m) : row.id === 2 ? poseP2(c, m) : row.id === 7 ? poseP7(c) : posePair(row.id as 4 | 5, c, m);
    if (!b) continue;
    const s = seen(row.id, b, m);
    people.push({ ...row, box: s.box, points: s.points });
    if (row.id === 2 && b.phone) {
      const t = phoneThing(b, c > 27.6 && c < T_PUTDOWN + 0.8 ? 'ear' : 'hands');
      if (t) things.push(t);
    }
  }
  // nearer (larger) people first, as a detector's scores would usually order them
  people.sort((a, b) => (b.box[3] - b.box[1]) * (b.box[2] - b.box[0]) - (a.box[3] - a.box[1]) * (a.box[2] - a.box[0]));
  return frameOf(seconds, people, things);
}

/** One person for a 3D view: the 17 COCO points in world metres (x right, y up from the floor, z
 *  away from the camera), where they face, how tall they are, and the phone in their hand if any. */
export interface SimBody { id: number; world: Float64Array; heading: number; height: number; phone: [number, number, number] | null }

/**
 * The same people as simulatedScene() at the same clock, before the camera: the points the
 * monitor's rules were run on (scene notes above), for a renderer that draws them in 3D.
 */
export function simulatedBodies(seconds: number, motion = seconds): SimBody[] {
  const c = ((seconds % CYCLE) + CYCLE) % CYCLE;
  const out: SimBody[] = [];
  for (const row of rowsAt(seconds)) {
    const b = row.id === 1 ? poseP1(c, motion) : row.id === 2 ? poseP2(c, motion) : row.id === 7 ? poseP7(c) : posePair(row.id as 4 | 5, c, motion);
    if (!b) continue;
    const w = new Float64Array(51);
    toWorld(b.pose, b.place, w);
    let phone: SimBody['phone'] = null;
    if (b.phone) {
      const h = b.place.height, fx = Math.sin(b.place.heading), fz = Math.cos(b.place.heading);
      const l = b.phone[0] * h, f = b.phone[2] * h;
      phone = [b.place.x + l * -fz + f * fx, b.phone[1] * h, b.place.z + l * fx + f * fz];
    }
    out.push({ id: row.id, world: w, heading: b.place.heading, height: b.place.height, phone });
  }
  return out;
}

/** The room's furniture for a 3D view: the two desks' seats (as places) and the desk height. */
export const FURNITURE = { desk: DESK, seats: [SEAT1, SEAT2] as const };

/** For the proofs: when P2's story happens (seconds into the loop). */
export const P2_TIMES = { stand: T_STAND, walk: T_WALK_A, call: T_CALL, back: T_BACK, sit: T_SIT, seated: T_SEATED };
