/**
 * Door check-in and check-out, as checkin.py writes them to checkins.csv.
 *
 *   time        local clock time of the event, ISO 8601 without a zone ("2026-12-02T09:01:12")
 *   seconds     seconds since that run started (live) or into the video
 *   name        the enrolled person, or "unknown"
 *   event       check_in | check_out | unknown
 *   similarity  how closely the face matched (0..1); empty for a check-out
 *   source      the door camera ("camera0") or the video
 *
 * This is the one part of the system that names people: a face at the door is matched
 * against people who were enrolled on purpose (photos kept outside the repository). With one
 * door camera, check-out is inferred: not seen for --away-s seconds means checked out when
 * last seen. Snapshots of unknown visitors stay on disk; the dashboard only counts them.
 */
import { parseCsvRows, LogFormatError } from './events.ts';

export const CHECKIN_COLUMNS = ['time', 'seconds', 'name', 'event', 'similarity', 'source'] as const;
export type CheckinKind = 'check_in' | 'check_out' | 'unknown';

export interface Checkin {
  id: number;
  /** local wall-clock time of the event */
  at: Date;
  /** YYYY-MM-DD of `at` */
  day: string;
  name: string;
  kind: CheckinKind;
  similarity: number | null;
  source: string;
}

const KINDS: CheckinKind[] = ['check_in', 'check_out', 'unknown'];
const two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

function toCheckin(id: number, r: unknown[]): Checkin | null {
  const [time, , name, kind, similarity, source] = r.map((v) => (v == null ? '' : String(v)));
  // a zone-less ISO date-time is local time, which is what checkin.py wrote
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(time) ? new Date(time) : new Date(NaN);
  if (Number.isNaN(at.getTime()) || !KINDS.includes(kind as CheckinKind)) return null;
  const sim = similarity === '' ? NaN : Number(similarity);
  return {
    id, at, day: dayOf(at), name: name.slice(0, 80) || 'unknown', kind: kind as CheckinKind,
    similarity: Number.isFinite(sim) ? sim : null, source: source.slice(0, 80),
  };
}

/** /api/checkins rows, numbered from `offset` + 1 (the server's row cursor). */
export function fromCheckinRows(rows: unknown[][], offset = 0): Checkin[] {
  return rows.map((r, i) => toCheckin(offset + i + 1, r)).filter((c): c is Checkin => !!c);
}

/** checkins.csv opened as a file. Throws LogFormatError on anything else. */
export function parseCheckinsCsv(text: string): Checkin[] {
  const rows = parseCsvRows(text.replace(/^﻿/, ''));
  if (!rows.length || rows[0].map((h) => h.trim()).join(',') !== CHECKIN_COLUMNS.join(',')) {
    throw new LogFormatError(`This is not a check-in log. Expected the columns ${CHECKIN_COLUMNS.join(', ')}.`);
  }
  return fromCheckinRows(rows.slice(1).filter((r) => r.length >= CHECKIN_COLUMNS.length));
}

export const isCheckinsCsv = (text: string) =>
  text.replace(/^﻿/, '').split(/\r?\n/, 1)[0].trim() === CHECKIN_COLUMNS.join(',');

export interface Visit { from: Date; to: Date | null }

export interface Attendee {
  name: string;
  visits: Visit[];
  first: Date;
  /** the last check-out, or null while still in */
  last: Date | null;
  present: boolean;
  /** seconds inside, open visits counted up to `until` */
  inside: number;
  /** best face match of the day */
  similarity: number | null;
}

export interface Attendance {
  day: string;
  days: string[];
  people: Attendee[];
  present: number;
  unknown: number;
  /** the latest event of the day */
  latest: Date | null;
}

/**
 * One day of the log: each person's visits (check-in to check-out), who is still in, and how
 * many unknown visitors were seen. `until` closes open visits for the time-inside figure (now,
 * for a live log; the day's last event otherwise).
 */
export function attendanceOf(rows: Checkin[], day?: string, until?: Date): Attendance {
  const days = [...new Set(rows.map((r) => r.day))].sort().reverse();
  const pick = day && days.includes(day) ? day : days[0] ?? '';
  const today = rows.filter((r) => r.day === pick).sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id);
  const latest = today.length ? today[today.length - 1].at : null;
  const end = until ?? latest ?? new Date();
  const people = new Map<string, Attendee>();
  let unknown = 0;
  for (const r of today) {
    if (r.kind === 'unknown') { unknown += 1; continue; }
    let p = people.get(r.name);
    if (!p) {
      p = { name: r.name, visits: [], first: r.at, last: null, present: false, inside: 0, similarity: null };
      people.set(r.name, p);
    }
    if (r.similarity !== null) p.similarity = Math.max(p.similarity ?? 0, r.similarity);
    const open = p.visits.find((v) => v.to === null);
    if (r.kind === 'check_in' && !open) p.visits.push({ from: r.at, to: null });
    if (r.kind === 'check_out') {
      if (open) open.to = r.at;
      else p.visits.push({ from: r.at, to: r.at }); // a check-out with no check-in that day
    }
  }
  for (const p of people.values()) {
    p.present = p.visits.some((v) => v.to === null);
    const outs = p.visits.filter((v) => v.to).map((v) => v.to!.getTime());
    p.last = p.present || !outs.length ? null : new Date(Math.max(...outs));
    p.inside = p.visits.reduce((n, v) => n + Math.max(0, ((v.to ?? end).getTime() - v.from.getTime()) / 1000), 0);
  }
  const list = [...people.values()].sort((a, b) => Number(b.present) - Number(a.present) || a.first.getTime() - b.first.getTime());
  return { day: pick, days, people: list, present: list.filter((p) => p.present).length, unknown, latest };
}

/* ------------------------------------------------------------------ sample */

/**
 * A SIMULATED door log for the sample data: six placeholder people and two unknown visitors
 * over one working day. Never a record of anyone; the page labels it as simulated.
 */
export function sampleCheckins(day = new Date(2026, 0, 12)): Checkin[] {
  const at = (h: number, m: number, s = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, s);
  const rows: [Date, string, CheckinKind, number | null][] = [
    [at(8, 41, 12), 'Person A', 'check_in', 0.62],
    [at(8, 52, 40), 'Person B', 'check_in', 0.58],
    [at(9, 3, 5), 'Person C', 'check_in', 0.66],
    [at(9, 14, 51), 'unknown', 'unknown', 0.21],
    [at(9, 26, 18), 'Person D', 'check_in', 0.55],
    [at(9, 58, 2), 'Person E', 'check_in', 0.6],
    [at(12, 31, 44), 'Person B', 'check_out', null],
    [at(12, 47, 9), 'Person C', 'check_out', null],
    [at(13, 22, 30), 'Person B', 'check_in', 0.57],
    [at(13, 40, 3), 'Person C', 'check_in', 0.64],
    [at(14, 5, 26), 'unknown', 'unknown', 0.18],
    [at(14, 12, 0), 'Person F', 'check_in', 0.52],
    [at(15, 55, 37), 'Person F', 'check_out', null],
    [at(16, 48, 15), 'Person D', 'check_out', null],
    [at(17, 30, 2), 'Person A', 'check_out', null],
  ];
  return rows.map(([when, name, kind, similarity], i) => ({
    id: i + 1, at: when, day: dayOf(when), name, kind, similarity, source: 'sample-door',
  }));
}
