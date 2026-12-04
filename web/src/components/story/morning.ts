/**
 * P3's morning, as the log keeps it and as the camera saw it (DayTimeline.astro, "A whole morning,
 * in eight lines"). Every value is an example and labelled as one on the page.
 *
 *  - ROWS: the eight lines of the receipt, the key rows events.db would hold for this morning, in
 *    the plain words the dashboard uses (a moment has no end).
 *  - MORNING: the time-lapse, ONE array: for each receipt row, the frame on screen (one fixed
 *    camera, meta/ASSETS.md "The morning, as a time-lapse"), the clock, P3's box in that frame in
 *    image pixels (1536 × 1024) and the monitor's label for it; then the empty room after the
 *    last row. Consecutive rows with the same frame and time play as one step.
 *
 * The boxes are the monitor's own: the pose model (models/yolo11n-pose.pt, conf 0.25, imgsz 1536)
 * run on each shipped frame in src/assets/photos/, one person per frame (2026-12-03). If a frame is
 * re-rendered, run it again and replace that frame's box.
 */
import type { SlotName } from '../../data/photos';

export type Moment = 'enter' | 'sit-down' | 'stand-up' | 'exit';
export interface Row { start: number; end?: number; what: string; moment?: Moment }

/** an example run that started at 08:57:00 on camera0; times in seconds from that start */
export const START = 8 * 3600 + 57 * 60;
export const ROWS: Row[] = [
  { start: 71.6, what: 'Came in', moment: 'enter' },
  { start: 121.3, what: 'Sat down', moment: 'sit-down' },
  { start: 121.3, end: 4512.4, what: 'Sitting' },
  { start: 140.5, end: 2938.2, what: 'Working at a computer' },
  { start: 2995.0, end: 3478.6, what: 'On a call' },
  { start: 3501.3, end: 4466.0, what: 'Working at a computer' },
  { start: 4512.4, what: 'Stood up', moment: 'stand-up' },
  { start: 4575.9, what: 'Left', moment: 'exit' },
];

const two = (n: number) => String(n).padStart(2, '0');
/** clock time of a row start, "08:58:11" */
export const clock = (t: number) => { const s = Math.floor(START + t); return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`; };

export interface Box { x: number; y: number; w: number; h: number }
export interface Beat {
  /** the receipt row this frame prints (null: after the last row) */
  row: number | null;
  slot: SlotName;
  /** the clock in the frame's corner */
  time: string;
  /** P3's box in that frame, in image pixels (1536 × 1024); null: nobody in view */
  box: Box | null;
  /** the monitor's label for that box, in its plain words */
  label: string | null;
}

export const MORNING: Beat[] = [
  { row: 0, slot: 'day-arrive', time: clock(ROWS[0].start), box: { x: 1423, y: 318, w: 98, h: 274 }, label: 'P3 walking' },
  { row: 1, slot: 'day-sit', time: clock(ROWS[1].start), box: { x: 544, y: 355, w: 326, h: 656 }, label: 'P3 sitting' },
  { row: 2, slot: 'day-sit', time: clock(ROWS[2].start), box: { x: 544, y: 355, w: 326, h: 656 }, label: 'P3 sitting' },
  { row: 3, slot: 'day-work', time: clock(ROWS[3].start), box: { x: 560, y: 357, w: 346, h: 650 }, label: 'P3 sitting | working' },
  { row: 4, slot: 'day-call', time: clock(ROWS[4].start), box: { x: 482, y: 357, w: 483, h: 649 }, label: 'P3 sitting | on a call' },
  { row: 5, slot: 'day-work', time: clock(ROWS[5].start), box: { x: 560, y: 357, w: 346, h: 650 }, label: 'P3 sitting | working' },
  { row: 6, slot: 'day-stand', time: clock(ROWS[6].start), box: { x: 622, y: 320, w: 351, h: 693 }, label: 'P3 standing' },
  { row: 7, slot: 'day-leave', time: clock(ROWS[7].start), box: { x: 1387, y: 279, w: 149, h: 428 }, label: 'P3 walking' },
  { row: null, slot: 'day-empty', time: '10:15:00', box: null, label: null },
];

/**
 * Where a box's label hangs: from the box's top-left corner, or, for a box in the right quarter of the
 * picture (P3 walking in and out by the doorway), from its top-right corner, kept 16 image px inside
 * the edge, so the words never run out of the frame. A style for the label (DayTimeline .lapse__tag).
 */
export const tagSide = (b: Box | null): string =>
  b && b.x + b.w / 2 > 1536 * 0.75 ? `--side:1;--rx:${Math.min(b.x + b.w, 1536 - 16) - b.x}` : '';

export type Tone = 'walking' | 'sitting' | 'standing';
/** the box colour follows the posture in the label */
export const toneOf = (label: string | null): Tone => (label?.includes('walking') ? 'walking' : label?.includes('standing') ? 'standing' : 'sitting');

/** the frame the page shows at rest (phones, reduced motion, no JS, captures): P3 at work */
export const REST_SLOT: SlotName = 'day-work';
