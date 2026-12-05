"""
Office activity monitor: track every person, label their posture, log a timeline.

    python office_monitor.py                                # webcam
    python office_monitor.py --video clip.mp4 --show        # a file, with a live window
    python office_monitor.py --video folder/ --save-video   # every video in a folder
    python office_monitor.py --video clip.mp4 --pace        # at the video's own speed, so the
                                                            # dashboard shows it like a live camera
    python office_monitor.py --camera 0 --blur-faces --show

    python office_monitor.py --video list.txt --save-tracks tracks/   # cache model output
    python office_monitor.py --tracks tracks/ --out runs/try2          # rules only, fast

Writes to --out (default ../results/runs/, beside the repository):
    events.db / events.csv   every event: appeared, posture segments, left
    summary.csv              seconds per person per posture
    <name>.mp4               annotated video, ONLY with --save-video
    live/<name>.json         who is in view right now, rewritten a few times a second while
                             running, for the dashboard's live view (positions and labels,
                             never a frame; --no-live turns it off)

--save-tracks stores what the pose model and tracker saw, per video. --tracks then
re-runs only the rules from that cache: seconds instead of hours, so a rule can be
tuned and re-scored without the model (see office/cache.py).

No video is kept unless you ask for it: the event log alone answers "who sat, stood or
walked, and for how long". --blur-faces blurs heads in anything shown or saved.

Press q or Esc in the window to stop.
"""

import argparse
import csv
import time
from pathlib import Path

import cv2

from office.activity import (ACTIVITIES, ON_CALL, USING_PHONE, WITH_HANDS, WORKING, ActivityTracker,
                             things_in_use)
from office.cache import TrackWriter, cached_frame_size, read_tracks
from office.events import EventLog, EventStore, PostureChanges, summarise
from office.hands import DEFAULT_WEIGHTS as HAND_WEIGHTS
from office.hands import HandFinder
from office.live import LiveState
from office.objects import DEFAULT_WEIGHTS as OBJECT_WEIGHTS
from office.objects import ObjectDetector
from office.perception import (DEFAULT_WEIGHTS, L_EAR, NOSE, R_EAR, SKELETON, TRACKERS,
                               PersonTracker, drop_nested)
from office.posture import POSTURES, SITTING, STANDING, UNKNOWN, WALKING, PostureTracker
from office.skeleton import SkeletonEvents
from office.stitch import IdStitcher, touches_edge
from office.talking import ConversationLog, ConversationTracker, groups
from office.zones import at_door, doors_for, load_zones

VIDEO_SUFFIXES = {".mp4", ".avi", ".mov", ".mkv"}
HOLD_UNKNOWN_S = 10.0
# A detection showing fewer confident body points than this is not treated as a person.
# A dark chair at a webcam's edge was detected as one at scores up to 0.88 but showed 0-2
# points in 81% of its frames; real people showed 3 or more in 99% of frames on MEVA and
# in every frame on the webcam.
MIN_POINTS = 3
POINT_CONF = 0.5
# An activity (phone, call, computer) must last this long to be written to the timeline:
# a phone glimpsed for a moment is not phone use. On MEVA with the hand detector, phone
# precision / recall was 0.59 / 0.47 at 1 s, 0.70 / 0.38 at 2 s and 0.79 / 0.27 at 3 s.
ACTIVITY_MIN_S = 2.0
# a sit down / stand up stays on show in the live view this long
MOMENT_S = 4.0
COLORS = {SITTING: (255, 160, 0), STANDING: (0, 200, 0), WALKING: (0, 140, 255),
          UNKNOWN: (160, 160, 160)}
# --features: what a run looks for. Who is in view and their posture are always on: every
# other feature builds on them. Each of these can be left out; a feature left out is not
# written, and a model nothing chosen needs is not run (no computer, phone or call: no object
# model; no phone or call: no hand model).
FEATURES = ("moments", "enter_exit", "computer", "phone", "calls", "conversations")
ACTIVITY_FEATURE = {WORKING: "computer", USING_PHONE: "phone", ON_CALL: "calls"}


def features_arg(text):
    chosen = {f.strip() for f in text.split(",") if f.strip()} - {"posture"}
    unknown = chosen - set(FEATURES)
    if unknown:
        raise argparse.ArgumentTypeError(
            f"unknown feature {', '.join(sorted(unknown))}; choose from {', '.join(FEATURES)} "
            "(posture is always on)")
    return frozenset(chosen)


def keep_event(event, features):
    """Is this event one of the features the run was asked for? features=None: all of them."""
    if features is None:
        return True
    if event.kind == "change" and event.label in ("sit down", "stand up"):
        return "moments" in features
    if event.kind == "change" and event.label in ("enter", "exit"):
        return "enter_exit" in features
    if event.kind == "activity":
        return ACTIVITY_FEATURE.get(event.label) in features
    if event.kind == "conversation":
        return "conversations" in features
    return True


class FeatureFilter:
    """The event store, writing only the features the run was asked for (--features)."""

    def __init__(self, store, features):
        self.store, self.features = store, features

    def write(self, events):
        self.store.write([e for e in events if keep_event(e, self.features)])

    def __getattr__(self, name):
        return getattr(self.store, name)


def open_store(out, features):
    store = EventStore(out)
    return store if features is None else FeatureFilter(store, features)


def frame_size(text):
    width, height = text.lower().split("x")
    return int(width), int(height)


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--video", help="a video file, a folder of them, or a .txt listing "
                                        "one video path per line (default: webcam)")
    parser.add_argument("--camera", type=int, default=0)
    parser.add_argument("--weights", default=DEFAULT_WEIGHTS)
    parser.add_argument("--conf", type=float, default=0.3, help="person detection threshold")
    parser.add_argument("--tracker", default="bytetrack", choices=sorted(TRACKERS),
                        help="botsort adds appearance matching to tell people apart in crowds")
    # 960 px: on 60 MEVA 1080p clips the pose model found people in 56% of labelled person
    # time against 42% at 640 px (sit/stand F1 0.29 -> 0.36, enter/exit 0.39 -> 0.50), at
    # 191 ms per frame on a laptop CPU instead of 109.
    parser.add_argument("--imgsz", type=int, default=960)
    parser.add_argument("--device", default="auto")
    parser.add_argument("--every", type=int, default=2, help="process every Nth frame")
    parser.add_argument("--out", default="../results/runs")
    parser.add_argument("--save-video", action="store_true", help="also write annotated video")
    parser.add_argument("--show", action="store_true", help="display a live window")
    parser.add_argument("--blur-faces", action="store_true")
    parser.add_argument("--show-all-objects", action="store_true",
                        help="draw every object the model reports, not only those behind an activity")
    parser.add_argument("--no-live", dest="live", action="store_false",
                        help="do not write live/<name>.json, the dashboard's view of who is in "
                             "view right now")
    parser.add_argument("--pace", action="store_true",
                        help="with --video: never run ahead of the video's own clock, so the "
                             "dashboard shows it like a live camera (a slower computer simply "
                             "falls behind)")
    parser.add_argument("--objects", default="frame", choices=["off", "frame", "person"],
                        help="object detection for activities: whole frame (720p+ cameras), "
                             "per-person crops (low-resolution cameras), or off")
    parser.add_argument("--object-weights", default=OBJECT_WEIGHTS)
    parser.add_argument("--hands", action="store_true",
                        help="also run the hand detector around people with a phone nearby, and "
                             "require a hand on the phone as well as a wrist (with --tracks: "
                             "use the hands saved in the cache)")
    parser.add_argument("--hand-weights", default=HAND_WEIGHTS)
    parser.add_argument("--limit", type=int, default=None, help="with a folder: first N videos")
    parser.add_argument("--save-tracks", metavar="DIR",
                        help="also cache the tracker's output per video here")
    parser.add_argument("--tracks", metavar="DIR",
                        help="skip the model: replay cached tracks from this folder")
    parser.add_argument("--confirm-s", type=float, default=3.0,
                        help="ignore a person id until it has existed this long")
    parser.add_argument("--stitch-gap", type=float, default=5.0,
                        help="re-join a track lost for up to this many seconds (0 = off)")
    parser.add_argument("--enter-exit", default="auto", choices=["auto", "edge", "off"],
                        help="report enter / exit at the frame edge; auto is on for videos "
                             "and off for a live camera")
    parser.add_argument("--zones", type=load_zones, default=None, metavar="YAML",
                        help="marked doors per camera (see mark_zones.py); used instead of "
                             "the frame edge for cameras listed in the file")
    parser.add_argument("--skeleton-model", default=None, metavar="PT",
                        help="trained model file: use it, not the posture rule, for sit down / stand up")
    parser.add_argument("--frame-size", type=frame_size, default=None, metavar="WxH",
                        help="with --tracks: frame size, for caches that did not record it")
    parser.add_argument("--features", type=features_arg, default=None, metavar="LIST",
                        help="look only for these, comma-separated: " + ", ".join(FEATURES)
                             + " (who is in view and their posture are always on). Default: all. "
                             "The object model runs only for computer, phone or calls")
    args = parser.parse_args()
    if args.features is not None:
        if not args.features & {"computer", "phone", "calls"}:
            args.objects = "off"
        if not args.features & {"phone", "calls"}:
            args.hands = False
        if "enter_exit" not in args.features:
            args.enter_exit = "off"
    if args.every < 1:
        parser.error("--every must be at least 1")
    if args.tracks and (args.video or args.save_video or args.show or args.save_tracks):
        parser.error("--tracks replays a cache; it cannot be combined with --video, "
                     "--save-video, --show or --save-tracks")
    return args


def blur_face(frame, person):
    """Blur around whichever head keypoints are visible. Sized from the ear-to-ear or
    box width, since a fixed pixel radius is either too small near the camera or
    swallows the whole body far away."""
    kp = person.keypoints
    head = kp[NOSE:R_EAR + 1]
    seen = head[head[:, 2] > 0.3]
    if len(seen) == 0:
        return
    cx, cy = seen[:, :2].mean(axis=0)
    ears = kp[[L_EAR, R_EAR]]
    span = abs(ears[0, 0] - ears[1, 0]) if (ears[:, 2] > 0.3).all() else 0
    r = int(max(span * 1.2, (person.box[2] - person.box[0]) * 0.3, 6))
    h, w = frame.shape[:2]
    x1, y1, x2, y2 = max(int(cx) - r, 0), max(int(cy) - r, 0), min(int(cx) + r, w), min(int(cy) + r, h)
    if x2 > x1 and y2 > y1:
        k = max(3, (r // 2) * 2 + 1)
        frame[y1:y2, x1:x2] = cv2.GaussianBlur(frame[y1:y2, x1:x2], (k, k), 0)


def label_box(frame, text, x1, y1, color, scale, thick, avoid=None):
    """A filled label with dark text at the box's top-left corner: above the box when there is
    room, else just inside its top edge (someone filling the frame top to bottom), and never past
    the frame's right edge. Returns the label's rectangle (x1, y1, x2, y2).

    avoid: rectangles of labels already drawn. A label that would overlap one of them is not
    drawn (None is returned), and a drawn one is added to the list."""
    h, w = frame.shape[:2]
    (tw, th), base = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, scale, thick)
    pad = max(2, round(th * 0.35))
    lw, lh = tw + 2 * pad, th + base + 2 * pad
    top = y1 - lh if y1 - lh >= 0 else max(0, y1)
    top = min(top, max(0, h - lh))
    left = max(0, min(x1, w - lw))
    rect = (left, top, left + lw, top + lh)
    if avoid is not None:
        if any(rect[0] < b[2] and b[0] < rect[2] and rect[1] < b[3] and b[1] < rect[3] for b in avoid):
            return None
        avoid.append(rect)
    cv2.rectangle(frame, (left, top), (left + lw, top + lh), color, -1)
    cv2.putText(frame, text, (left + pad, top + pad + th), cv2.FONT_HERSHEY_SIMPLEX, scale,
                (0, 0, 0), thick, cv2.LINE_AA)
    return left, top, left + lw, top + lh


def draw(frame, people, labels, activities, things, blur, flashing=None, partners=None):
    # lines and words grow with the picture, so a 1080p or 4K recording reads like a 540p one
    k = max(1.0, frame.shape[0] / 540)
    line = max(1, round(k))
    # two detections of one phone give two boxes whose labels print over each other ("cell phone
    # ne"): a thing's label gives way to an earlier label of the same name; its box is still drawn
    shown = {}
    for thing in things:
        x1, y1, x2, y2 = thing.box
        cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 220, 255), line)
        label_box(frame, thing.name, x1, y1, (0, 220, 255), 0.35 * k, line, shown.setdefault(thing.name, []))
    for person in people:
        if blur:
            blur_face(frame, person)
        label = labels.get(person.track_id, UNKNOWN)
        activity = activities.get(person.track_id, UNKNOWN)
        color = COLORS[label]
        kp = person.keypoints
        for a, b in SKELETON:
            if kp[a, 2] > 0.4 and kp[b, 2] > 0.4:
                cv2.line(frame, tuple(int(v) for v in kp[a, :2]), tuple(int(v) for v in kp[b, :2]),
                         color, line, cv2.LINE_AA)
        x1, y1, x2, y2 = person.box
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, max(2, round(2 * k)))
        text = f"P{person.track_id} {label}" + (f" | {activity}" if activity != UNKNOWN else "")
        if partners and person.track_id in partners:
            text += " | in conversation with " + ", ".join(f"P{i}" for i in sorted(partners[person.track_id]))
        if flashing and person.track_id in flashing:
            # under the box, or just inside its bottom edge when it reaches the frame's
            fs, ft = 0.9 * k, max(2, round(2 * k))
            word = flashing[person.track_id].upper()
            (fw, fh), _ = cv2.getTextSize(word, cv2.FONT_HERSHEY_SIMPLEX, fs, ft)
            fy = y2 + fh + round(8 * k)
            if fy > frame.shape[0] - round(6 * k):
                fy = y2 - round(8 * k)
            fx = max(0, min(x1, frame.shape[1] - fw))
            cv2.putText(frame, word, (fx, fy), cv2.FONT_HERSHEY_SIMPLEX, fs, (0, 0, 255), ft, cv2.LINE_AA)
        label_box(frame, text, x1, y1, color, 0.45 * k, line)
    return frame


def run_source(source, name, args, store, out):
    """One video file or camera, start to finish. Returns its events."""
    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        raise SystemExit(f"could not open {source!r}")
    live = isinstance(source, int)
    if live:
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    else:
        # phone videos store "rotate 90" as a flag that this OpenCV build ignores by default
        cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0

    tracker = PersonTracker(args.weights, args.conf, args.imgsz, args.device, TRACKERS[args.tracker])
    objects = (ObjectDetector(args.object_weights, args.objects, device=args.device)
               if args.objects != "off" else None)
    hands = HandFinder(args.hand_weights, device=args.device) if args.hands and objects else None
    size = (int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)))
    if not live and int(cap.get(cv2.CAP_PROP_ORIENTATION_META)) % 180 == 90:
        size = size[::-1]       # the stream's size is before the rotation is applied
    # A person close to a webcam touches the frame border all the time, so the edge rule
    # only means something for a room camera, and auto leaves it off for live cameras.
    use_edges = args.enter_exit == "edge" or (args.enter_exit == "auto" and not live)
    doors = doors_for(args.zones, name, size) if args.enter_exit != "off" else None
    rules = Rules(name, store, args.confirm_s, args.stitch_gap, size if use_edges else None, doors,
                  doors_for(args.zones, name, size, "seats"),
                  SkeletonEvents(args.skeleton_model) if args.skeleton_model else None, live,
                  hands=hands is not None, features=args.features)
    cache = (TrackWriter(Path(args.save_tracks) / f"{name}.npz", fps, size)
             if args.save_tracks else None)
    writer = None
    # the present tense for the dashboard: the event log only gains a row when a stretch ends
    frames = cap.get(cv2.CAP_PROP_FRAME_COUNT) if not live else 0
    view = (LiveState(out, name, store.session, live, duration=frames / fps if frames > 0 else None)
            if getattr(args, "live", True) else None)
    pace = getattr(args, "pace", False) and not live
    started = time.perf_counter()
    frame_no = processed = 0
    t = None

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frame_no += 1
            if (frame_no - 1) % args.every:
                continue
            # video time for files (reproducible), wall time for a live camera
            t = time.perf_counter() - started if live else (frame_no - 1) / fps
            if pace:
                # play the video at its own speed: wait until its clock has caught up
                ahead = t - (time.perf_counter() - started)
                if ahead > 0:
                    time.sleep(ahead)

            raw = tracker.update(frame, dedupe=False)
            things = objects.update(frame, drop_nested(raw), t) if objects else []
            if hands is not None:
                things = things + hands.update(frame, drop_nested(raw), things, t)
            if cache is not None:
                cache.add(t, raw, things)
            people, labels, _ = rules.step(t, raw, things)
            activities = rules.activity_log.steady(t)   # shown only once it would be logged
            processed += 1
            if view is not None and view.tick():
                view.write(t, rules.now(t, people), (frame.shape[1], frame.shape[0]),
                           groups(rules.talking), things)

            if args.save_video or args.show:
                flashing = {i: name for i, (name, when) in rules.recent.items() if t - when <= 2.5}
                drawn = things if args.show_all_objects else things_in_use(people, activities, things)
                frame = draw(frame, people, labels, activities, drawn, args.blur_faces, flashing,
                             rules.partners())
                if args.save_video:
                    if writer is None:
                        writer = cv2.VideoWriter(str(out / f"{name}.mp4"),
                                                 cv2.VideoWriter_fourcc(*"mp4v"), fps / args.every,
                                                 (frame.shape[1], frame.shape[0]))
                    writer.write(frame)
                if args.show:
                    cv2.imshow("office monitor  (q to quit)", frame)
                    if cv2.waitKey(1) & 0xFF in (ord("q"), 27):
                        break
    finally:
        if view is not None:
            view.stop(t)
        cap.release()
        if writer is not None:
            writer.release()
        if args.show:
            cv2.destroyAllWindows()
        if cache is not None:
            cache.close()

    events = rules.finish()
    elapsed = time.perf_counter() - started
    people = len({e.person for e in events})
    # flush: under a job runner stdout is block-buffered, and a two-hour run printed
    # nothing for its first hour
    print(f"{name}: {processed} frames in {elapsed:.0f}s ({processed / max(elapsed, 1e-6):.1f} fps), "
          f"{people} people, {len(events)} events", flush=True)
    return events


class Rules:
    """Everything after the models: duplicate removal, posture, activity, timelines.

    Live runs and cache replays both go through this one class, so identical tracks
    always give identical events -- otherwise a result tuned on the cache would not be
    the result the live system produces."""

    def __init__(self, name, store, confirm_s=0.0, stitch_gap_s=0.0, frame_size=None, doors=None,
                 seats=None, skeleton=None, announce=False, hands=False, features=None):
        self.postures = PostureTracker()
        self.activities = ActivityTracker(hand_mode=WITH_HANDS if hands else None)
        self.changes = PostureChanges()
        self.stitcher = IdStitcher(stitch_gap_s) if stitch_gap_s > 0 else None
        self.frame_size = frame_size    # None turns the frame-edge rule off
        self.doors = doors              # marked doors replace the frame edge entirely
        self.seats = seats              # with marked seats, sitting only happens at one
        self.skeleton = skeleton        # the trained model replaces the posture-change rule
        self.announce = announce
        self.recent = {}                # id -> (event, time), to show it on screen
        # Someone in view but unreadable for a few seconds keeps their state: a short
        # blind spot is not a change. Posture only: "no activity" is a real answer, and
        # holding it would stretch every phone call.
        # An id must outlast a stitched return, but not the 10 s hold: waiting that long
        # to call someone gone lost every exit in the last 10 s of a recording.
        lost_after = max(2.0, stitch_gap_s + 0.5)
        self.log = EventLog(name, lost_after=lost_after, confirm_s=confirm_s,
                            hold_unknown=HOLD_UNKNOWN_S)
        # presence is the posture log's job; this one only records what people do
        self.activity_log = EventLog(name, kind="activity", presence=False,
                                     lost_after=lost_after, confirm_s=confirm_s,
                                     min_segment=ACTIVITY_MIN_S)
        self.conversations = ConversationTracker()
        self.talking = {}               # (id, id) -> since, right now
        self.talk_log = ConversationLog(name)
        self.talk_events = []
        self.store = store
        self.features = features        # None: everything (see --features)

    def partners(self):
        """{id: ids they are in conversation with} right now."""
        out = {}
        for a, b in self.talking:
            out.setdefault(a, set()).add(b)
            out.setdefault(b, set()).add(a)
        return out

    def now(self, t, people):
        """The people in view at t as the timeline sees them, for the live view: posture
        held through a short blind spot, an activity only once it has lasted long enough to
        be written, who they are in conversation with, and a sit down / stand up from the
        last few seconds. Ids not yet confirmed are listed and marked, so the view can show
        someone arriving without counting a chair that is about to be dropped."""
        partners = self.partners()
        rows = []
        for person in people:
            track = self.log.tracks.get(person.track_id)
            if track is None:
                continue
            doing = self.activity_log.tracks.get(person.track_id)
            busy = (doing is not None and doing["label"] != UNKNOWN
                    and t - doing["since"] >= ACTIVITY_MIN_S
                    and (self.features is None or ACTIVITY_FEATURE.get(doing["label"]) in self.features))
            moment = self.recent.get(person.track_id)
            if self.features is not None and "moments" not in self.features:
                moment = None
            rows.append({
                "id": person.track_id,
                "confirmed": bool(track["confirmed"]),
                "posture": None if track["label"] == UNKNOWN else track["label"],
                "posture_s": round(t - track["since"], 1),
                "in_view_s": round(t - track["first_seen"], 1),
                "activity": doing["label"] if busy else None,
                "activity_s": round(t - doing["since"], 1) if busy else None,
                "with": sorted(partners.get(person.track_id, ())),
                "moment": moment[0] if moment and t - moment[1] <= MOMENT_S else None,
                "box": person.box,
                "points": person.keypoints,
            })
        return rows

    def step(self, t, raw_people, things=()):
        people = [p for p in drop_nested(raw_people)
                  if (p.keypoints[:, 2] >= POINT_CONF).sum() >= MIN_POINTS]
        if self.stitcher is not None:
            people = self.stitcher.update(people, t)
        seated_spot = {p.track_id: not self.seats or at_door(p.box, self.seats) for p in people}
        labels = {p.track_id: self.postures.update(p, t, seated_spot[p.track_id]) for p in people}
        strict = self.conversations.phone_strict()
        doing = {p.track_id: self.activities.update(p, labels[p.track_id], things, t,
                                                    p.track_id in strict) for p in people}
        if self.doors:
            edges = {p.track_id: at_door(p.box, self.doors) for p in people}
        elif self.frame_size:
            edges = {p.track_id: touches_edge(p.box, self.frame_size) for p in people}
        else:
            edges = None
        written = len(self.log.events)
        onsets = {i: self.postures.onset(i) for i in labels}
        for person in people:
            track_id = person.track_id
            # sitting inferred from stillness counts for the timeline, never as a change
            seen = UNKNOWN if onsets[track_id] is not None else labels[track_id]
            if self.skeleton is not None:
                change = self.skeleton.update(person, t)
            else:
                change = self.changes.update(track_id, seen, t)
            if change and seated_spot[track_id]:
                self.log.add_change(track_id, *change)
                self.recent[track_id] = (change[0], t)
                if self.announce:
                    print(f"{t:7.1f}s  P{track_id}  {change[0]}", flush=True)
        self.log.update(t, labels, onsets, edges)
        self.store.write(self.log.events[written:])
        # nobody talks and works at once: a conversation replaces working. Someone at a computer
        # must turn to the other person to be in one (see ConversationTracker). A run asked not
        # to look for conversations (--features) looks for none, and working stays working.
        if self.features is None or "conversations" in self.features:
            self.talking = self.conversations.update(
                t, people, labels, {i for i, what in doing.items() if what == WORKING})
            for i in self.conversations.not_working():
                if doing.get(i) == WORKING:
                    doing[i] = UNKNOWN
        self.store.write(self.activity_log.update(t, doing))
        closed = self.talk_log.update(t, self.talking)
        self.talk_events += closed
        self.store.write(closed)
        for gone in set(self.postures.history) - set(self.log.tracks):
            self.postures.forget(gone)
            self.activities.forget(gone)
            self.changes.forget(gone)
            self.recent.pop(gone, None)
            if self.skeleton is not None:
                self.skeleton.forget(gone)
        return people, labels, doing

    def finish(self):
        closed = self.talk_log.close()
        self.talk_events += closed
        self.store.write(self.log.close() + self.activity_log.close() + closed)
        return sorted(self.log.events + self.activity_log.events + self.talk_events,
                      key=lambda e: e.start)


def replay_source(path, store, args):
    """Rules only, from a cached .npz: no model, no video."""
    known = cached_frame_size(path) or args.frame_size
    size = None if args.enter_exit == "off" else known
    doors = doors_for(args.zones, path.stem, known) if known and args.enter_exit != "off" else None
    seats = doors_for(args.zones, path.stem, known, "seats") if known else None
    skeleton = SkeletonEvents(args.skeleton_model) if args.skeleton_model else None
    rules = Rules(path.stem, store, args.confirm_s, args.stitch_gap, size, doors, seats, skeleton,
                  hands=args.hands, features=getattr(args, "features", None))
    for t, raw, things in read_tracks(path):
        rules.step(t, raw, things)
    return rules.finish()


def main():
    args = parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    if args.tracks:
        caches = sorted(Path(args.tracks).glob("*.npz"))[: args.limit]
        if not caches:
            raise SystemExit(f"no .npz track caches in {args.tracks}")
        store = open_store(out, args.features)
        started = time.perf_counter()
        try:
            events = [e for path in caches for e in replay_source(path, store, args)]
        finally:
            store.close()
        print(f"replayed {len(caches)} cached videos in {time.perf_counter() - started:.1f}s")
        write_summary(out, [e for e in events if keep_event(e, args.features)], store.session)
        return

    if args.video:
        path = Path(args.video)
        if path.is_dir():
            sources = sorted(p for p in path.rglob("*") if p.suffix.lower() in VIDEO_SUFFIXES)
        elif path.suffix.lower() == ".txt":
            sources = [Path(line.strip()) for line in path.read_text().splitlines() if line.strip()]
        else:
            sources = [path]
        sources = [(str(p), p.stem) for p in sources[: args.limit]]
        if not sources:
            raise SystemExit(f"no videos found at {args.video}")
    else:
        sources = [(args.camera, f"camera{args.camera}")]

    store = open_store(out, args.features)
    events = []
    try:
        for source, name in sources:
            events += run_source(source, name, args, store, out)
    finally:
        store.close()
    write_summary(out, [e for e in events if keep_event(e, args.features)], store.session)
    if args.save_video:
        print(f"annotated videos in {out}/")
    if args.save_tracks:
        print(f"track caches in {args.save_tracks}/")


def write_summary(out, events, session):
    path = out / "summary.csv"
    new_file = not path.is_file()
    with open(path, "a", newline="") as f:
        rows = csv.writer(f)
        columns = POSTURES + ACTIVITIES
        if new_file:
            rows.writerow(["session", "source", "person", *(f"{c}_s" for c in columns)])
        for (source, person), totals in sorted(summarise(events).items()):
            rows.writerow([session, source, person,
                           *(round(totals.get(c, 0.0), 1) for c in columns)])
    print(f"wrote {out}/ (events.db, events.csv, summary.csv)")


if __name__ == "__main__":
    main()
