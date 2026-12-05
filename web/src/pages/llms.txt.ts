import type { APIRoute } from 'astro';
import { BRANCH, BRANCH_URL, DOORS, MEVA_NOW, mevaSource, MM_OFFICE_HELD_OUT, ON_CALL, PHONE, SIT_STAND } from '../data/facts';
import { url } from '../lib/url';
import { FAQS } from '../data/faqs';

// A plain-text summary for language models and other non-browser readers (llms.txt convention).
// Only what the pages say: a section, number or claim that left the pages leaves this file too.
const f = (v: number) => v.toFixed(3);
const tcn = SIT_STAND.rows[2];
const rules = SIT_STAND.rows[1];

export const GET: APIRoute = ({ site }) => {
  // absolute links once SITE_URL is set; site-relative (BASE_PATH-aware) before that
  const link = (p = '') => (site ? new URL(url(p), site).href : url(p));
  const text = `# Roomlog

> Roomlog (repository: AI-monitoring-system) is an office activity monitor for a webcam or recorded video. It tracks each person in view
> (YOLO11n-pose + ByteTrack), labels sitting, standing and walking, flags phone calls,
> phone use and desk work, and records sit down, stand up, enter and exit. It stores a
> table of events (SQLite + CSV), not video, and the room monitor never identifies anyone: P3
> is a track within one video. A separate, optional door check-in (checkin.py) recognises the
> faces of people enrolled for it on purpose. The monitor lives on the ${BRANCH} branch; main
> has only the hand pipeline.

## Pages
- [Overview](${link()}): what it writes down instead of video, the six capabilities, how a frame becomes a row, measured results, the dashboard, privacy and what is written to disk, questions
- [Get started](${link('get-started/')}): install, a four-question setup check that builds your command, run, watch it in the dashboard, troubleshooting
- [Dashboard](${link('dashboard/')}): open events.csv (and the door's checkins.csv), follow a live run via serve_dashboard.py with a Right now view of who is in view as stick figures, process a video on this computer and watch it play out like a live camera, or explore simulated sample data. A one- or two-sentence summary, key figures, people in view over time with entries and exits, a moments feed, how time was spent, time in view per track, cameras compared, a timeline per camera, the people table and the full event log; every chart has a table view
- [Source code, ${BRANCH} branch](${BRANCH_URL})
- [Full text](${link('llms-full.txt')}): this file plus the capabilities, the scored runs and the Get started questions

## Measured results (from the repository's commit messages and README)
- Sit down / stand up, MEVA, 267 labelled events: posture rules + marked seats P ${f(rules.p)} R ${f(rules.r)} F1 ${f(rules.f1)}; opt-in skeleton TCN (--skeleton-model), offline test on unseen clips, P ${f(tcn.p)} R ${f(tcn.r)} F1 ${f(tcn.f1)} (${SIT_STAND.source})
- Enter / exit F1, MEVA: frame edge ${f(DOORS.rows[0].edge)} / ${f(DOORS.rows[1].edge)}, marked door zones ${f(DOORS.rows[0].doors)} / ${f(DOORS.rows[1].doors)} (${DOORS.source})
- Today's defaults (pose model at 960 px, hand check on), MEVA, ${MEVA_NOW.clips} clips, overall score F1: phone use ${f(MEVA_NOW.phone)} (${mevaSource('phone')}); sit down / stand up ${f(MEVA_NOW.sitStand)} (${mevaSource('sitStand')}); enter / exit ${f(MEVA_NOW.enterExit)} (${mevaSource('enterExit')})
- On a call, MEVA, ${MEVA_NOW.calls.labelled} labelled, rule at 960 px: ${MEVA_NOW.calls.found} found, ${MEVA_NOW.calls.falseAlarms} false alarms, precision ${f(MEVA_NOW.calls.p)}, recall ${f(MEVA_NOW.calls.r)} (${mevaSource('calls')}); a later run cut the false alarms to ${MEVA_NOW.callsLater.falseAlarms} without reporting the calls found (commit ${MEVA_NOW.callsLater.commit}); an earlier 640 px rule scored precision ${f(ON_CALL.after.p)} (${ON_CALL.source})
- Phone use (calls and texting pooled), MEVA, 469 labelled, phones searched in per-person crops: wrists only F1 ${f(PHONE.wrists.f1)}; with the opt-in --hands F1 ${f(PHONE.withHands.f1)} (${PHONE.source})
- MM-Office, 66 held-out recordings, one camera at a time, four event types: P ${f(MM_OFFICE_HELD_OUT.p)} R ${f(MM_OFFICE_HELD_OUT.r)} F1 ${f(MM_OFFICE_HELD_OUT.f1)} (${MM_OFFICE_HELD_OUT.source})
- Scoring: a moment counts if it falls inside a labelled event of the same type widened by 2 s; a phone activity counts if it overlaps a labelled one. Matched by type and time, not by person.
- Not measured: durations, the working activity, accuracy per person, the frame rate on a live webcam, the skeleton model inside the live monitor, and phones with the default whole-frame search.

## Questions
${FAQS.home.map((q) => `### ${q.q}\n${q.a}`).join('\n\n')}
`;
  return new Response(text, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
