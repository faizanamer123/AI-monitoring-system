/**
 * The scored runs, in two layers. PROOF is what the landing page shows (Results): today's
 * defaults, in plain words, each with its catch. PANELS are the earlier 640 px runs that justified
 * each rule (llms-full.txt), labelled as history, each now ending with today's number. Numbers come
 * from facts.ts; the copy follows meta/FACT_CHECK.md (round 2026-12-02).
 */
import { DOORS, MEVA_NOW, mevaSource, MM_OFFICE_HELD_OUT, ON_CALL, PHONE, REPO_URL, SIT_STAND, TALKING, TRACKING, TUNING } from './facts';

export interface Group { name: string; values: number[] }
export interface Panel {
  id: string; tab: string; title: string;
  series: string[]; groups: Group[]; max: number; ticks: number[]; fmt: (v: number) => string;
  changed: string; caveat: string; source: string; unit: string;
}

const f3 = (v: number) => v.toFixed(3);
const SCORE_TICKS = [0, 0.25, 0.5, 0.75, 1];
const rules = SIT_STAND.rows[1]; // posture rules + marked seats: the setting kept at 640 px
const tcn = SIT_STAND.rows[2];
const [enter, exit] = DOORS.rows;
const now = MEVA_NOW.calls;

/* ------------------------------------------------------------------ the landing page */

/** Two decimals in type: the tests are 60 clips with no recorded range, so a third would be false precision. */
const two = (v: number) => v.toFixed(2);
const pct = (v: number) => `${Math.round(v * 100)}%`;

export interface ProofScore {
  id: string;
  /** the event, in plain words */
  what: string;
  /** 0..1: the length of the bar */
  value: number;
  /** the figure as it is set in type */
  figure: string;
  /** the catch, set next to the number */
  catch: string;
  /** the commit that measured it, linked */
  commit: string;
}
export interface ProofFound extends ProofScore {
  /** what the figure counts, in plain words */
  unit: string;
  /** for a count drawn as units: how many there were, how many were found, and the false alarms */
  units?: { of: number; found: number; falseAlarms: number };
}

/** Overall score, out of 1 (F1), at today's defaults, best first. */
const SCORES: ProofScore[] = [
  { id: 'phone', what: 'Phone use', value: MEVA_NOW.phone, figure: two(MEVA_NOW.phone), catch: 'With the optional hand check.', commit: MEVA_NOW.measured.phone.commit },
  { id: 'doors', what: 'Coming in and leaving', value: MEVA_NOW.enterExit, figure: two(MEVA_NOW.enterExit), catch: 'A live camera needs its doors marked.', commit: MEVA_NOW.measured.enterExit.commit },
  { id: 'sit', what: 'Sitting down and standing up', value: MEVA_NOW.sitStand, figure: two(MEVA_NOW.sitStand), catch: 'A cafeteria and a waiting room, not offices.', commit: MEVA_NOW.measured.sitStand.commit },
];

/** How much of what was really there it found. */
const FOUND: ProofFound[] = [
  { id: 'talk', what: 'Conversations', value: TALKING.r, figure: pct(TALKING.r), unit: 'of talking time found', catch: 'Of all talking time. It uses no sound.', commit: TALKING.commit },
  {
    id: 'calls', what: 'Phone calls', value: now.found / now.labelled, figure: `${now.found} of ${now.labelled}`, unit: 'calls found',
    catch: `And ${now.falseAlarms} false alarms (${MEVA_NOW.callsLater.falseAlarms} in a later run): its weakest result.`, commit: MEVA_NOW.measured.calls.commit,
    units: { of: now.labelled, found: now.found, falseAlarms: now.falseAlarms },
  },
];

/** The method, behind a disclosure: plain sentences, each traceable to the commit named last. */
const METHOD: string[] = [
  `The test: 60 clips of public MEVA video (1080p, high fixed cameras), 30 from a school cafeteria and 30 from a bus-station waiting room. The pose model read each picture at 960 px, today’s default. The optional hand check was on, which changes only phones and calls, and the test job looks for phones around each person, also an optional setting. Phones, laptops and screens are found by YOLO11s, the default object model since 3 Dec.`,
  `The overall score (F1) combines how often a report was right with how many real events were found. A moment counts if it falls inside a labelled event of the same type, widened by 2 seconds on each side; an activity counts if it overlaps a labelled one. Matching is by type and time, not by person, which is lenient in a crowded room.`,
  `Each score names the commit that measured it. The call counts were measured together, before two later changes; a later run cut the false alarms to ${MEVA_NOW.callsLater.falseAlarms} (${MEVA_NOW.callsLater.commit}) but did not report how many calls it found, so the pair stands as measured.`,
  `Doors, seats and the call rule were chosen on these same clips, which flatters them; the conversation limits were chosen on 123 other clips and scored once. The scorers compute 95% ranges, but none was recorded with these numbers.`,
  `Everything rests on following people: on these clips the tracker followed them for ${(TRACKING.coverage * 100).toFixed(1)}% of the time they were in view (${(TRACKING.coverage640 * 100).toFixed(1)}% at the earlier 640 px setting). Not measured: how long people sit, stand or walk, working at a computer, accuracy per person, the frame rate on a live webcam, and phone use without the hand check at today’s setting.`,
  `Earlier, at 640 px: sitting down and standing up scored ${f3(rules.f1)} with seats marked, and the optional trained model ${f3(tcn.f1)} in an offline test not yet repeated at 960 px. Coming in and leaving scored ${f3(enter.doors)} and ${f3(exit.doors)} with marked doors, against ${f3(enter.edge)} and ${f3(exit.edge)} at the edge of the picture. Calls were ${ON_CALL.after.found} of 40 found, with ${ON_CALL.after.falseAlarms} false alarms, before the rule was re-tuned. On MM-Office office recordings, licensed for non-commercial research use, the rules scored ${f3(MM_OFFICE_HELD_OUT.f1)} on 66 recordings kept back from tuning.`,
];

const m = MEVA_NOW.measured;
const SOURCES = `Commits ${m.phone.commit} (phone use), ${m.sitStand.commit} (sitting down and standing up), ${m.enterExit.commit} (coming in and leaving, calls), b4ebe83 (YOLO11s), ee56a40 (960 px), 1b3f2ab (calls), b7640e8 (conversations) and ${TRACKING.source.replace('Commit ', '')} (tracking); earlier 603d175, 8afd82b, cb8f991, fc3359d and 97a709c.`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-12-02' -> '2 Dec 2026' */
export const day = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
export const commitUrl = (hash: string) => `${REPO_URL}/commit/${hash}`;

/** The newest measurement behind the landing page's numbers. */
const AS_OF = [...Object.values(MEVA_NOW.measured).map((x) => x.date), TALKING.date].sort().at(-1)!;

export const PROOF = { scores: SCORES, found: FOUND, method: METHOD, sources: SOURCES, asOf: day(AS_OF), clips: MEVA_NOW.clips };

/* ------------------------------------------------------------------ history (llms-full.txt) */

/** Plain names for the tuning steps, in the order of TUNING.steps (whose `step` is the technical name). */
const TUNING_NAMES = ['Starting rules', '+ ignore anyone seen for under 3 s', '+ in and out only at the edge', '+ rejoin anyone back within 5 s in the same spot'];

export const PANELS: Panel[] = [
  {
    id: 'sit', tab: 'Sit down / stand up', title: 'Sitting down and standing up · public test video, 267 labelled events · 640 px, before 21 Nov',
    series: ['Built-in rules + marked seats', 'Optional trained model'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: [
      { name: 'Reports that were right', values: [rules.p, tcn.p] },
      { name: 'Real events found', values: [rules.r, tcn.r] },
      { name: 'Overall score', values: [rules.f1, tcn.f1] },
    ],
    changed: 'An optional trained model takes over from the built-in rule. It follows the body’s position over 3 seconds and reports a sit-down or stand-up only when it is very sure. It is off by default.',
    caveat: `This was tested on 60 recorded clips the model never learned from, not inside the live monitor. They were filmed in a school cafeteria and a bus-station waiting room, not offices. Inside the live monitor, where it also respects marked seats, the model has not been scored yet. Trained in one room and tested in the other, its overall score falls to ${SIT_STAND.crossRoom.g331ToG421.toFixed(3)}–${SIT_STAND.crossRoom.g421ToG331.toFixed(3)}. At today’s 960 px default the built-in rules score ${f3(MEVA_NOW.sitStand)} overall on the same clips (${mevaSource('sitStand')}); the trained model has not been re-scored at that setting.`,
    source: SIT_STAND.source,
  },
  {
    id: 'doors', tab: 'Enter / exit', title: 'Entering and leaving, overall score · public test video, 60 clips · 640 px, before 21 Nov',
    series: ['Edge of the picture', 'Marked doors'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: DOORS.rows.map((r) => ({ name: r.event, values: [r.edge, r.doors] })),
    changed: 'You mark each door once per camera by dragging a box around it, and the floor in front of it, on a still picture. The test videos’ doors were marked by eye. Someone then counts as coming in or leaving only at a marked door, not wherever they touch the edge of the picture.',
    caveat: `Doors are marked only for the two test cameras, so a new camera needs its doors marked first. A live camera does not use the picture’s edge by default, so it logs no arrivals or departures until its doors are marked and the monitor is started with them. At today’s 960 px default, coming in and leaving together score ${f3(MEVA_NOW.enterExit)} overall (${mevaSource('enterExit')}).`,
    source: DOORS.source,
  },
  {
    id: 'phone', tab: 'Phone use', title: 'Phone use, calls and texting counted together · public test video, 469 labelled · 640 px, 1 s minimum',
    series: ['Phone near a wrist (default)', 'Also a hand on the phone (optional)'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: [
      { name: 'Reports that were right', values: [PHONE.wrists.p, PHONE.withHands.p] },
      { name: 'Real phone use found', values: [PHONE.wrists.r, PHONE.withHands.r] },
      { name: 'Overall score', values: [PHONE.wrists.f1, PHONE.withHands.f1] },
    ],
    changed: 'With the optional hand check, a phone counts as held only if it is near a wrist and also touches a hand. The project’s own hand detector finds the hands. (Since 18 Nov, when no wrist is really in view, the hand alone counts.)',
    caveat: `False alarms fall from ${PHONE.wrists.falseAlarms} to ${PHONE.withHands.falseAlarms}, but it also misses more real phone use. So it stays optional, and the wrist check stays the default. In this test the monitor searched for phones around each person, an optional setting. Phone use must now last 2 s instead of 1 s (8ca3846). At today’s 960 px default, with the hand check, it scores ${f3(MEVA_NOW.phone)} overall (${mevaSource('phone')}); without the hand check it has not been re-measured.`,
    source: PHONE.source,
  },
  {
    id: 'call', tab: 'On a call', title: 'On a phone call · public test video, 40 labelled calls · 640 px, 9 Nov',
    series: ['Earlier, looser rule', 'Phone at the head + raised wrist'], max: 1, ticks: SCORE_TICKS, fmt: f3, unit: 'score',
    groups: [
      { name: 'Reports that were right', values: [ON_CALL.before.p, ON_CALL.after.p] },
      { name: 'Real calls found', values: [ON_CALL.before.r, ON_CALL.after.r] },
    ],
    changed: 'A call then needed the phone right at the head, closer than before, and a wrist raised to it. The looser rule also counted phones held in front of the chest.',
    caveat: `False alarms fell from ${ON_CALL.before.falseAlarms} to ${ON_CALL.after.falseAlarms}, and the share of real calls found from 0.500 to 0.175. Only 40 calls were labelled, and phones were searched for around each person, an optional setting. At the 960 px default the rule was re-tuned (1b3f2ab): it found ${now.found} of 40 calls, with ${now.falseAlarms} false alarms, hand check on (${mevaSource('calls')}). A later run cut the false alarms to ${MEVA_NOW.callsLater.falseAlarms} (commit ${MEVA_NOW.callsLater.commit}) without reporting the calls found.`,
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

/* ------------------------------------------------------------------ capability cards (RoomTour) */

/** capability content `evidence` key -> panel id */
export const EVIDENCE_PANEL = { 'sit-stand': 'sit', doors: 'doors', phone: 'phone', call: 'call' } as const;
export const panel = (id: string) => PANELS.find((p) => p.id === id)!;

/** One line per scored capability, for the cards' technical detail; today's number first. */
export const SCORE_LINE: Record<keyof typeof EVIDENCE_PANEL, string> = {
  'sit-stand': `Overall score (F1) ${f3(MEVA_NOW.sitStand)} for sit down and stand up together, built-in rules at today’s 960 px default (MEVA test video, 267 labelled events; ${mevaSource('sitStand')}). Earlier, at 640 px: ${f3(rules.f1)} with marked seats, and ${f3(tcn.f1)} for the optional trained model in an offline test not yet repeated at 960 px`,
  doors: `Overall score (F1) ${f3(MEVA_NOW.enterExit)} for enter and exit together at today’s 960 px default (MEVA test video; ${mevaSource('enterExit')}). Earlier, at 640 px: ${f3(enter.doors)} and ${f3(exit.doors)} with marked doors, against ${f3(enter.edge)} and ${f3(exit.edge)} using the edge of the picture`,
  phone: `Overall score (F1) ${f3(MEVA_NOW.phone)} with the optional hand check at today’s 960 px default (MEVA test video, 469 labelled, calls and texting counted together; ${mevaSource('phone')}). Without the hand check it has not been re-measured at this setting`,
  call: `Found ${now.found} of 40 calls, with ${now.falseAlarms} false alarms, at the 960 px default with the hand check on (MEVA test video; ${mevaSource('calls')}). Share of reports that were right: ${f3(now.p)}; share of real calls found: ${f3(now.r)}. A later run cut the false alarms to ${MEVA_NOW.callsLater.falseAlarms} (commit ${MEVA_NOW.callsLater.commit}) without reporting the calls found`,
};

/** The capability card's score, drawn as 0–1 bars in plain words (no metric names); the
 *  technical line above (SCORE_LINE) sits behind the card's "Technical detail". Today's settings only. */
export const SCORE_BARS: Record<keyof typeof EVIDENCE_PANEL, { caption: string; bars: [string, number][] }> = {
  'sit-stand': { caption: 'Overall score, 0 to 1', bars: [['Built-in rules, today’s setting', MEVA_NOW.sitStand]] },
  doors: { caption: 'Overall score, 0 to 1', bars: [['Coming in and leaving', MEVA_NOW.enterExit]] },
  phone: { caption: 'Overall score, 0 to 1', bars: [['With the optional hand check', MEVA_NOW.phone]] },
  call: { caption: `${now.found} of 40 calls found, ${now.falseAlarms} false alarms`, bars: [['Right when it reports a call', now.p], ['Real calls found', now.r]] },
};
