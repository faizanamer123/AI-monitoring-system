/**
 * The simulated story's outline, light enough to load with the page (no motion data): its loop,
 * its chapters (for the teaser's chapter ticks and Previous / Next), and the rows the monitor
 * writes during it (rows.data.ts, baked from office_monitor.Rules by
 * web/scripts/sample_rules.py --bake). scene.ts moves the people; this says what happens when.
 */
export { ROWS, type SampleRow } from './rows.data.ts';

/** seconds in one pass of the story (scene.ts CYCLE) */
export const LOOP = 96;

export interface Chapter {
  /** a short name, three words at most */
  name: string;
  /** seconds into the story */
  start: number;
  end: number;
}

/** In story order; together they need not cover the whole loop (quiet stretches between them). */
export const CHAPTERS: Chapter[] = [
  // P7 comes in at the back, is counted, crosses and leaves; P2 puts the phone down
  { name: 'Comes in', start: 1.5, end: 16.5 },
  // P2's phone rings: up from the desk, to the window on the call, back, sits down
  { name: 'Takes a call', start: 26, end: 48.5 },
  // P5 leaves the conversation, waits at the back of the room, comes back to P4
  { name: 'Steps away', start: 55.5, end: 76.5 },
  // P2 stops working and picks the phone up again (the loop then begins on the phone)
  { name: 'Phone again', start: 93, end: 96 },
];
