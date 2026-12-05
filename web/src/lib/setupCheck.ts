/**
 * The setup check: four answers -> an office_monitor.py command, a reason for every flag,
 * and the caveats that apply. Pure, so it is unit-tested against the real flag list.
 *
 * Every flag and behaviour here is from office_monitor.py's parse_args() and the
 * scored runs in meta/RESEARCH.md; nothing is tuned advice that was never measured,
 * except --every, which says so.
 */
import { DOORS, MEVA_NOW, PHONE, SIT_STAND } from '../data/facts.ts';

const f3 = (v: number) => v.toFixed(3);

export const QUESTIONS = [
  {
    id: 'source',
    title: 'What will it watch?',
    hint: 'Where the picture comes from decides how events are timed and where people can enter.',
    options: [
      { value: 'webcam', label: 'A laptop or desk webcam', note: 'Live, people close to the lens' },
      { value: 'room', label: 'A room camera on this computer', note: 'USB, 720p or more; picked by device number' },
      { value: 'files', label: 'Recorded video files', note: 'A file, a folder or a list' },
      { value: 'lowres', label: 'Low-resolution recordings', note: 'Below 720p, small people' },
    ],
  },
  {
    id: 'goal',
    title: 'What do you need most?',
    hint: 'Posture, phone use, calls and computer work are always on. Some answers need more.',
    options: [
      { value: 'posture', label: 'Sitting, standing and walking', note: 'And for how long' },
      { value: 'doors', label: 'People coming in and going out', note: 'Entries and exits' },
      { value: 'phones', label: 'Phone use and calls', note: 'In any posture' },
      { value: 'sitstand', label: 'The moment people sit down or stand up', note: 'As events, not stretches' },
    ],
  },
  {
    id: 'tradeoff',
    title: 'Which matters more to you?',
    hint: 'Every rule trades missed events against false alarms.',
    options: [
      { value: 'precision', label: 'Fewer false alarms', note: 'Miss some real events rather than invent them' },
      { value: 'recall', label: 'Catching more events', note: 'Accept more false alarms' },
      { value: 'speed', label: 'Speed on a slow machine', note: 'A laptop CPU, no GPU' },
      { value: 'unsure', label: 'Not sure yet', note: 'Start from the defaults' },
    ],
  },
  {
    id: 'display',
    title: 'What should it show or keep?',
    hint: 'Only rows are written unless you ask for more.',
    options: [
      { value: 'show-blur', label: 'A live window, faces blurred', note: 'Press q in it to stop' },
      { value: 'show', label: 'A live window', note: 'Boxes, skeletons, labels' },
      { value: 'log', label: 'Nothing but the log', note: 'No window' },
      { value: 'video', label: 'An annotated video to review', note: 'Faces blurred' },
    ],
  },
] as const;

export type Answers = { source: string; goal: string; tradeoff: string; display: string };
export interface Recommendation {
  steps: { comment: string; cmd: string }[];
  flags: { flag: string; why: string }[];
  caveats: string[];
}

const live = (a: Answers) => a.source === 'webcam' || a.source === 'room';

export function recommend(a: Answers): Recommendation {
  const args: string[] = [];
  const flags: Recommendation['flags'] = [];
  const caveats: string[] = [];
  const steps: Recommendation['steps'] = [];
  const add = (flag: string, why: string, value?: string) => {
    args.push(value ? `${flag} ${value}` : flag);
    flags.push({ flag: value ? `${flag} ${value}` : flag, why });
  };

  // 1. where the picture comes from
  if (live(a)) {
    flags.push({ flag: '(no --video)', why: 'Without --video it opens camera 0 and asks for 1280×720; use --camera N for another device. Network (RTSP) cameras are not supported as written.' });
  } else {
    add('--video', 'A file, a folder of videos or a .txt list of paths; events are timed by the video itself.', 'videos/');
  }
  if (a.source === 'lowres') {
    add('--objects', 'Searches for phones and computers in crops around each person, meant for low-resolution cameras. The scored phone runs used this setting.', 'person');
  }

  // 2. what you need
  const needsZones = a.goal === 'doors';
  if (needsZones) {
    const name = live(a) ? 'camera0' : 'NAME';
    const from = live(a) ? '--camera 0' : '--video videos/NAME.mp4';
    steps.push({ comment: 'once per camera: drag a box over each door, Enter after each, Esc when done', cmd: `python mark_zones.py config/zones.yaml ${name} ${from}` });
    add('--zones', `Counts enter and exit only inside the doors you marked. On MEVA this raised F1 from ${f3(DOORS.rows[0].edge)} to ${f3(DOORS.rows[0].doors)} (enter) and ${f3(DOORS.rows[1].edge)} to ${f3(DOORS.rows[1].doors)} (exit).`, 'config/zones.yaml');
    if (live(a)) caveats.push('On a live camera the frame-edge rule is off by default, so without marked doors there are no enter or exit events unless you pass --enter-exit edge.');
    if (!live(a)) caveats.push('NAME must appear in the video file names; the zones apply to every video whose name contains it.');
  }
  if (a.goal === 'sitstand') {
    add('--skeleton-model', `Uses the trained model instead of the posture rule for sit down and stand up. Scored F1 ${f3(SIT_STAND.rows[2].f1)} against ${f3(SIT_STAND.rows[1].f1)} in an offline test on MEVA; the live path was not re-scored.`, 'models/skeleton_tcn.pt');
    caveats.push('Sit-down and stand-up events from the model arrive about 1.5 s after they happen.');
  }
  if (a.goal === 'phones' && a.source !== 'lowres') {
    caveats.push('The phone and call scores quoted here were measured with per-person crops (--objects person); the default whole-frame search was not scored for phones.');
  }
  if (a.goal === 'phones') {
    caveats.push(`Calls are often missed: on MEVA the call rule found ${MEVA_NOW.calls.found} of ${MEVA_NOW.calls.labelled} calls, with ${MEVA_NOW.calls.falseAlarms} false alarms (a later run cut those to ${MEVA_NOW.callsLater.falseAlarms}).`);
  }

  // 3. the trade-off
  if (a.tradeoff === 'precision' && a.goal === 'phones') {
    add('--hands', `Also requires a detected hand on the phone. On MEVA phone use went from ${PHONE.wrists.falseAlarms} false alarms to ${PHONE.withHands.falseAlarms}, precision ${f3(PHONE.wrists.p)} to ${f3(PHONE.withHands.p)}, recall ${f3(PHONE.wrists.r)} to ${f3(PHONE.withHands.r)}.`);
  } else if (a.tradeoff === 'precision') {
    caveats.push('--hands changes only phone use and calls, so it is left out here.');
  }
  if (a.tradeoff === 'speed') {
    add('--every', 'Processes every 3rd frame instead of every 2nd. Faster; its effect on the scores was not measured.', '3');
    caveats.push('On a laptop CPU the pose model took about 85 s per MM-Office clip; a GPU is much faster.');
  }

  // 4. what it shows or keeps
  if (a.display === 'show-blur') { add('--show', 'Opens a window with boxes, skeletons and labels; press q in it to stop cleanly.'); add('--blur-faces', 'Blurs the heads of detected people in anything shown or saved.'); }
  if (a.display === 'show') add('--show', 'Opens a window with boxes, skeletons and labels; press q in it to stop cleanly.');
  if (a.display === 'video') {
    add('--save-video', 'Writes an annotated .mp4 next to the log.');
    add('--blur-faces', 'Blurs the heads of detected people in the saved video.');
    if (live(a)) add('--show', 'A live run can only be stopped cleanly with q in this window; Ctrl+C would lose the open stretches and summary.csv.');
  }
  if (a.display === 'log' && live(a)) {
    caveats.push('A live run without --show can only be stopped with Ctrl+C, which skips the last open stretches and summary.csv. Add --show if you can.');
  }

  steps.push({ comment: 'the run; rows land in ../results/runs/', cmd: ['python office_monitor.py', ...args].join(' ') });
  steps.push({ comment: 'then watch it in the dashboard', cmd: 'python serve_dashboard.py' });
  caveats.push('This is a starting point built from the flags and the scored runs, not a guarantee for your room.');
  return { steps, flags, caveats };
}
