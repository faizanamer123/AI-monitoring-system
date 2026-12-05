/**
 * The log beside the live stage: the rows the monitor writes during the simulated story
 * (ROWS in src/lib/sim/story.ts, baked from office_monitor.Rules), on the sample's own clock and
 * in the dashboard's own words. Shared by the landing's teaser (server render and script) and the
 * dashboard's Right now. Light: no motion data, so it loads with the page.
 *
 * Words: exactly as the dashboard's event log writes a row (describe() in src/scripts/dashboard.ts:
 * "Appeared at a door or edge", "At a computer", "In conversation with P4", "Sat down", ...);
 * lengths as its Length column does (span(), nothing for a moment); times as clock() writes the
 * sample's time into the run ("10:31"). The time is when the row's stretch ended (a moment's own
 * time): the moment the log could print it, so the column reads in order as the rows arrive. The
 * dashboard's full event log, sorted by start, shows starts instead.
 *
 * Clock: the story runs on continuously, pass after pass, so a row written in pass k at `at`
 * was written at k * LOOP + at story seconds, and covers k * LOOP + start .. k * LOOP + end.
 * Before the first pass the log already holds the pass before it (the story is a loop), so the
 * log is never empty at rest.
 */
import { clock, label, partnerOf, span } from '../../lib/events';
import type { SampleRow } from '../../lib/sim/story';

/** the log's own short words for where someone appeared or left (dashboard.ts WHERE_LOG) */
const WHERE_LOG: Record<string, string> = { edge: 'at a door or edge', inside: 'mid-room' };
const own = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

/** A row in the dashboard event log's words (the same rules as describe() in dashboard.ts). */
export function words(e: { kind: string; label: string }): string {
  const where = own(WHERE_LOG, e.label);
  if (e.kind === 'appeared') return where ? `Appeared ${where}` : 'Appeared';
  if (e.kind === 'left') return where ? `Left view ${where}` : 'Left view';
  if (e.kind === 'conversation') return partnerOf(e.label) !== null ? `In conversation ${e.label}` : 'In conversation';
  if (e.kind === 'activity' && e.label === 'working') return 'At a computer';
  return label(e.label);
}

/** The log's Length column: how long a stretch lasted; a moment has none. */
export const lengthOf = (e: { start: number; end: number }) => (e.end > e.start ? span(e.end - e.start) : '');

/** The glyph a row prints with: a moment's mark, a colour for a posture or activity, two dots for a conversation. */
export function markOf(e: { kind: string; label: string }): string {
  if (e.kind === 'change') return `m-${e.label.replace(/[^a-z]+/gi, '-')}`;
  if (e.kind === 'posture' || e.kind === 'activity') return `c-${e.label.replace(/[^a-z]+/gi, '-')}`;
  return `k-${e.kind}`;
}

/** A row as the monitor writes it in one pass of the story, with that pass's number. */
export interface Written { row: SampleRow; pass: number; /** story seconds, continuous */ t: number; /** the row's place in ROWS */ i: number }

/** What one printed line shows. */
export interface Line { key: string; time: string; person: number; words: string; length: string; mark: string; moment: boolean }

export function lineOf(w: Written, loop: number, t0: number): Line {
  const { row } = w;
  return {
    key: `${w.pass}:${w.i}`,
    time: clock(t0 + w.pass * loop + row.end),
    person: row.person,
    words: words(row),
    length: lengthOf(row),
    mark: markOf(row),
    moment: row.kind === 'change',
  };
}

const mod = (x: number, m: number) => ((x % m) + m) % m;

/** The rows written after story second `a` and up to `b` (continuous seconds), in the order written. */
export function writtenBetween(rows: SampleRow[], loop: number, a: number, b: number): Written[] {
  if (!(b > a)) return [];
  const out: Written[] = [];
  for (let k = Math.floor(a / loop) - 1; k <= Math.floor(b / loop); k++) {
    rows.forEach((row, i) => {
      const t = k * loop + mod(row.at, loop);
      if (t > a && t <= b) out.push({ row, pass: k, t, i });
    });
  }
  return out.sort((x, y) => x.t - y.t || x.pass - y.pass || x.i - y.i);
}

/** The newest `n` rows written up to story second `s`, newest first (the pass before included). */
export function latest(rows: SampleRow[], loop: number, s: number, n: number): Written[] {
  if (!rows.length) return [];
  const k = Math.floor(s / loop);
  return writtenBetween(rows, loop, (k - 2) * loop, s).reverse().slice(0, n);
}

/** One pass of the story, every row, newest first: the full log (no-JS, reduced motion). */
export function fullPass(rows: SampleRow[], loop: number): Written[] {
  return rows.map((row, i) => ({ row, pass: 0, t: mod(row.at, loop), i })).sort((x, y) => y.t - x.t || y.i - x.i);
}

/** Rows written together (story seconds apart at most `gap`) are one beat; its person is the row
 *  that says the most: a moment first, then an arrival or departure, a conversation, an activity. */
const WEIGHT: Record<string, number> = { change: 5, appeared: 4, left: 4, conversation: 3, activity: 2, posture: 1 };
export function leadOf(batch: Written[]): Written | null {
  let best: Written | null = null;
  for (const w of batch) if (!best || (WEIGHT[w.row.kind] ?? 0) >= (WEIGHT[best.row.kind] ?? 0)) best = w;
  return best;
}

/** A chapter's still (reduced motion): its first sit down or stand up, just after the row is written
 *  (the stage shows that moment's chip then), else the chapter's middle, which only its name captions. */
export function keyOf(ch: { start: number; end: number }, rows: SampleRow[]): { t: number; lead: SampleRow | null } {
  const inside = rows.filter((r) => r.at >= ch.start && r.at <= ch.end).sort((a, b) => a.at - b.at);
  const moment = inside.find((r) => r.kind === 'change' && (r.label === 'sit down' || r.label === 'stand up'));
  if (moment) return { t: Math.min(ch.end, Math.max(ch.start, moment.at + 0.6)), lead: moment };
  return { t: (ch.start + ch.end) / 2, lead: null };
}

/** Rows that say what just happened, so a sentence about them is true as they print: a moment, an
 *  arrival, a departure (a posture, activity or conversation row closes a stretch that has ended). */
export const isMomentRow = (e: { kind: string }) => e.kind === 'change' || e.kind === 'appeared' || e.kind === 'left';

/** A row in a sentence, for the caption: "P2 sat down", "P7 appeared at a door or edge". */
export function sentenceOf(e: { person: number; kind: string; label: string }): string {
  const w = words(e);
  return `P${e.person} ${w.charAt(0).toLowerCase()}${w.slice(1)}`;
}
