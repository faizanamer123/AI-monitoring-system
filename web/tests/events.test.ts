// Run: npm test   (Node 22.6+ strips the TypeScript types itself)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bucketSize, countMoments, flowOf, LogFormatError, median, metricSteps, occupancyOf, parseEventsCsv,
  peakOf, presenceOf, sessionsOf, sourceStats, staysOf, stepsOf, totalsOf, valueAt, windowOf,
  type MonitorEvent,
} from '../src/lib/events.ts';
import { sampleEvents } from '../src/lib/sample.ts';

// the exact header and row format office.events.EventStore writes
const CSV = `session,source,person,kind,label,start,end,duration
20261113-090000,cam1,1,appeared,edge,0.0,0.0,0.0
20261113-090000,cam1,1,change,enter,0.0,0.0,0.0
20261113-090000,cam1,1,posture,walking,0.0,6.5,6.5
20261113-090000,cam1,1,change,sit down,7.0,7.0,0.0
20261113-090000,cam1,1,posture,sitting,7.0,60.0,53.0
20261113-090000,cam1,1,activity,working,9.0,50.0,41.0
20261113-090000,cam1,1,left,edge,64.0,64.0,0.0
20261113-090000,cam1,1,change,exit,64.0,64.0,0.0
20261113-090000,cam1,3,appeared,inside,10.0,10.0,0.0
20261113-090000,cam1,3,posture,standing,10.0,80.0,70.0
20261112-170000,"cam, two",2,posture,sitting,0.0,5.0,5.0
`;

test('reads the monitor CSV, quoted fields included', () => {
  const events = parseEventsCsv(CSV);
  assert.equal(events.length, 11);
  assert.deepEqual(events[4], {
    id: 5, session: '20261113-090000', source: 'cam1', person: 1, kind: 'posture',
    label: 'sitting', start: 7, end: 60, duration: 53,
  });
  assert.equal(events[10].source, 'cam, two');
  assert.deepEqual(sessionsOf(events), ['20261113-090000', '20261112-170000']);
});

test('refuses summary.csv and other files with a useful message', () => {
  assert.throws(() => parseEventsCsv('session,source,person,sitting_s,standing_s\n'), /summary\.csv/);
  assert.throws(() => parseEventsCsv('a,b,c\n1,2,3\n'), LogFormatError);
  assert.throws(() => parseEventsCsv(''), LogFormatError);
});

test('presence runs appeared..left, or to the last segment when nobody left', () => {
  const events = parseEventsCsv(CSV).filter((e) => e.session === '20261113-090000');
  const [p1, p3] = presenceOf(events);
  assert.deepEqual([p1.person, p1.start, p1.end, p1.entered, p1.exited, p1.left], [1, 0, 64, true, true, true]);
  assert.deepEqual([p3.person, p3.start, p3.end, p3.arrived, p3.left], [3, 10, 80, 'inside', false]);
});

test('totals match office.events.summarise', () => {
  const totals = totalsOf(parseEventsCsv(CSV));
  assert.deepEqual(totals.get('cam1\u00001'), { walking: 6.5, sitting: 53, working: 41 });
  assert.deepEqual(totals.get('cam1\u00003'), { standing: 70 });
});

test('occupancy steps up and down with arrivals and departures', () => {
  const events = parseEventsCsv(CSV).filter((e) => e.source === 'cam1');
  assert.deepEqual(occupancyOf(presenceOf(events)), [[0, 1], [10, 2], [64, 1], [80, 0]]);
});

test('moments and per-source stats', () => {
  const events = parseEventsCsv(CSV).filter((e) => e.source === 'cam1');
  assert.deepEqual(countMoments(events), { enter: 1, exit: 1, 'sit down': 1, 'stand up': 0 });
  const [stats] = sourceStats(events);
  assert.deepEqual(stats, { source: 'cam1', people: 2, events: 10, span: 80, enters: 1, exits: 1, peak: 2 });
});

function byPerson(events: MonitorEvent[]) {
  const people = new Map<string, MonitorEvent[]>();
  for (const e of events) {
    const key = `${e.source}/${e.person}`;
    people.set(key, [...(people.get(key) ?? []), e]);
  }
  return people;
}

test('sample data keeps the monitor\'s invariants', () => {
  const events = sampleEvents();
  assert.ok(events.length > 100);
  assert.deepEqual(sampleEvents(), events, 'deterministic for a seed');
  for (const [key, mine] of byPerson(events)) {
    const postures = mine.filter((e) => e.kind === 'posture').sort((a, b) => a.start - b.start);
    for (let i = 1; i < postures.length; i++) {
      assert.ok(postures[i].start >= postures[i - 1].end - 0.011, `${key}: postures overlap`);
      assert.notEqual(postures[i].label, postures[i - 1].label, `${key}: two touching segments share a label`);
    }
    const sitting = postures.filter((e) => e.label === 'sitting');
    const activities = mine.filter((e) => e.kind === 'activity').sort((a, b) => a.start - b.start);
    for (const a of activities) {
      const within = a.label === 'working' ? sitting : postures; // office/activity.py: working needs a seat
      assert.ok(within.some((s) => a.start >= s.start && a.end <= s.end), `${key}: ${a.label} outside its posture`);
    }
    for (let i = 1; i < activities.length; i++) {
      assert.ok(activities[i].start >= activities[i - 1].end, `${key}: one activity at a time`);
    }
    const appeared = mine.filter((e) => e.kind === 'appeared');
    assert.equal(appeared.length, 1, `${key}: one appeared row`);
    const enters = mine.filter((e) => e.label === 'enter').length;
    assert.equal(enters, appeared[0].label === 'edge' ? 1 : 0, `${key}: enter only at the edge`);
    const left = mine.filter((e) => e.kind === 'left');
    assert.ok(left.length <= 1);
    for (const e of mine) {
      assert.ok(e.end >= e.start && e.end <= 900, `${key}: time out of range`);
      assert.ok(Math.abs(e.duration - (e.end - e.start)) < 0.011);
    }
  }
});

test('rich() escapes, then marks flags and file names as code', async () => {
  const { rich } = await import('../src/lib/rich.ts');
  assert.equal(rich('With --hands, read events.db.'), 'With <code>--hands</code>, read <code>events.db</code>.');
  assert.equal(rich('Into ../results/runs/ now'), 'Into <code>../results/runs/</code> now');
  assert.equal(rich('<b>x</b> & "y"'), '&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;');
  assert.equal(rich('a 5 s gap, P3 sat'), 'a 5 s gap, P3 sat');
});

test('pct never shows a real share as 0%', async () => {
  const { pct } = await import('../src/lib/events.ts');
  assert.equal(pct(1, 1000), '<1%');
  assert.equal(pct(0, 1000), '0%');
  assert.equal(pct(5, 10), '50%');
  assert.equal(pct(3, 0), '–');
});

test('counts overlapping intervals as steps, and reads them back', () => {
  const steps = stepsOf([[0, 10], [5, 20], [20, 30], [7, 7]]);
  assert.deepEqual(steps, [[0, 1], [5, 2], [10, 1], [20, 1], [30, 0]]);
  assert.equal(valueAt(steps, 6), 2);
  assert.equal(valueAt(steps, 20), 1);
  assert.equal(valueAt(steps, 31), 0);
  assert.deepEqual(peakOf(steps), { t: 5, n: 2 });
  assert.deepEqual(peakOf([]), { t: 0, n: 0 });
});

test('a window gives the highest and the time-weighted mean count', () => {
  const steps = stepsOf([[0, 10], [5, 20]]);
  assert.deepEqual(windowOf(steps, 0, 10), { max: 2, mean: 1.5 });
  assert.deepEqual(windowOf(steps, 10, 20), { max: 1, mean: 1 });
  assert.deepEqual(windowOf(steps, 20, 30), { max: 0, mean: 0 });
});

test('the chart metrics count seated, working and phone rows per moment', () => {
  const events = parseEventsCsv(CSV).filter((e) => e.source === 'cam1');
  const presence = presenceOf(events);
  assert.equal(peakOf(metricSteps('inview', events, presence)).n, 2);
  assert.deepEqual(metricSteps('sitting', events, presence), [[7, 1], [60, 0]]);
  assert.deepEqual(metricSteps('working', events, presence), [[9, 1], [50, 0]]);
  assert.deepEqual(metricSteps('phone', events, presence), []);
});

test('entries and exits land in their bucket', () => {
  const events = parseEventsCsv(CSV).filter((e) => e.source === 'cam1');
  assert.equal(bucketSize(900), 30);
  assert.equal(bucketSize(3600), 300);
  assert.equal(bucketSize(36000), 900);
  const flows = flowOf(events, 30, 80);
  assert.equal(flows.length, 3);
  assert.deepEqual(flows.map((f) => [f.t, f.enter, f.exit]), [[0, 1, 0], [30, 0, 0], [60, 0, 1]]);
});

test('time in view: median, and buckets split by who left', () => {
  assert.equal(median([]), 0);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  const presence = presenceOf(parseEventsCsv(CSV).filter((e) => e.source === 'cam1'));
  const stays = staysOf(presence);
  assert.equal(stays.length, 4); // trailing empty ranges are dropped, the first four stay
  assert.deepEqual(stays[1], { name: '1–5 min', left: 1, stayed: 1 });
});
