/**
 * The scored runs as chart panels: what changed, the catch, and where the numbers come
 * from. Used by the results page, the capability pages and llms.txt. Numbers come from
 * facts.ts; the copy here was fact-checked (meta/FACT_CHECK.md).
 */
import { DOORS, MM_OFFICE_HELD_OUT, ON_CALL, PHONE, SIT_STAND, TUNING } from './facts';

export interface Group { name: string; values: number[] }
export interface Panel {
  id: string; tab: string; title: string;
  series: string[]; groups: Group[]; max: number; ticks: number[]; fmt: (v: number) => string;
  changed: string; caveat: string; source: string; unit: string;
}

const f3 = (v: number) => v.toFixed(3);
const SCORE_TICKS = [0, 0.25, 0.5, 0.75, 1];
export const rules = SIT_STAND.rows[1]; // posture rules + marked seats: the setting that was kept
export const tcn = SIT_STAND.rows[2];

/** Plain names for the tuning steps, in the order of TUNING.steps (whose `step` is the technical name). */
const TUNING_NAMES = ['Starting rules', '+ ignore anyone seen for under 3 s', '+ in and out only at the edge', '+ rejoin anyone back within 5 s in the same spot'];

export const PANELS: Panel[] = [
  {
    id: 'sit', tab: 'Sit down / stand up', title: 'Sitting down and standing up · public test video, 267 labelled events',
    series: ['Built-in rules + marked seats', 'Optional trained model'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: [
      { name: 'Reports that were right', values: [rules.p, tcn.p] },
      { name: 'Real events found', values: [rules.r, tcn.r] },
      { name: 'Overall score', values: [rules.f1, tcn.f1] },
    ],
    changed: 'An optional trained model takes over from the built-in rule. It follows the body’s position over 3 seconds and reports a sit-down or stand-up only when it is very sure. It is off by default.',
    caveat: `This was tested on 60 recorded clips the model never learned from, not inside the live monitor. They were filmed in a school cafeteria and a bus-station waiting room, not offices. Inside the live monitor, where it also respects marked seats, the model has not been scored yet. Trained in one room and tested in the other, its overall score falls to ${SIT_STAND.crossRoom.g331ToG421.toFixed(3)}–${SIT_STAND.crossRoom.g421ToG331.toFixed(3)}.`,
    source: SIT_STAND.source,
  },
  {
    id: 'doors', tab: 'Enter / exit', title: 'Entering and leaving, overall score · public test video, 60 clips',
    series: ['Edge of the picture', 'Marked doors'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: DOORS.rows.map((r) => ({ name: r.event, values: [r.edge, r.doors] })),
    changed: 'You mark each door once per camera by dragging a box around it, and the floor in front of it, on a still picture. The test videos’ doors were marked by eye. Someone then counts as coming in or leaving only at a marked door, not wherever they touch the edge of the picture.',
    caveat: 'Doors are marked only for the two test cameras, so a new camera needs its doors marked first. A live camera does not use the picture’s edge by default, so it logs no arrivals or departures until its doors are marked.',
    source: DOORS.source,
  },
  {
    id: 'phone', tab: 'Phone use', title: 'Phone use, calls and texting counted together · public test video, 469 labelled',
    series: ['Phone near a wrist (default)', 'Also a hand on the phone (optional)'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: [
      { name: 'Reports that were right', values: [PHONE.wrists.p, PHONE.withHands.p] },
      { name: 'Real phone use found', values: [PHONE.wrists.r, PHONE.withHands.r] },
      { name: 'Overall score', values: [PHONE.wrists.f1, PHONE.withHands.f1] },
    ],
    changed: 'With the optional hand check, a phone counts as held only if it is near a wrist and also touches a hand. The project’s own hand detector finds the hands.',
    caveat: `False alarms fall from ${PHONE.wrists.falseAlarms} to ${PHONE.withHands.falseAlarms}, but it also misses more real phone use. So it stays optional, and the wrist check stays the default. In this test the monitor searched for phones around each person, an optional setting. The default search of the whole picture has not been measured for phones yet.`,
    source: PHONE.source,
  },
  {
    id: 'call', tab: 'On a call', title: 'On a phone call · public test video, 40 labelled calls',
    series: ['Earlier, looser rule', 'Phone at the head + raised wrist'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: [
      { name: 'Reports that were right', values: [ON_CALL.before.p, ON_CALL.after.p] },
      { name: 'Real calls found', values: [ON_CALL.before.r, ON_CALL.after.r] },
    ],
    changed: 'A call now needs the phone right at the head, closer than before, and a wrist raised to it. The looser rule also counted phones held in front of the chest.',
    caveat: `False alarms fall from ${ON_CALL.before.falseAlarms} to ${ON_CALL.after.falseAlarms}. The share of real calls found falls from 0.500 to 0.175, so most calls are now missed rather than guessed. Only 40 calls were labelled, and phones were searched for around each person, an optional setting.`,
    source: ON_CALL.source,
  },
  {
    id: 'tuning', tab: 'Tuning the rules', title: 'False alarms as each rule was added · office tuning recordings',
    series: ['False alarms'], max: 250, ticks: [0, 50, 100, 150, 200, 250], fmt: (v) => String(v), unit: 'false alarms',
    groups: TUNING.steps.map((s, i) => ({ name: TUNING_NAMES[i] ?? s.step, values: [s.falseAlarms] })),
    changed: 'Each change was kept only if it raised the overall score on 22 recordings set aside for tuning. In these runs an event counted when two cameras agreed. A filter that dropped stretches shorter than 3 seconds cut false alarms further but lowered the overall score, so it was dropped.',
    caveat: `Those runs counted an event when two of four cameras agreed. The monitor itself uses one camera at a time. On 66 recordings kept back for testing, with the rules fixed, the share of reports that were right was ${MM_OFFICE_HELD_OUT.p.toFixed(3)}, the share of real events found ${MM_OFFICE_HELD_OUT.r.toFixed(3)}, and the overall score ${MM_OFFICE_HELD_OUT.f1.toFixed(3)}.`,
    source: `${TUNING.source}; test score: ${MM_OFFICE_HELD_OUT.source}`,
  },
];

/** The headline scores, all on the same 0–1 scale (the call counts live in their own tab).
 *  Equal weight on purpose: no tile is dressed up as the hero number. */
export const KPIS: { value: string; text: string; dataset: string; scale?: number }[] = [
  { value: tcn.f1.toFixed(3), scale: tcn.f1, dataset: 'Public test video · recorded clips', text: 'Sitting down and standing up, with the optional trained model' },
  { value: DOORS.rows[1].doors.toFixed(3), scale: DOORS.rows[1].doors, dataset: 'Public test video · doors marked', text: `Leaving through a marked door (coming in: ${DOORS.rows[0].doors.toFixed(3)})` },
  { value: MM_OFFICE_HELD_OUT.f1.toFixed(3), scale: MM_OFFICE_HELD_OUT.f1, dataset: '66 office test recordings', text: 'Four kinds of event, one camera at a time, rules fixed beforehand' },
];

/** capability content `evidence` key -> panel id */
export const EVIDENCE_PANEL = { 'sit-stand': 'sit', doors: 'doors', phone: 'phone', call: 'call' } as const;
export const panel = (id: string) => PANELS.find((p) => p.id === id)!;

const f = (v: number) => v.toFixed(3);
/** One line per scored capability, for the hub cards; numbers from facts.ts. */
export const SCORE_LINE: Record<keyof typeof EVIDENCE_PANEL, string> = {
  'sit-stand': `Overall score (F1) ${f(rules.f1)} with the built-in rules and marked seats; ${f(tcn.f1)} for the optional trained model in an offline test (MEVA test video, 267 labelled events)`,
  doors: `Overall score (F1) ${f(DOORS.rows[0].doors)} for arrivals and ${f(DOORS.rows[1].doors)} for departures with marked doors, against ${f(DOORS.rows[0].edge)} and ${f(DOORS.rows[1].edge)} using the edge of the picture (MEVA test video)`,
  phone: `Overall score (F1) ${f(PHONE.wrists.f1)} with the default wrist check; ${f(PHONE.withHands.f1)} with the optional hand check (MEVA test video, 469 labelled, calls and texting counted together)`,
  call: `Found ${ON_CALL.after.found} of 40 calls, with ${ON_CALL.after.falseAlarms} false alarms (MEVA test video). Share of reports that were right: ${f(ON_CALL.after.p)}; share of real calls found: ${f(ON_CALL.after.r)}`,
};

/** The capability card's score, drawn as 0–1 bars in plain words (no metric names); the
 *  technical line above (SCORE_LINE) sits behind the card's "Technical detail". */
export const SCORE_BARS: Record<keyof typeof EVIDENCE_PANEL, { caption: string; bars: [string, number][] }> = {
  'sit-stand': { caption: 'Overall score, 0 to 1', bars: [['Built-in rules, seats marked', rules.f1], ['Optional trained model, on recorded clips', tcn.f1]] },
  doors: { caption: 'Overall score with doors marked, 0 to 1', bars: [['Coming in', DOORS.rows[0].doors], ['Leaving', DOORS.rows[1].doors]] },
  phone: { caption: 'Overall score, 0 to 1', bars: [['Standard check', PHONE.wrists.f1], ['Optional hand check', PHONE.withHands.f1]] },
  call: { caption: `${ON_CALL.after.found} of 40 calls found, ${ON_CALL.after.falseAlarms} false alarms`, bars: [['Right when it reports a call', ON_CALL.after.p], ['Real calls found', ON_CALL.after.r]] },
};
