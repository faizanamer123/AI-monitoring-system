/**
 * The room tour's list: the six capabilities from src/content/capabilities plus conversations.
 * Conversations are logged by default since commit b7640e8 (office/talking.py). They live here,
 * not in the collection, because the collection's schema allows six entries and has no drawing for
 * them (src/content.config.ts: order 1–6). Their copy follows the code: two people close together,
 * of similar size or one behind the other facing each other, neither walking nor looking away, for a
 * few seconds; no sound, so it never knows
 * who is speaking ("in conversation", never "talking"). Their score is TALKING in facts.ts.
 *
 * Every example row is illustrative (labelled as an example on the page); the kinds and labels
 * are the monitor's own, in the dashboard's plain words.
 */
import type { CollectionEntry } from 'astro:content';
import { MEVA_NOW, mevaSource, TALKING } from '../../data/facts';

export type Moment = 'enter' | 'exit' | 'sit-down' | 'stand-up';
export interface TourRow { time: string; who: string; what: string; long?: string; moment?: Moment }
export interface TourCap {
  id: string;
  short: string;
  /** the caption's name in the tour (short: the row above it already says what happened) */
  title: string;
  line: string;
  /** scored on labelled public video (MEVA), or not tested yet */
  tested: boolean;
  /** when it runs */
  on: string;
  row: TourRow;
  stops: string[];
  /** how it was tested, in one line (technical detail, behind the disclosure) */
  test: string;
}

// one morning in the room, in time order: someone comes in, walks, sits down, works; two talk;
// a call; a phone. The tour opens on a tested capability (jury, 2026-12-02).
export const ORDER = ['enter-exit', 'posture', 'sit-down-stand-up', 'computer-work', 'conversations', 'phone-calls', 'phone-use'];
// the printed rows: the dashboard's plain words, short (jury, 2026-12-03: "chip + title")
const ROWS: Record<string, TourRow> = {
  'enter-exit': { time: '08:52:06', who: 'P7', what: 'came in', moment: 'enter' },
  posture: { time: '08:52:09', who: 'P7', what: 'walking' },
  'sit-down-stand-up': { time: '08:59:01', who: 'P3', what: 'sat down', moment: 'sit-down' },
  'computer-work': { time: '08:59:20', who: 'P3', what: 'working', long: '47 min' },
  conversations: { time: '09:20:14', who: 'P1', what: 'with P2', long: '6 min' },
  'phone-calls': { time: '09:31:20', who: 'P5', what: 'on a call', long: '4 min' },
  'phone-use': { time: '09:44:10', who: 'P4', what: 'using a phone' },
};
// the caption names: the collection's titles, a few said shorter (the row above says the rest)
const NAMES: Record<string, string> = {
  'sit-down-stand-up': 'Sitting down, standing up',
  'computer-work': 'Computer work',
  'phone-calls': 'Phone calls',
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** two decimals, as Results sets them (60 clips with no recorded range) */
const two = (v: number) => v.toFixed(2);
const MEVA = 'on public test video (MEVA), at today’s settings';
/** how each scored capability was tested, from facts.ts (technical detail, behind the disclosure) */
const TESTS: Record<string, string> = {
  'sit-down-stand-up': `Overall score ${two(MEVA_NOW.sitStand)} out of 1 ${MEVA}. ${mevaSource('sitStand')}.`,
  'enter-exit': `Overall score ${two(MEVA_NOW.enterExit)} out of 1 ${MEVA}. ${mevaSource('enterExit')}.`,
  'phone-use': `Overall score ${two(MEVA_NOW.phone)} out of 1 ${MEVA}, with the optional hand check on. ${mevaSource('phone')}.`,
  // the call counts were measured together before later changes; the later run gave false alarms only
  'phone-calls': `Found ${MEVA_NOW.calls.found} of ${MEVA_NOW.calls.labelled} calls on public test video (MEVA), with ${MEVA_NOW.calls.falseAlarms} false alarms. ${mevaSource('calls')}. A later run cut the false alarms to ${MEVA_NOW.callsLater.falseAlarms} (commit ${MEVA_NOW.callsLater.commit}) but did not report how many calls it found.`,
};
const firstSentences = (s: string, n: number) => (s.match(/[^.!?]+[.!?]+/g) ?? [s]).slice(0, n).join('').trim();

export const CONVERSATIONS: TourCap = {
  id: 'conversations',
  short: 'Conversations',
  title: 'In conversation',
  line: 'Two people close together and facing each other, or one standing at a seated colleague’s desk, turned to them, for a few seconds. There is no sound.',
  tested: true,
  on: 'On by default',
  row: ROWS.conversations,
  stops: [
    'There is no sound, so it cannot tell who is speaking, or whether anyone is.',
    'Two people standing close and facing the same way can also count.',
    'A visit to someone’s desk counts even while the seated person keeps looking at their screen.',
    'People talking across a room are missed: they have to stand close together.',
    'Walking together never counts.',
  ],
  test: `Scored once on public test video (MEVA): ${pct(TALKING.p)} of the time it marked as a conversation really was one, and it found ${pct(TALKING.r)} of all the time people spent in conversation. ${TALKING.source}.`,
};

export function tourCaps(caps: CollectionEntry<'capabilities'>[]): TourCap[] {
  const six = caps.map(({ id, data: c }): TourCap => ({
    id,
    short: c.short,
    title: NAMES[id] ?? c.title,
    line: c.tagline,
    tested: c.scored !== 'not-scored',
    on: c.status === 'opt-in' ? 'Optional, off by default' : id === 'enter-exit' ? 'On by default for videos' : 'On by default',
    row: ROWS[id] ?? { time: '', who: '', what: '' },
    stops: c.stops,
    test: TESTS[id] ?? firstSentences(c.evidenceNote, 2),
  }));
  const all = [...six, CONVERSATIONS];
  return ORDER.map((id) => all.find((c) => c.id === id)).filter((c): c is TourCap => !!c);
}
