// Run: npm test   (Node 22.6+ strips the TypeScript types itself)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  attendanceOf, fromCheckinRows, isCheckinsCsv, parseCheckinsCsv, sampleCheckins,
} from '../src/lib/checkins.ts';
import {
  conversationsOf, LogFormatError, metricSteps, parseEventsCsv, partnerOf, presenceOf, talkTotalsOf,
} from '../src/lib/events.ts';
import { countsOf, parseLive, simulatedLive } from '../src/lib/live.ts';
import { sampleEvents } from '../src/lib/sample.ts';

// --- conversations (office/talking.py writes one row per person, same times on both) ----

const TALK = `session,source,person,kind,label,start,end,duration
s,cam1,1,posture,standing,0.0,60.0,60.0
s,cam1,2,posture,standing,0.0,60.0,60.0
s,cam1,3,posture,sitting,0.0,60.0,60.0
s,cam1,1,conversation,with P2,5.0,30.0,25.0
s,cam1,2,conversation,with P1,5.0,30.0,25.0
s,cam1,1,conversation,with P3,20.0,40.0,20.0
s,cam1,3,conversation,with P1,20.0,40.0,20.0
`;

test('each conversation is counted once, from its two rows', () => {
  const events = parseEventsCsv(TALK);
  assert.deepEqual(conversationsOf(events), [
    { source: 'cam1', a: 1, b: 2, start: 5, end: 30 },
    { source: 'cam1', a: 1, b: 3, start: 20, end: 40 },
  ]);
  assert.equal(partnerOf('with P12'), 12);
  assert.equal(partnerOf('walking'), null);
});

test('time in conversation counts overlapping partners once', () => {
  const totals = talkTotalsOf(parseEventsCsv(TALK));
  assert.equal(totals.get('cam1\u00001'), 35); // 5..40, not 25 + 20
  assert.equal(totals.get('cam1\u00002'), 25);
  const events = parseEventsCsv(TALK);
  assert.deepEqual(metricSteps('talking', events, presenceOf(events)), [[5, 2], [20, 3], [30, 2], [40, 0]]);
});

test('sample conversations follow the monitor: both rows, never while walking, inside the visit', () => {
  const events = sampleEvents();
  const talks = events.filter((e) => e.kind === 'conversation');
  assert.ok(conversationsOf(events).length >= 3);
  const presence = new Map(presenceOf(events).map((p) => [`${p.source}|${p.person}`, p]));
  for (const e of talks) {
    const other = partnerOf(e.label)!;
    assert.ok(talks.some((o) => o.source === e.source && o.person === other && o.label === `with P${e.person}` && o.start === e.start && o.end === e.end), 'mirrored row');
    const walking = events.filter((w) => w.source === e.source && w.person === e.person && w.kind === 'posture' && w.label === 'walking');
    assert.ok(!walking.some((w) => w.start < e.end && w.end > e.start), `P${e.person} talks while walking`);
    const p = presence.get(`${e.source}|${e.person}`)!;
    assert.ok(e.start >= p.start && e.end <= p.end, 'inside the visit');
  }
});

// --- the live view (/api/live, office/live.py) --------------------------------------------

const LIVE = {
  now: 1000,
  sources: [
    { source: 'camera1', session: 's', camera: true, state: 'running', stale: true, age: 9, people: [] },
    {
      source: 'camera0', session: 's', camera: true, state: 'running', stale: false, age: 0.3, t: 61.2, fps: 9.4, size: [1280, 720],
      people: [
        { id: 3, confirmed: true, posture: 'sitting', posture_s: 40, in_view_s: 60, activity: 'working', activity_s: 12, with: [], moment: null, box: [0.1, 0.2, 0.3, 0.9], points: Array(17).fill([0.2, 0.5, 0.9]) },
        { id: 5, confirmed: true, posture: 'standing', posture_s: 4, in_view_s: 9, activity: null, activity_s: null, with: [6], moment: 'stand up', box: [0.5, 0.1, 0.6, 0.95], points: null },
        { id: 6, confirmed: true, posture: null, posture_s: 1, in_view_s: 9, activity: 'on_call', activity_s: 3, with: [5], moment: null, box: [0.62, 0.1, 0.7, 0.95] },
        { id: 9, confirmed: false, posture: 'walking', posture_s: 1, in_view_s: 1, activity: null, with: [], moment: null, box: [0.9, 0.3, 0.99, 0.8] },
        { id: 'x', box: [0, 0, 1, 1] },
        { id: 11, box: [0.5, 0.5, 0.4, 0.6] },
      ],
      groups: [[5, 6], [7]], things: [{ name: 'laptop', box: [0.1, 0.6, 0.2, 0.7] }, { name: 'bad', box: 'x' }],
    },
    'garbage',
  ],
};

test('parseLive keeps well-formed sources and people, fresh ones first', () => {
  const sources = parseLive(LIVE);
  assert.deepEqual(sources.map((s) => [s.source, s.stale]), [['camera0', false], ['camera1', true]]);
  const cam = sources[0];
  assert.deepEqual(cam.people.map((p) => p.id), [3, 5, 6, 9]);
  assert.equal(cam.people[0].points?.length, 17);
  assert.equal(cam.people[1].moment, 'stand up');
  assert.deepEqual(cam.groups, [[5, 6]]);
  assert.deepEqual(cam.things.map((t) => t.name), ['laptop']);
  assert.deepEqual(parseLive(null), []);
  assert.deepEqual(parseLive({ sources: 'x' }), []);
});

test('live counts leave out ids the monitor has not confirmed', () => {
  const counts = countsOf(parseLive(LIVE)[0]);
  assert.deepEqual(counts, {
    inView: 3, arriving: 1, sitting: 1, standing: 1, walking: 0, unreadable: 1,
    working: 1, using_phone: 0, on_call: 1, talking: 2, conversations: 1,
  });
});

test('the simulated live view stays in frame and follows the rules', () => {
  let talking = 0, samples = 0;
  for (let s = 0; s < 96; s += 0.5) {
    const live = simulatedLive(s);
    for (const p of live.people) {
      assert.equal(p.points?.length, 17);
      assert.ok(p.box[0] < p.box[2] && p.box[1] < p.box[3]);
      assert.ok(p.box[1] > 0 && p.box[3] <= 1.02, `P${p.id} out of frame at ${s}`);
      if (p.activity === 'working') assert.equal(p.posture, 'sitting', 'working needs a seat');
    }
    const counts = countsOf(live);
    // one pair talks, except while P5 has walked off to the back of the room (the story's second
    // half): never two conversations at once, and the loop starts and ends with the pair talking
    assert.ok(counts.conversations <= 1, `one conversation at most (${s} s)`);
    talking += counts.conversations;
    samples++;
    assert.ok(counts.inView >= 4);
  }
  assert.equal(countsOf(simulatedLive(0)).conversations, 1, 'the pair talks as the loop starts');
  assert.equal(countsOf(simulatedLive(95.5)).conversations, 1, 'and as it ends, so it wraps');
  assert.ok(talking >= 0.75 * samples, `the pair talks most of the loop (${talking} of ${samples} half-seconds)`);
  assert.ok([0, 5, 10].some((s) => simulatedLive(s).people.some((p) => p.posture === 'walking')));
});

// --- door check-ins (checkin.py's checkins.csv) -------------------------------------------

const CHECKINS = `time,seconds,name,event,similarity,source
2026-12-02T09:01:12,4.0,Ali,check_in,0.61,camera0
2026-12-02T09:03:40,152.5,unknown,unknown,0.22,camera0
2026-12-02T09:10:00,540.0,Sara,check_in,0.58,camera0
2026-12-02T12:00:00,10728.0,Ali,check_out,,camera0
2026-12-02T13:00:00,14328.0,Ali,check_in,0.66,camera0
2026-12-01T17:00:00,9.0,Sara,check_out,,camera0
not a time,1,Bob,check_in,0.5,camera0
`;

test('reads checkins.csv and refuses other files', () => {
  assert.ok(isCheckinsCsv(CHECKINS));
  const rows = parseCheckinsCsv(CHECKINS);
  assert.equal(rows.length, 6, 'the row with a bad time is dropped');
  assert.equal(rows[3].similarity, null);
  assert.throws(() => parseCheckinsCsv('session,source\n'), LogFormatError);
  assert.equal(isCheckinsCsv('session,source,person,kind,label,start,end,duration\n'), false);
});

test('attendance: visits per person, who is still in, unknown visitors, latest day first', () => {
  const rows = parseCheckinsCsv(CHECKINS);
  const day = attendanceOf(rows, undefined, new Date(2026, 11, 2, 14, 0, 0));
  assert.equal(day.day, '2026-12-02');
  assert.deepEqual(day.days, ['2026-12-02', '2026-12-01']);
  assert.deepEqual(day.people.map((p) => [p.name, p.present, p.visits.length]), [['Ali', true, 2], ['Sara', true, 1]]);
  assert.equal(day.unknown, 1);
  assert.equal(day.present, 2);
  const ali = day.people[0];
  assert.equal(ali.inside, (3 * 3600 - 72) + 3600); // 09:01:12-12:00 plus 13:00-14:00
  assert.equal(ali.similarity, 0.66);
  const before = attendanceOf(rows, '2026-12-01');
  assert.deepEqual(before.people.map((p) => [p.name, p.present]), [['Sara', false]]);
});

test('api rows are numbered from the cursor', () => {
  const rows = fromCheckinRows([['2026-12-02T09:01:12', 4, 'Ali', 'check_in', 0.61, 'camera0'], ['x', 1, 'B', 'check_in', null, 'c']], 10);
  assert.deepEqual(rows.map((r) => [r.id, r.name]), [[11, 'Ali']]);
});

test('the sample door log is one simulated day with people still in', () => {
  const day = attendanceOf(sampleCheckins());
  assert.equal(day.people.length, 6);
  assert.equal(day.present, 3);
  assert.equal(day.unknown, 2);
  assert.ok(day.people.every((p) => p.name.startsWith('Person ')));
});
