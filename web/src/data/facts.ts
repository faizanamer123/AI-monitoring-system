/**
 * Every measured number the landing page shows, with where it was measured.
 *
 * Rule: nothing on the site is a claim this file cannot trace to a commit, a README
 * section or a line of code. Change a number here, not in a component.
 */

export const REPO_URL = 'https://github.com/faizanamer123/AI-monitoring-system';
/** The office monitor exists only on this branch; the default branch (main) has the hand pipeline alone. */
export const BRANCH = 'office-monitor';
export const BRANCH_URL = `${REPO_URL}/tree/${BRANCH}`;

export interface Score { label: string; p: number; r: number; f1: number; note?: string }

/**
 * MEVA 1080p, the same 60 test clips, at TODAY's defaults: the pose model reads each picture at
 * 960 px (ee56a40, 21 Nov), the call rule was re-tuned for that (1b3f2ab), two people no longer
 * share an ID (d86f4b5), and the hand detector ran (1b3f2ab tunes its "hand box" limit). Each
 * figure keeps the commit that measured it, as that commit's message reports it:
 *  - sit down + stand up: 0.356 at d86f4b5; 0.364 once people sitting towards the camera are
 *    read as sitting (993b014), unchanged by b4ebe83;
 *  - phone use: 0.511 at d86f4b5; 0.501 when working and phone use asked more (993b014); 0.56
 *    with YOLO11s finding the objects (b4ebe83); 0.53 once a phone in a conversation must be
 *    surer (597150f);
 *  - enter + exit: 0.49 at d86f4b5, unchanged by 993b014 and b4ebe83;
 *  - calls: the counts of d86f4b5. 597150f reports the false calls falling from 14 to 8, but not
 *    how many calls that run found, so the pair stays as it was measured together and the later
 *    count is `callsLater`. The call precision and recall are computed from the counts (5 / 24
 *    and 5 / 40).
 * SIT_STAND, DOORS, PHONE and ON_CALL below are the earlier 640 px runs, kept as history.
 */
const MEVA_SETUP = '60 MEVA clips, pose model at 960 px, hand detector on';
export const MEVA_NOW = {
  /** 30 clips from each of the two MEVA rooms (the Kaggle job's evenly spaced test set) */
  clips: 60,
  /** sit down + stand up together (267 labelled, as in 603d175: the same clips) */
  sitStand: 0.364,
  /** enter + exit together */
  enterExit: 0.49,
  /** phone use, calls and texting pooled (469 labelled), with the hand check */
  phone: 0.53,
  /** on a call, 40 labelled */
  calls: { labelled: 40, found: 5, falseAlarms: 19, p: 0.208, r: 0.125 },
  /** the false calls a later run reported, without the calls it found */
  callsLater: { falseAlarms: 8, commit: '597150f' },
  /** the commit and the day that measured each figure */
  measured: {
    sitStand: { commit: '993b014', date: '2026-12-02' },
    enterExit: { commit: 'd86f4b5', date: '2026-12-02' },
    phone: { commit: '597150f', date: '2026-12-03' },
    calls: { commit: 'd86f4b5', date: '2026-12-02' },
  },
  /** the same comparison at 640 px, before 21 Nov, as ee56a40 rounds them */
  at640: { sitStand: 0.29, enterExit: 0.39, source: 'Commit ee56a40' },
};
export type MevaFigure = keyof typeof MEVA_NOW.measured;
/** 'Commit 597150f (60 MEVA clips, pose model at 960 px, hand detector on)' */
export const mevaSource = (f: MevaFigure) => `Commit ${MEVA_NOW.measured[f].commit} (${MEVA_SETUP})`;

/** MEVA, 60 clips: the share of each labelled person's time in view that the tracker followed,
 *  counting people it never matched (f010857 corrects the 49.7% / 61.1% reported before). */
export const TRACKING = {
  source: 'Commit f010857',
  commit: 'f010857',
  date: '2026-12-02',
  coverage: 0.565,
  coverage640: 0.419,
};

/** MEVA 1080p, 60 clips (30 per room), sit down + stand up, 267 labelled. 640 px, before 21 Nov. */
export const SIT_STAND = {
  source: 'Commits 603d175 (rules) and 8afd82b (skeleton model)',
  rows: [
    { label: 'Posture rules, no seats', p: 0.185, r: 0.491, f1: 0.269 },
    { label: 'Posture rules + marked seats', p: 0.22, r: 0.412, f1: 0.287 },
    { label: 'Skeleton TCN, clips never trained on', p: 0.402, r: 0.502, f1: 0.447 },
  ] as Score[],
  /** skeleton TCN trained on one MEVA room, tested on the other (8afd82b) */
  crossRoom: { g421ToG331: 0.357, g331ToG421: 0.276 },
};

/** MEVA: enter / exit F1, frame edge vs. marked door zones. 640 px, before 21 Nov. */
export const DOORS = {
  source: 'Commit cb8f991',
  rows: [
    { event: 'Enter', edge: 0.092, doors: 0.356 },
    { event: 'Exit', edge: 0.067, doors: 0.433 },
  ],
};

/** MEVA: on a call, 40 labelled. The tightening of 9 Nov at 640 px (limits 0.4 / 0.6); the rule
 *  in use now was re-tuned at 960 px (1b3f2ab) and scores MEVA_NOW.calls. History only. */
export const ON_CALL = {
  source: 'Commit fc3359d',
  before: { found: 20, falseAlarms: 316, p: 0.06, r: 0.5 },
  after: { found: 7, falseAlarms: 10, p: 0.412, r: 0.175 },
};

/** MEVA: phone use, 469 labelled (the scorer pools calls and texting); wrists only vs. wrist AND
 *  detected hand. 640 px with a 1 s activity minimum, before 18 Nov (now 2 s, 8ca3846). */
export const PHONE = {
  source: 'Commit 0e49942',
  wrists: { falseAlarms: 241, p: 0.505, r: 0.525, f1: 0.515 },
  withHands: { falseAlarms: 157, p: 0.586, r: 0.473, f1: 0.524 },
};

/** MM-Office held-out: 66 recordings, each camera judged alone, four events pooled. */
export const MM_OFFICE_HELD_OUT = {
  source: 'Commit 97a709c',
  p: 0.211, r: 0.356, f1: 0.265,
};

/** MM-Office tuning: false alarms as each rule was added (two cameras agreeing). */
export const TUNING = {
  source: 'Commit 77f83dc, 22 tuning recordings, 44 labelled events',
  steps: [
    { step: 'Baseline', falseAlarms: 216, f1: 0.116 },
    { step: '+ 3 s id confirmation', falseAlarms: 109, f1: 0.211 },
    { step: '+ enter/exit at the edge only', falseAlarms: 40, f1: 0.268 },
    { step: '+ 5 s id stitching', falseAlarms: 23, f1: 0.405 },
  ],
};

/** Hand detector, 64 held-out EgoHands frames. */
export const HAND_DETECTORS = {
  source: 'README, Accuracy',
  rows: [
    { label: 'YOLO11n (trained here)', p: 0.98, r: 0.951, f1: 0.965 },
    { label: 'SSDlite (trained here)', p: 0.963, r: 0.888, f1: 0.924 },
    { label: 'MediaPipe', p: 0.964, r: 0.517, f1: 0.673 },
  ] as Score[],
};

export const SPEED = {
  /** measured at the earlier 640 px setting (office/cache.py:4) */
  officeT4: { fps: 75, what: '352 MM-Office videos in 136 min on a Kaggle T4', source: 'Commit a130e48' },
  handM1: { fps: 29, what: 'all four hand stages, end to end, Apple M1 Pro', source: 'README' },
  /** the pose model alone, per 1080p frame on a laptop CPU: 960 px is today's default */
  laptopPose: { ms: 191, ms640: 109, source: 'Commit ee56a40' },
};

export const MODELS = [
  { name: 'YOLO11n-pose', role: 'People and 17 body keypoints, one pass', trained: false },
  { name: 'ByteTrack', role: 'A stable anonymous id per person', trained: false },
  /** the default object model since b4ebe83 (3 Dec): it found 30 of 34 laptops on staged office video where YOLO11n found 14 */
  { name: 'YOLO11s (COCO)', role: 'Phones, laptops, keyboards, monitors, mice', trained: false },
  { name: 'Hand YOLO11n', role: 'Hands, as extra evidence for phone use', trained: true, size: '5.4 MB' },
  { name: 'Skeleton TCN', role: 'Sit down and stand up from 3 s of keypoints', trained: true, size: '224 KB' },
];

/** MEVA: "in conversation", per person, on the 60 test clips. Limits chosen on 123 training clips.
 *  The rule was first scored at b7640e8. It has since judged which way bodies face (2e0d94f),
 *  asked someone at a computer to turn to the other person (993b014), and counted a visit to a
 *  seated person's desk (051d4ed, ffe61c9). The figures below are ffe61c9's final scoring of the
 *  test clips: precision 0.652 -> 0.646, recall 0.348 -> 0.365 against the rule just before the
 *  desk visits. `rule` is today's. */
export const TALKING = {
  source: 'Commit ffe61c9',
  commit: 'ffe61c9',
  date: '2026-12-03',
  /** share of the time it named that was really talking */
  p: 0.646,
  /** share of all talking time found */
  r: 0.365,
  rule: 'within 2.5 torso lengths of each other, of similar size or one just behind the other and facing each other, neither walking nor looking away (someone at a computer must turn to the other), or one standing within 2 torso lengths of a seated one with their head turned to them (a desk visit), for about 3 s',
  /** the first scoring (b7640e8), of the first rule, with its breakdowns: among labelled people
   *  only, if it named everyone, and of the time the talker was detected at all. Measured together
   *  and not since; never shown beside today's p and r. */
  first: { commit: 'b7640e8', p: 0.62, pLabelled: 0.87, pEveryone: 0.58, r: 0.32, rDetected: 0.47 },
};

/** Door check-in (checkin.py): faces matched against people enrolled on purpose. */
export const CHECKIN = {
  source: 'Commits e102dd6, 8bb6f87 and 2d5ba0a; checkin.py',
  /** a followed face is named after this many matches to one person */
  matchesToName: 3,
  /** office/faces.py MATCH: cosine similarity needed to call a face an enrolled person */
  match: 0.4,
  /** an unmatched face is logged as unknown after this long */
  unknownAfterS: 2,
  /** checkin.py run --away-s default: not seen this long means checked out when last seen */
  awayS: 60,
};
