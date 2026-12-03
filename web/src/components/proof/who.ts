/**
 * Words for the landing page's live view, shared by the server render (no-JS) and the script, so
 * both say the same thing: "Sitting · at a computer", "Standing · with P5", "Just arrived".
 */
import type { LivePerson } from '../../lib/live';

const POSTURE: Record<string, string> = { sitting: 'Sitting', standing: 'Standing', walking: 'Walking' };
const ACTIVITY: Record<string, string> = { working: 'at a computer', using_phone: 'on the phone', on_call: 'on a call' };

export function whoWords(p: LivePerson): string {
  if (!p.confirmed) return 'Just arrived';
  const parts = [p.posture ? POSTURE[p.posture] : 'Posture unclear'];
  if (p.activity) parts.push(ACTIVITY[p.activity] ?? p.activity);
  if (p.with.length) parts.push(`with ${p.with.map((i) => `P${i}`).join(', ')}`);
  return parts.join(' · ');
}

export const shortDur = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

/** People in the order the list shows them: counted first, then by number. */
export const listOrder = (people: LivePerson[]) => [...people].sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || a.id - b.id);
