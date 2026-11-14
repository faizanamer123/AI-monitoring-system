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

/** MEVA 1080p, 60 clips (30 per room), sit down + stand up, 267 labelled. */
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

/** MEVA: enter / exit F1, frame edge vs. marked door zones. */
export const DOORS = {
  source: 'Commit cb8f991',
  rows: [
    { event: 'Enter', edge: 0.092, doors: 0.356 },
    { event: 'Exit', edge: 0.067, doors: 0.433 },
  ],
};

/** MEVA: on a call, 40 labelled. */
export const ON_CALL = {
  source: 'Commit fc3359d',
  before: { found: 20, falseAlarms: 316, p: 0.06, r: 0.5 },
  after: { found: 7, falseAlarms: 10, p: 0.412, r: 0.175 },
};

/** MEVA: phone use, 469 labelled (the scorer pools calls and texting); wrists only vs. wrist AND detected hand. */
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
  officeT4: { fps: 75, what: '352 MM-Office videos in 136 min on a Kaggle T4', source: 'Commit a130e48' },
  handM1: { fps: 29, what: 'all four hand stages, end to end, Apple M1 Pro', source: 'README' },
};

export const MODELS = [
  { name: 'YOLO11n-pose', role: 'People and 17 body keypoints, one pass', trained: false },
  { name: 'ByteTrack', role: 'A stable anonymous id per person', trained: false },
  { name: 'YOLO11n (COCO)', role: 'Phones, laptops, keyboards, monitors, mice', trained: false },
  { name: 'Hand YOLO11n', role: 'Hands, as extra evidence for phone use', trained: true, size: '5.4 MB' },
  { name: 'Skeleton TCN', role: 'Sit down and stand up from 3 s of keypoints', trained: true, size: '224 KB' },
];
