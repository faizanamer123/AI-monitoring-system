/**
 * Photo slots. Each photo is a generated illustration (OpenAI, from the prompts in
 * meta/ASSETS.md), dropped into src/assets/photos/<slug>.(png|jpg|jpeg|webp). A slot
 * whose file is missing falls back to its SVG drawing, so the site builds either way.
 *
 * Generated photos are illustrations, never recordings: every one is captioned or
 * covered by a nearby note that says so (meta/ASSETS.md, compliance skill).
 */
import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/photos/*.{png,jpg,jpeg,webp}', { eager: true });

/** A tracker box drawn over a photo, in the image's own pixels (render size 1536×1024). */
export interface Box { x: number; y: number; w: number; h: number; label: string; tone: 'sitting' | 'standing' | 'walking' }

export interface Slot {
  slug: string;
  alt: string;
  /** CSS object-position for the crop */
  position: string;
  /** a label in the monitor's own style, shown over the photo */
  tag?: string;
  /** a posture colour, or amber for the SIT DOWN flash text (the site's moment colour; the monitor writes it in red) */
  tagTone?: Box['tone'] | 'moment';
  /** boxes are placed by hand after the image exists (meta/ASSETS.md, step 4) */
  boxes?: Box[];
}

export const SLOTS = {
  hero: {
    slug: 'hero-office',
    alt: 'Generated illustration: a bright open-plan office: one person working at a desk, one standing on a phone call, one walking toward the door.',
    // right-aligned like the overlay's preserveAspectRatio="xMaxYMid slice", so boxes stay on people
    position: '100% 50%',
    // placed on the rendered photo (meta/photos-source/hero-office.png, 1536×1024)
    boxes: [
      { x: 772, y: 432, w: 230, h: 416, label: 'P3 sitting | working', tone: 'sitting' },
      { x: 1068, y: 298, w: 74, h: 232, label: 'P5 standing | on a call', tone: 'standing' },
      { x: 1440, y: 346, w: 82, h: 258, label: 'P7 walking', tone: 'walking' },
    ] as Box[],
  },
  posture: { slug: 'cap-posture', alt: 'Generated illustration: an office with one person seated at a desk, one standing and one walking past.', position: 'center 45%', tag: 'P3 sitting', tagTone: 'sitting' },
  'sit-down-stand-up': { slug: 'cap-sit-stand', alt: 'Generated illustration: a person lowering themselves onto an office chair at a desk.', position: 'center 40%', tag: 'SIT DOWN', tagTone: 'moment' },
  'enter-exit': { slug: 'cap-enter-exit', alt: 'Generated illustration: a person stepping through an office doorway into the room.', position: 'center 40%', tag: 'P7 walking', tagTone: 'walking' },
  'phone-use': { slug: 'cap-phone-use', alt: 'Generated illustration: a person at a desk looking down at a phone held in both hands.', position: 'center 45%', tag: 'P4 sitting | using a phone', tagTone: 'sitting' },
  'phone-calls': { slug: 'cap-on-call', alt: 'Generated illustration: a person standing by a window with a phone held to their ear.', position: 'center 40%', tag: 'P5 standing | on a call', tagTone: 'standing' },
  'computer-work': { slug: 'cap-computer-work', alt: 'Generated illustration: a person seated at a desk, typing at a keyboard in front of a monitor.', position: 'center 45%', tag: 'P2 sitting | working', tagTone: 'sitting' },
  privacy: { slug: 'privacy-room', alt: 'Generated illustration: an empty meeting room after a meeting: chairs pushed back, a laptop with a small webcam on the table, daylight from the window.', position: 'center 50%' },
  getStarted: { slug: 'getstarted-desk', alt: 'Generated illustration: a laptop on a tidy desk with a small webcam on a mini tripod beside it, a notebook, a plant and an amber mug.', position: '70% 50%' },
} satisfies Record<string, Slot>;

export type SlotName = keyof typeof SLOTS;

/** The image for a slot, or undefined while it has not been generated yet. */
export function photo(name: SlotName): ImageMetadata | undefined {
  const slug = SLOTS[name].slug;
  const hit = Object.entries(files).find(([path]) => path.split('/').pop()!.replace(/\.[a-z]+$/i, '') === slug);
  return hit?.[1].default;
}

export const anyPhoto = () => Object.keys(files).length > 0;
