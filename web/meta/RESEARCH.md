# Research: the repository as the source of truth

Phase 1 output (research-specialist), corrected by the first fact check (FACT_CHECK.md,
round 1). Branch `office-monitor`, HEAD 1dda21d. Every number has a source; if a claim
is not here or in the repo, it does not go on the site.

## 1. What it is

Two things in one repository. The **office activity monitor** (`office_monitor.py`,
`office/`) watches a webcam or recorded video, finds every person with YOLO11n-pose and
ByteTrack, gives each an anonymous per-video id, labels posture (sitting / standing /
walking) by rules measured in torso lengths, labels activity (on a call / using a
phone / working at a computer) from a stock COCO object detector and optionally the
project's hand detector, and records moments (sit down, stand up, enter, exit). It
writes a timeline of events to SQLite and CSV, plus a per-person summary; no video
unless asked (`office_monitor.py:21-22`, `office/events.py:15-16`). Before it, the
repository was a **real-time hand pipeline** (detect, segment, 21 landmarks, track,
gestures), documented in the README. Earlier still (2022) it was a Python port of the
EgoHands MATLAB toolkit (README:594-597; reworked in 96111ac, 2026-09-06).

**Branches.** `main` (the default) has the hand pipeline only; the office monitor, its
evaluation and `mark_zones.py` exist only on `office-monitor`. `serve_dashboard.py` and
`web/` are new and must be committed and pushed before a fresh clone can use them.

## 2. Capabilities (default vs opt-in, scored or not)

| Capability | How | Default? | Scored? |
|---|---|---|---|
| Person + id | YOLO11n-pose (17 COCO keypoints) + ByteTrack (`tracker.yaml`: track_buffer 90 ≈ 6 s). Nested boxes ≥ 80% inside a better one dropped (`perception.py:86-110`) | yes | indirectly |
| Posture | knee ≥ 0.6 torso lengths below hip = standing, ≤ 0.4 = sitting, between = unknown; knees hidden: box ≥ 2.8 torso lengths = standing, short = unknown (`posture.py:47-49`). Walking: hips > 1.0 torso length/s (`:50`). Still < 0.3 TL/s for 5 s with no evidence = sitting, backdated, never a sit-down (`:51-52`, `office_monitor.py:293-294`). 1 s vote | yes | **no** (durations never measured) |
| Sit down / stand up (rules) | observed posture only; standing+walking = upright; new state must hold 1 s; no event across a > 5 s gap (`events.py:45-82`); with seats marked, only at a seat (`office_monitor.py:299`) | yes | MEVA, 603d175 |
| Sit down / stand up (skeleton TCN) | 3 s window of 17 keypoints at 15 samples/s, checks every 0.5 s, fires at score ≥ 0.95, no repeat within 3 s, ~1.5 s late (`skeleton.py`, 96df237) | **opt-in** `--skeleton-model` | **offline only** (`train_skeleton.py`, 8afd82b); the live path was not re-scored |
| Enter / exit | frame edge (box within 5% of border, `stitch.py:20-24`), or marked door zones (`zones.py`); edge is on for video files and **off by default for live cameras** (`office_monitor.py:177-180`); door zones apply live | edge for video | MEVA, cb8f991 |
| Using a phone | phone within 0.6 TL of a wrist (`activity.py:36`); with `--hands` the phone must also touch a detected hand ("and" mode) | wrists by default; hands **opt-in** | MEVA, 0e49942 (phones searched in per-person crops, `--objects person`) |
| On a call | phone within 0.4 TL of the head **and** a wrist raised within 0.6 (`activity.py:34-35`; was 0.7, fc3359d) | yes | MEVA, fc3359d (per-person crops) |
| Working at a computer | seated, laptop / keyboard / tv / mouse centre inside the person box widened 50% (`activity.py:37`, `objects.py:26`) | yes | **no** (6dda4d7 only checked by eye) |
| Face blur | blurs heads of detected people with a head keypoint conf > 0.3, sized from ear-to-ear or box width (`office_monitor.py:111-128`) | **opt-in** `--blur-faces` | n/a |

Activities are not held through blind spots ("no activity" is a real answer); posture
is held through up to 10 s of unknown (`office_monitor.py:49, 262-269`). Ids write
nothing until they have existed 3 s (`--confirm-s`), lost ids are re-joined within
5 s and 0.75 box heights (`--stitch-gap`, `stitch.py`).

## 3. Data flow

Frame (webcam asks for 1280×720, wall-clock time; files use video time; every 2nd
frame by default) → `PersonTracker` → `ObjectDetector` (`--objects frame|person|off`,
default frame, every 0.33 s, remembered 2 s) → `HandFinder` (with `--hands`, only near
people with a phone) → optional cache (`--save-tracks`: boxes + keypoints per frame,
no images) → `Rules` (dedupe, stitch, seats, posture, activity, door/edge, changes,
two `EventLog`s) → `EventStore` (`events.db` + `events.csv`, appended per session id)
→ `summary.csv` at the end. `--tracks DIR` replays rules from the cache ("seconds
instead of hours"). Display with `--show` / `--save-video`: boxes, skeletons,
`P3 sitting | on_call` labels, object boxes, and a flash for **sit down / stand up
only** (2.5 s). Zones are never drawn. Stop with q / Esc in the window: Ctrl+C skips
`rules.finish()` and `write_summary()`.

## 4. Measured results (all in `src/data/facts.ts`)

Matching (`evaluate_office.py:17-19`, `evaluate_meva.py:6-13`): a **moment** counts if
it falls inside a labelled event of the same type widened by 2 s each side; a **phone
activity** counts if it overlaps a labelled one. By type and time, not by person.
95% ranges are computed by resampling but **not recorded** anywhere.

- MEVA sit/stand, 60 clips (30 per camera, G421 school cafeteria, G331 bus-station
  waiting room), 267 labelled: rules no seats P .185 R .491 F1 .269; rules + seats
  P .220 R .412 F1 .287 (603d175). Skeleton TCN, offline: P .402 R .502 F1 .447;
  cross-room 0.357 (train G421 → test G331) and 0.276 (train G331 → test G421) (8afd82b).
- MEVA enter / exit F1: edge .092 / .067 → doors .356 / .433 (cb8f991).
- MEVA on a call, 40 labelled: before 20 found / 316 false, P .060 R .500; after 7
  found / 10 false, P .412 R .175 (fc3359d).
- MEVA phone use, 469 labelled: wrists only P .505 R .525 F1 .515, 241 false; wrist and
  hand P .586 R .473 F1 .524, 157 false (0e49942).
- MM-Office tuning split (22 recordings, 44 labelled events, two of four cameras
  agreeing): false alarms 216 → 109 (confirm 3 s) → 40 (edge only) → 23 (stitch 5 s),
  F1 .116 → .211 → .268 → .405; a 3 s hold cut false alarms to 14 but F1 fell to .343,
  so it was dropped (77f83dc). Changes were kept on F1.
- MM-Office held-out, 66 recordings, each camera alone, four events pooled, frozen
  rules: P .211 R .356 F1 .265 (97a709c). Measured before zones, seats, the call rule,
  hands and the skeleton model.
- Hand detectors, 64 held-out EgoHands frames, F1: YOLO11n .965, SSDlite .924,
  MediaPipe .673 (README Accuracy). Hand pipeline ~29 fps end to end on an M1 Pro
  (README:51).
- Speed: 352 MM-Office videos in 136 min on a Kaggle T4, ~75 fps (a130e48); ~85 s per
  MM-Office clip on a laptop CPU (`office/cache.py:4`). No live-webcam fps recorded.

**Never measured:** posture durations and daily totals, the working activity,
per-person accuracy, live-webcam fps, the live skeleton-model path, phones with the
default whole-frame object search.

## 5. Datasets

MM-Office (Zenodo 6088572, 12 GB, 320×240, non-commercial research use,
`fetch_mm_office.py:17`); MEVA (public 1080p; two rooms; also trained the committed
`models/skeleton_tcn.pt`); COCO (stock `yolo11n.pt`, `yolo11n-pose`); EgoHands,
COCO-Hand-S, HaGRID (hand detector); README licences: MediaPipe Apache-2.0, SSDlite
BSD-3-Clause, COCO-Hand and HaGRID "their own respective licences".

## 6. Setup that works from a fresh clone

```
git clone -b office-monitor https://github.com/faizanamer123/AI-monitoring-system.git
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pip install ultralytics --no-deps
pip install pillow pyyaml requests psutil polars ultralytics-thop nvidia-ml-py ultralytics-platform lap
python office_monitor.py --show --blur-faces           # q to stop
python mark_zones.py config/zones.yaml camera0 --camera 0
python office_monitor.py --show --zones config/zones.yaml
```

`requirements.txt` lines 44-51 explain why Ultralytics is installed separately.
`mark_zones.py` reads the camera's first frame at its default resolution and writes
doors only (it replaces that camera's entry, so seats are edited by hand).

## 7. Reader questions

Does it identify people? (no) · How accurate is it? · Does it work live? · Several
cameras? (no fusion) · What hardware? · Commercial use? · Where does data go? · What
is stored? · How do I mark doors? · What does `--hands` change? · Why are calls so
often missed? · Can I re-score after changing a rule? (`--save-tracks` / `--tracks`)
· What does the dashboard need? · Low-resolution cameras? (`--objects person`)
