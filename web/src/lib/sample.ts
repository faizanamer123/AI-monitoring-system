/**
 * Sample data for the dashboard: a SIMULATED log, generated in the browser.
 *
 * It is never a real recording. It exists so the dashboard can be explored before a
 * run exists, and the UI labels it as sample data wherever it is shown.
 *
 * It follows the monitor's own rules so it exercises every view honestly:
 *  - someone arriving at the frame edge gets `appeared edge` + `change enter`
 *  - people already in the room at the start appear `inside`, with no enter
 *  - a switch between sitting and upright is a `sit down` / `stand up` moment
 *  - activities run in parallel with posture; `working` only while seated
 *    (office/activity.py), a phone in any posture
 *  - whoever is still in view when the recording stops gets no `left` row
 *  - two people standing at the same time for a while can be in conversation
 *    (office/talking.py never pairs anyone walking): one row each, "with P<n>"
 */
import type { MonitorEvent } from './events';

export const SAMPLE_SESSION = 'sample';
const SOURCES = ['sample-cam-A', 'sample-cam-B'];
const LENGTH = 900; // seconds per source

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleEvents(seed = 7): MonitorEvent[] {
  const rand = rng(seed);
  // conversations draw from their own stream, so adding them left every other row unchanged
  const talk = rng(seed + 101);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const out: Omit<MonitorEvent, 'id'>[] = [];

  for (const source of SOURCES) {
    const push = (person: number, kind: string, label: string, start: number, end = start) => {
      const s = Math.round(start * 100) / 100;
      const e = Math.round(Math.min(end, LENGTH) * 100) / 100;
      out.push({ session: SAMPLE_SESSION, source, person, kind, label, start: s, end: e, duration: Math.round((e - s) * 100) / 100 });
    };

    const people = source === SOURCES[0] ? 7 : 5;
    const stayers: { id: number; from: number }[] = [];
    let nextId = 1;
    for (let n = 0; n < people; n++) {
      const id = nextId;
      nextId += 1 + (rand() < 0.3 ? 1 : 0); // unconfirmed ids die young and leave gaps
      const already = n < 2;
      let t = already ? 0 : between(20, LENGTH - 240);
      push(id, 'appeared', already ? 'inside' : 'edge', t);

      if (!already) {
        push(id, 'change', 'enter', t);
        const walk = between(4, 11);
        push(id, 'posture', 'walking', t, t + walk);
        t += walk;
        const stand = between(1.5, 4);
        push(id, 'posture', 'standing', t, t + stand);
        t += stand;
      }

      // one or two seated stretches, with a break between them
      const sits = rand() < 0.45 ? 2 : 1;
      for (let k = 0; k < sits && t < LENGTH - 30; k++) {
        if (k > 0 || !already) push(id, 'change', 'sit down', t);
        const sitFor = Math.min(between(140, 420), LENGTH - t);
        const sitEnd = t + sitFor;
        push(id, 'posture', 'sitting', t, sitEnd);

        // activities inside the seated stretch, with gaps of "no activity"
        let a = t + between(3, 12);
        while (a < sitEnd - 15) {
          const r = rand();
          const kind = r < 0.62 ? 'working' : r < 0.84 ? 'using_phone' : 'on_call';
          const len = kind === 'working' ? between(40, 160) : kind === 'using_phone' ? between(12, 45) : between(30, 110);
          const end = Math.min(a + len, sitEnd - 2);
          if (end - a >= 5) push(id, 'activity', kind, a, end);
          a = end + between(4, 25);
        }
        t = sitEnd;
        if (t >= LENGTH) break;

        push(id, 'change', 'stand up', t);
        const up = between(6, 28);
        push(id, 'posture', 'standing', t, t + up);
        // a phone can be used in any posture; only `working` needs a seat
        if (up > 14 && rand() < 0.5) {
          push(id, 'activity', rand() < 0.5 ? 'on_call' : 'using_phone', t + 2, t + up - 2);
        }
        t += up;
        if (k + 1 < sits) {
          const w = between(5, 15);
          push(id, 'posture', 'walking', t, t + w);
          t += w;
        }
      }

      if (t >= LENGTH) continue; // still in view when the recording stopped: no `left`
      const stays = rand() < 0.2;
      if (stays) {
        // wander to someone's desk and stand talking until the recording ends
        const w = between(3, 6);
        push(id, 'posture', 'walking', t, t + w);
        push(id, 'posture', 'standing', t + w, LENGTH);
        stayers.push({ id, from: t + w });
        continue;
      }
      const w = between(4, 10);
      push(id, 'posture', 'walking', t, t + w);
      t = Math.min(t + w, LENGTH - 1);
      push(id, 'left', 'edge', t);
      push(id, 'change', 'exit', t);
    }

    // whoever wandered over to stand talking: with the seated person they stopped by
    const busy = new Map<number, [number, number][]>();
    for (const { id, from } of stayers) {
      const seated = out.filter((e) => e.source === source && e.person !== id && e.kind === 'posture' && e.label === 'sitting' && e.end > from + 20);
      const host = seated.sort((x, y) => (y.end - Math.max(y.start, from)) - (x.end - Math.max(x.start, from)))[0];
      if (!host) continue;
      const a = Math.max(host.start, from) + 2;
      const b = Math.min(host.end, LENGTH);
      push(id, 'conversation', `with P${host.person}`, a, b);
      push(host.person, 'conversation', `with P${id}`, a, b);
      for (const who of [id, host.person]) busy.set(who, [...(busy.get(who) ?? []), [a, b]]);
    }
    // conversations: standing stretches of two people that overlap long enough
    const standing = out.filter((e) => e.source === source && e.kind === 'posture' && e.label === 'standing');
    const free = (id: number, a: number, b: number) => !(busy.get(id) ?? []).some(([x, y]) => a < y && b > x);
    for (let i = 0; i < standing.length; i++) {
      for (let j = i + 1; j < standing.length; j++) {
        const [p, q] = [standing[i], standing[j]];
        if (p.person === q.person) continue;
        const a = Math.max(p.start, q.start) + 1.5;
        const b = Math.min(p.end, q.end) - 1;
        if (b - a < 6 || talk() > 0.92 || !free(p.person, a, b) || !free(q.person, a, b)) continue;
        push(p.person, 'conversation', `with P${q.person}`, a, b);
        push(q.person, 'conversation', `with P${p.person}`, a, b);
        for (const id of [p.person, q.person]) busy.set(id, [...(busy.get(id) ?? []), [a, b]]);
      }
    }
  }

  return out
    .sort((a, b) => a.source.localeCompare(b.source) || a.end - b.end || a.start - b.start)
    .map((e, i) => ({ ...e, id: i + 1 }));
}
