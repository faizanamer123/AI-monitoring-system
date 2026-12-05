"""
Office monitor logic: posture rules and the event timeline, on synthetic skeletons.

No model and no video -- these check the reasoning, so they run in milliseconds.

Run:  python -m pytest tests/test_office.py -v
"""

import csv
import sqlite3

import numpy as np
import pytest
import torch

from office.activity import ON_CALL, USING_PHONE, WORKING, ActivityTracker, classify_activity
from office.cache import TrackWriter, read_tracks
from office.events import EventLog, PostureChanges, summarise
from office.objects import Thing
from office.perception import (L_ANKLE, L_EAR, L_HIP, L_KNEE, L_SHOULDER, L_WRIST, NOSE, R_ANKLE, R_EAR, R_HIP, R_KNEE,
                               R_SHOULDER, R_WRIST, Person, drop_nested)
from office.posture import (SITTING, STANDING, UNKNOWN, WALKING, PostureTracker,
                            classify_frame)
from office.skeleton import CLASSES, FRAMES, SkeletonEvents, SkeletonTCN, window_features
from office.stitch import IdStitcher, touches_edge
from office.talking import ConversationLog, ConversationTracker, groups, pair_features
from office.zones import at_door, doors_for
from evaluate_meva import match_segments, read_labels
from evaluate_office import intervals, merge
from office_monitor import Rules


def skeleton(x=100.0, y=100.0, torso=50.0, knee_drop=None, box_height=None, scale=1.0):
    """A person whose shoulders are at (x, y). knee_drop is in torso lengths; None hides
    the knees. Everything multiplies by `scale`, to check the rules are scale-free."""
    torso *= scale
    kp = np.zeros((17, 3))
    kp[[L_SHOULDER, R_SHOULDER]] = [[x - 10 * scale, y, 0.9], [x + 10 * scale, y, 0.9]]
    kp[[L_HIP, R_HIP]] = [[x - 8 * scale, y + torso, 0.9], [x + 8 * scale, y + torso, 0.9]]
    if knee_drop is not None:
        knee_y = y + torso + knee_drop * torso
        kp[[L_KNEE, R_KNEE]] = [[x - 8 * scale, knee_y, 0.9], [x + 8 * scale, knee_y, 0.9]]
    height = (box_height or 3.2) * torso
    box = (int(x - 20 * scale), int(y - 0.6 * torso), int(x + 20 * scale), int(y - 0.6 * torso + height))
    return Person(track_id=1, box=box, score=0.9, keypoints=kp)


# --- single-frame posture -------------------------------------------------------------

def test_knee_well_below_hip_is_standing():
    assert classify_frame(skeleton(knee_drop=0.9)) == STANDING


def with_ankles(person, shin):
    for knee, ankle in ((L_KNEE, L_ANKLE), (R_KNEE, R_ANKLE)):
        person.keypoints[ankle] = person.keypoints[knee] + [0, shin * 50, 0]
    return person


def test_seated_facing_the_camera_is_sitting():
    """Knees 0.7 torsos below the hips, like someone standing, but the shins are longer."""
    assert classify_frame(with_ankles(skeleton(knee_drop=0.7), shin=1.05)) == SITTING
    assert classify_frame(with_ankles(skeleton(knee_drop=0.7), shin=0.7)) == STANDING


def test_knee_level_with_hip_is_sitting():
    assert classify_frame(skeleton(knee_drop=0.1)) == SITTING


def test_ambiguous_knee_says_unknown_rather_than_guessing():
    assert classify_frame(skeleton(knee_drop=0.5)) == UNKNOWN


@pytest.mark.parametrize("scale", [0.3, 1.0, 4.0])
def test_rules_are_scale_free(scale):
    """Near the camera and across the room must be judged the same."""
    assert classify_frame(skeleton(knee_drop=0.9, scale=scale)) == STANDING
    assert classify_frame(skeleton(knee_drop=0.1, scale=scale)) == SITTING


def test_hidden_knees_tall_box_is_standing():
    assert classify_frame(skeleton(knee_drop=None, box_height=3.3)) == STANDING


def test_hidden_knees_short_box_is_unknown_not_sitting():
    """Head-to-waist is all you see of someone seated OR standing behind a desk."""
    assert classify_frame(skeleton(knee_drop=None, box_height=2.0)) == UNKNOWN


def test_no_torso_is_unknown():
    person = skeleton(knee_drop=0.9)
    person.keypoints[[L_HIP, R_HIP], 2] = 0.1     # hips not seen
    assert classify_frame(person) == UNKNOWN


def test_low_confidence_knees_are_ignored():
    """A knee guessed at under a desk must not decide the posture."""
    person = skeleton(knee_drop=0.9, box_height=2.0)
    person.keypoints[[L_KNEE, R_KNEE], 2] = 0.1
    assert classify_frame(person) == UNKNOWN      # not STANDING from the unseen knees


# --- posture over time ----------------------------------------------------------------

def test_moving_hips_are_walking():
    tracker = PostureTracker()
    label = None
    for i in range(20):                           # 2 torso lengths per second
        label = tracker.update(skeleton(x=100 + i * 5, knee_drop=0.9), t=i * 0.05)
    assert label == WALKING


def test_walking_towards_the_camera_is_walking():
    """The hips stay put in the image; the whole person grows 20% per second."""
    tracker = PostureTracker()
    for i in range(20):
        label = tracker.update(skeleton(knee_drop=0.9, torso=50 * 1.2 ** (i * 0.1),
                                        y=100 - 50 * 1.2 ** (i * 0.1)), i * 0.1)
    assert label == WALKING


@pytest.mark.parametrize("knee_drop, torso, height", [
    (0.9, 0.0, 0.3),     # only the box grows
    (0.9, 0.2, 0.0),     # only the torso grows: leaning towards the camera
    (0.1, 0.2, 0.2),     # seated and leaning in
])
def test_other_size_changes_are_not_walking(knee_drop, torso, height):
    tracker = PostureTracker()
    for i in range(20):
        t = i * 0.1
        size = 50 * np.exp(torso * t)
        person = skeleton(knee_drop=knee_drop, torso=size, y=100 - size,
                          box_height=160 * np.exp(height * t) / size)
        label = tracker.update(person, t)
    assert label != WALKING


def test_jitter_on_a_seated_person_is_not_walking():
    tracker = PostureTracker()
    rng = np.random.default_rng(0)
    label = None
    for i in range(40):
        label = tracker.update(skeleton(x=100 + rng.normal(0, 2), knee_drop=0.1), t=i * 0.05)
    assert label == SITTING


def test_still_person_with_hidden_knees_becomes_sitting():
    """The ceiling-camera desk view: torso only, not moving."""
    tracker = PostureTracker()
    labels = [tracker.update(skeleton(knee_drop=None, box_height=2.0), t=i * 0.1)
              for i in range(70)]
    assert labels[20] == UNKNOWN                  # 2 s: too soon to say
    assert labels[-1] == SITTING                  # 6.9 s still


def test_stillness_does_not_override_visible_standing():
    tracker = PostureTracker()
    label = None
    for i in range(70):
        label = tracker.update(skeleton(knee_drop=0.9), t=i * 0.1)
    assert label == STANDING


def test_inferred_sitting_is_backdated_to_when_they_stopped():
    """Walk for 2 s, then stop with hidden knees: the sit-down is at ~2 s, not ~7 s."""
    tracker, log = PostureTracker(), EventLog("cam")
    for i in range(100):
        t = i * 0.1
        x = 100 + min(i, 20) * 8                   # moving until 2 s, then still
        person = skeleton(x=x, knee_drop=None, box_height=2.0)
        label = tracker.update(person, t)
        log.update(t, {1: label}, {1: tracker.onset(1)})
    log.close()
    sit = next(e for e in log.events if e.label == SITTING)
    # up to ~1 s late (the speed window), well inside the +-2 s scoring tolerance
    assert 2.0 <= sit.start <= 3.0


def test_moving_resets_the_stillness_clock():
    tracker = PostureTracker()
    for i in range(40):                           # 4 s still
        tracker.update(skeleton(knee_drop=None, box_height=2.0), t=i * 0.1)
    for i in range(40, 50):                       # 1 s moving
        tracker.update(skeleton(x=100 + (i - 39) * 8, knee_drop=None, box_height=2.0), t=i * 0.1)
    label = tracker.update(skeleton(x=180, knee_drop=None, box_height=2.0), t=5.5)
    assert label == UNKNOWN                       # 9 s since the start, but not 5 s still


def test_a_tied_vote_goes_to_the_most_recent_label():
    """Deterministic regardless of PYTHONHASHSEED -- a tie used to follow set order."""
    tracker = PostureTracker()
    tracker.update(skeleton(knee_drop=0.1), t=0.0)
    assert tracker.update(skeleton(knee_drop=0.9), t=0.1) == STANDING
    tracker = PostureTracker()
    tracker.update(skeleton(knee_drop=0.9), t=0.0)
    assert tracker.update(skeleton(knee_drop=0.1), t=0.1) == SITTING


def test_one_bad_frame_does_not_flip_the_label():
    tracker = PostureTracker()
    for i in range(10):
        tracker.update(skeleton(knee_drop=0.1), t=i * 0.1)
    assert tracker.update(skeleton(knee_drop=0.9), t=1.0) == SITTING


# --- the event timeline ---------------------------------------------------------------

def run(log, timeline):
    """timeline: [(t, {id: label}), ...]"""
    for t, labels in timeline:
        log.update(t, labels)
    return log


def test_timeline_records_appear_segments_and_leave():
    log = EventLog("cam", lost_after=1.0)
    run(log, [(t / 10, {1: SITTING}) for t in range(0, 50)]          # sit 0-5 s
             + [(t / 10, {1: STANDING}) for t in range(50, 80)]      # stand 5-8 s
             + [(t / 10, {}) for t in range(80, 110)])               # gone
    kinds = [(e.kind, e.label) for e in log.events]
    assert kinds == [("appeared", ""), ("posture", SITTING), ("posture", STANDING), ("left", "")]
    sit, stand, left = log.events[1], log.events[2], log.events[3]
    assert (sit.start, sit.end) == (0.0, 5.0)
    assert stand.start == 5.0 and stand.end == pytest.approx(7.9)
    assert left.start == pytest.approx(7.9)       # timed at the last sighting


def test_unknown_and_flicker_are_not_logged_as_activities():
    log = EventLog("cam", min_segment=1.0)
    run(log, [(0.0, {1: UNKNOWN}), (3.0, {1: SITTING}), (3.2, {1: STANDING}), (6.0, {1: STANDING})])
    log.close()
    labels = [e.label for e in log.events if e.kind == "posture"]
    assert labels == [STANDING]                   # unknown dropped, 0.2 s of sitting dropped


def test_end_of_video_closes_segments_without_a_left_event():
    log = EventLog("cam")
    run(log, [(t, {1: SITTING}) for t in range(5)])
    closed = log.close()
    assert [e.kind for e in closed] == ["posture"]
    assert not log.tracks


def test_people_are_kept_apart():
    log = EventLog("cam")
    run(log, [(t, {1: SITTING, 2: WALKING}) for t in range(4)])
    log.close()
    totals = summarise(log.events)
    assert totals[("cam", 1)] == {SITTING: 3.0}
    assert totals[("cam", 2)] == {WALKING: 3.0}


def test_short_unknown_gap_does_not_split_a_segment():
    log = EventLog("cam", hold_unknown=3.0)
    run(log, [(0.0, {1: SITTING}), (5.0, {1: SITTING}), (6.0, {1: UNKNOWN}),
              (7.0, {1: UNKNOWN}), (8.0, {1: SITTING}), (12.0, {1: SITTING})])
    log.close()
    segments = [(e.label, e.start, e.end) for e in log.events if e.kind == "posture"]
    assert segments == [(SITTING, 0.0, 12.0)]


def test_long_unknown_ends_the_segment_where_it_was_last_seen():
    log = EventLog("cam", hold_unknown=3.0)
    run(log, [(0.0, {1: SITTING}), (5.0, {1: SITTING})]
             + [(t, {1: UNKNOWN}) for t in (6.0, 7.0, 8.0, 9.0, 10.0)])
    log.close()
    segments = [(e.label, e.start, e.end) for e in log.events if e.kind == "posture"]
    assert segments == [(SITTING, 0.0, 5.0)]      # not 0-9: nothing was seen after 5 s


def test_brief_dropout_does_not_split_a_person():
    """A missed detection or two must not become left + appeared."""
    log = EventLog("cam", lost_after=2.0)
    run(log, [(0.0, {1: SITTING}), (1.0, {}), (2.0, {1: SITTING}), (3.0, {1: SITTING})])
    assert [e.kind for e in log.events] == ["appeared"]


# --- activity: phone and computer -----------------------------------------------------

def with_head_and_wrists(person, head=None, wrists=()):
    kp = person.keypoints
    if head is not None:
        kp[NOSE] = [*head, 0.9]
    for i, xy in zip((L_WRIST, R_WRIST), wrists):
        kp[i] = [*xy, 0.9]
    return person


def phone_at(x, y, size=10):
    return Thing("cell phone", (x - size, y - size, x + size, y + size), 0.8)


def test_phone_at_the_head_is_a_call():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(110, 75)])
    assert classify_activity(person, SITTING, [phone_at(108, 72)]) == ON_CALL


def test_phone_at_the_hand_is_using_phone():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(100, 160)])
    assert classify_activity(person, SITTING, [phone_at(102, 165)]) == USING_PHONE


def test_phone_held_at_the_chest_is_not_a_call():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(100, 112)])
    assert classify_activity(person, SITTING, [phone_at(100, 108)]) == USING_PHONE


def test_phone_near_the_head_with_the_hand_down_is_not_a_call():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(100, 160)])
    assert classify_activity(person, SITTING, [phone_at(106, 74)]) == UNKNOWN


def test_hand_at_the_head_without_a_phone_is_not_a_call():
    """Scratching your head is not a phone call."""
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(105, 72)])
    assert classify_activity(person, SITTING, []) == UNKNOWN


def test_someone_elses_phone_does_not_count():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(100, 160)])
    assert classify_activity(person, SITTING, [phone_at(600, 165)]) == UNKNOWN


def hand_at(x, y, size=12):
    return Thing("hand", (x - size, y - size, x + size, y + size), 0.6)


@pytest.mark.parametrize("mode, wrist_near, hand_on, expected", [
    ("off", True, False, USING_PHONE), ("off", False, True, UNKNOWN),
    ("or", False, True, USING_PHONE), ("or", True, False, USING_PHONE),
    ("and", True, False, UNKNOWN), ("and", True, True, USING_PHONE),
    ("hand", True, False, UNKNOWN), ("hand", False, True, USING_PHONE),
])
def test_hands_combine_with_wrists_as_set(mode, wrist_near, hand_on, expected):
    wrist = (100, 160) if wrist_near else (300, 300)
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[wrist])
    things = [phone_at(102, 165)] + ([hand_at(104, 168)] if hand_on else [hand_at(20, 20)])
    assert classify_activity(person, SITTING, things, mode) == expected


def test_a_hand_raised_with_the_phone_counts_as_a_call():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[])
    assert classify_activity(person, SITTING, [phone_at(106, 74), hand_at(108, 78)], "hand") == ON_CALL


def test_with_wrists_out_of_frame_a_hand_on_the_phone_is_enough():
    """A desk webcam: the pose model parks both wrists on the box's bottom edge."""
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(80, 228), (120, 228)])
    things = [phone_at(102, 150), hand_at(104, 152)]
    assert classify_activity(person, SITTING, things, "and") == USING_PHONE


def test_a_call_at_a_close_webcam_is_measured_against_the_shoulders():
    """Hips out of frame: the box is mostly head, so its height undersells body size."""
    kp = np.zeros((17, 3))
    kp[NOSE] = [700, 320, 0.9]
    kp[L_SHOULDER], kp[R_SHOULDER] = [460, 600, 0.9], [930, 600, 0.9]   # 470 px apart
    kp[R_WRIST] = [560, 420, 0.9]
    person = Person(track_id=1, box=(216, 121, 1102, 714), score=0.9, keypoints=kp)
    things = [Thing("cell phone", (548, 293, 620, 410), 0.8), Thing("hand", (475, 255, 630, 425), 0.6)]
    assert classify_activity(person, SITTING, things, "and") == ON_CALL


def test_a_call_that_has_started_survives_the_phone_shifting_on_the_ear():
    # torso 50: the phone 0.48 torsos from the head (limit 0.4) and the wrist 0.5 (limit 0.6)
    shifted = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(125, 70)])
    things = [phone_at(124, 70)]
    assert classify_activity(shifted, SITTING, things) == USING_PHONE     # cannot start a call
    tracker = ActivityTracker(window_s=1.5)
    held = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(110, 75)])
    for t in (0.0, 0.5, 1.0, 1.5):
        tracker.update(held, SITTING, [phone_at(108, 72)], t)
    assert all(tracker.update(shifted, SITTING, things, t) == ON_CALL for t in (2.0, 2.5, 3.0, 3.5))


def test_a_visible_wrist_away_from_the_phone_still_blocks_the_hand():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(160, 180)])
    things = [phone_at(102, 150), hand_at(104, 152)]
    assert classify_activity(person, SITTING, things, "and") == UNKNOWN


def test_with_the_hand_detector_off_wrists_alone_decide():
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(100, 160)])
    rules = Rules("cam", NoStore())
    _, _, doing = rules.step(0.0, [person], [phone_at(102, 165)])
    assert doing[1] == USING_PHONE
    rules = Rules("cam", NoStore(), hands=True)
    _, _, doing = rules.step(0.0, [person], [phone_at(102, 165)])
    assert doing[1] == UNKNOWN                       # a hand is now required too


def test_seated_at_a_laptop_is_working():
    laptop = Thing("laptop", (90, 150, 150, 190), 0.9)
    person = with_head_and_wrists(skeleton(knee_drop=0.1), wrists=[(110, 160)])
    assert classify_activity(person, SITTING, [laptop]) == WORKING


@pytest.mark.parametrize("box, wrists", [
    ((90, 150, 115, 170), [(100, 160)]),        # too small: a chair desk read as a laptop
    ((90, 150, 150, 190), [(100, 100)]),        # a real size, but not at the hands
    ((90, 150, 150, 190), []),                  # no hands in view to be using it
])
def test_a_computer_must_be_real_sized_and_at_the_hands(box, wrists):
    person = with_head_and_wrists(skeleton(knee_drop=0.1), wrists=wrists)
    assert classify_activity(person, SITTING, [Thing("laptop", box, 0.9)]) != WORKING


def test_standing_by_a_laptop_is_not_working():
    laptop = Thing("laptop", (90, 150, 150, 190), 0.9)
    assert classify_activity(skeleton(knee_drop=0.9), STANDING, [laptop]) == UNKNOWN


def test_someone_in_conversation_needs_a_surer_phone():
    """Gesturing hands are detected as a phone at 0.26-0.29."""
    person = with_head_and_wrists(skeleton(), head=(100, 70), wrists=[(100, 160)])
    weak, sure = (Thing("cell phone", (92, 155, 112, 175), score) for score in (0.27, 0.5))
    assert classify_activity(person, SITTING, [weak]) == USING_PHONE
    assert classify_activity(person, SITTING, [weak], talking=True) == UNKNOWN
    assert classify_activity(person, SITTING, [sure], talking=True) == USING_PHONE


def test_phone_outranks_the_computer():
    """Texting at your desk is phone time, not work time."""
    person = with_head_and_wrists(skeleton(knee_drop=0.1), head=(100, 70), wrists=[(100, 160)])
    laptop = Thing("laptop", (90, 150, 150, 190), 0.9)
    assert classify_activity(person, SITTING, [laptop, phone_at(102, 165)]) == USING_PHONE


def test_activity_runs_in_parallel_with_posture_and_owns_no_presence():
    log = EventLog("cam", kind="activity", presence=False)
    run(log, [(float(t), {1: ON_CALL}) for t in range(5)] + [(float(t), {}) for t in range(5, 10)])
    log.close()
    assert [(e.kind, e.label) for e in log.events] == [("activity", ON_CALL)]


def test_cache_round_trip_keeps_people_and_objects(tmp_path):
    writer = TrackWriter(tmp_path / "v.npz", fps=30)
    person = skeleton(knee_drop=0.1)
    writer.add(0.0, [person], [phone_at(50, 60)])
    writer.add(0.5, [], [])
    writer.close()
    frames = list(read_tracks(tmp_path / "v.npz"))
    assert [t for t, _, _ in frames] == [0.0, 0.5]
    (_, people, things), (_, no_people, no_things) = frames
    # float32 on disk, as the model emits; the synthetic skeleton is float64
    assert people[0].box == person.box and np.allclose(people[0].keypoints, person.keypoints)
    assert [(t.name, t.box) for t in things] == [("cell phone", (40, 50, 60, 70))]
    assert no_people == [] and no_things == []


# --- storage -----------------------------------------------------------------------------

def test_a_second_run_does_not_erase_the_first(tmp_path):
    from office.events import Event, EventStore

    for session in ("run1", "run2"):
        store = EventStore(tmp_path, session)
        store.write([Event("cam", 1, "posture", SITTING, 0.0, 5.0)])
        store.close()
    db = sqlite3.connect(tmp_path / "events.db")
    assert [r[0] for r in db.execute("SELECT session FROM events")] == ["run1", "run2"]
    db.close()
    with open(tmp_path / "events.csv", newline="") as f:
        assert [r["session"] for r in csv.DictReader(f)] == ["run1", "run2"]


# --- tuning: confirmation, stitching, edges, steadiness, camera agreement --------------

def test_short_lived_id_writes_nothing():
    log = EventLog("cam", confirm_s=3.0, lost_after=1.0)
    run(log, [(t / 10, {1: SITTING}) for t in range(15)] + [(t / 10, {}) for t in range(15, 40)])
    log.close()
    assert log.events == []


def test_confirmed_id_is_backdated_to_its_first_sighting():
    log = EventLog("cam", confirm_s=3.0)
    run(log, [(t / 10, {1: SITTING}) for t in range(50)])
    assert (log.events[0].kind, log.events[0].start) == ("appeared", 0.0)


def test_appearing_at_the_frame_edge_is_recorded():
    log = EventLog("cam", lost_after=1.0)
    log.update(0.0, {1: SITTING}, edges={1: True})
    log.update(1.0, {1: SITTING}, edges={1: False})
    log.update(3.0, {})
    presence = [(e.kind, e.label) for e in log.events if e.kind != "posture"]
    assert presence == [("appeared", "edge"), ("left", "inside")]


def test_touches_edge():
    assert touches_edge((2, 50, 40, 120), (320, 240))
    assert not touches_edge((100, 50, 140, 120), (320, 240))


def test_new_id_in_the_same_place_rejoins_the_lost_one():
    stitcher = IdStitcher(gap_s=5.0)
    stitcher.update([box_person(1, (100, 100, 140, 200), 0.9)], 0.0)
    out = stitcher.update([box_person(7, (104, 102, 144, 202), 0.9)], 3.0)
    assert [p.track_id for p in out] == [1]


def test_new_id_far_away_or_much_later_is_someone_else():
    stitcher = IdStitcher(gap_s=5.0)
    stitcher.update([box_person(1, (100, 100, 140, 200), 0.9)], 0.0)
    assert stitcher.update([box_person(7, (280, 100, 320, 200), 0.9)], 3.0)[0].track_id == 7
    stitcher = IdStitcher(gap_s=5.0)
    stitcher.update([box_person(1, (100, 100, 140, 200), 0.9)], 0.0)
    assert stitcher.update([box_person(7, (100, 100, 140, 200), 0.9)], 9.0)[0].track_id == 7


def test_when_the_lost_person_returns_the_newcomer_gets_their_own_id():
    """7 takes over the lost id 1, then 1 comes back: two people must not share an id."""
    stitcher = IdStitcher(gap_s=5.0)
    stitcher.update([box_person(1, (100, 100, 140, 200), 0.9)], 0.0)
    newcomer = box_person(7, (104, 102, 144, 202), 0.9)
    assert [p.track_id for p in stitcher.update([newcomer], 1.0)] == [1]
    both = [newcomer, box_person(1, (200, 100, 240, 200), 0.9)]
    ids = {p.box: p.track_id for p in stitcher.update(both, 2.0)}
    assert ids == {(200, 100, 240, 200): 1, (104, 102, 144, 202): 7}
    assert [p.track_id for p in stitcher.update([newcomer], 3.0)] == [7]    # and keeps it


def test_a_person_still_in_view_cannot_be_rejoined():
    stitcher = IdStitcher(gap_s=5.0)
    stitcher.update([box_person(1, (100, 100, 140, 200), 0.9)], 0.0)
    out = stitcher.update([box_person(1, (100, 100, 140, 200), 0.9),
                           box_person(7, (110, 100, 150, 200), 0.8)], 1.0)
    assert sorted(p.track_id for p in out) == [1, 7]


def changes_from(timeline):
    """timeline: [(from_t, to_t, label), ...] at 10 samples per second"""
    detector = PostureChanges()
    found = []
    for start, end, label in timeline:
        for tick in range(int(start * 10), int(end * 10)):
            change = detector.update(1, label, tick / 10)
            if change:
                found.append(change)
    return found


def test_a_real_stand_up_is_reported_when_it_happened():
    found = changes_from([(0, 20, SITTING), (20, 30, STANDING)])
    assert [name for name, _ in found] == ["stand up"]
    assert found[0][1] == pytest.approx(19.95)


def test_a_flicker_of_standing_is_not_a_stand_up():
    assert changes_from([(0, 20, SITTING), (20, 20.5, STANDING), (20.5, 40, SITTING)]) == []


def test_stand_up_then_walk_away_is_one_change():
    found = changes_from([(0, 20, SITTING), (20, 21.5, STANDING), (21.5, 25, WALKING)])
    assert [name for name, _ in found] == ["stand up"]


def test_a_change_across_a_long_blind_spot_is_not_timed():
    assert changes_from([(0, 10, SITTING), (10, 30, UNKNOWN), (30, 40, STANDING)]) == []


class NoStore:
    def write(self, events):
        pass


def test_sitting_inferred_from_stillness_fills_the_timeline_but_is_no_sit_down():
    rules = Rules("cam", NoStore())
    for i in range(120):
        t = i * 0.1
        moving = min(i, 20) * 8                  # walks for 2 s, then stops
        rules.step(t, [skeleton(x=100 + moving, knee_drop=None, box_height=2.0)])
    events = rules.finish()
    assert any(e.kind == "posture" and e.label == SITTING for e in events)
    assert not any(e.kind == "change" for e in events)


def test_an_observed_sit_down_reaches_the_live_timeline():
    rules = Rules("cam", NoStore())
    for i in range(100):
        t = i * 0.1
        rules.step(t, [skeleton(knee_drop=0.9 if t < 5 else 0.1)])
    changes = [e for e in rules.finish() if e.kind == "change"]
    assert [e.label for e in changes] == ["sit down"]
    assert changes[0].start == pytest.approx(5.0, abs=1.0)


def test_a_few_seconds_out_of_view_does_not_split_the_timeline():
    rules = Rules("cam", NoStore(), stitch_gap_s=5.0)
    for i in range(300):
        t = i * 0.1
        rules.step(t, [] if 10 <= t < 14 else [skeleton(knee_drop=0.1)])
    posture = [e for e in rules.finish() if e.kind == "posture"]
    assert len(posture) == 1
    assert (posture[0].start, posture[0].end) == pytest.approx((0.0, 29.9))


def test_an_unreadable_person_keeps_their_posture_for_ten_seconds():
    rules = Rules("cam", NoStore())
    for i in range(300):
        t = i * 0.1
        unreadable = skeleton(knee_drop=None, box_height=2.0)
        unreadable.keypoints[[L_HIP, R_HIP], 2] = 0.1     # no torso, so no evidence at all
        unreadable.keypoints[NOSE] = [100, 70, 0.9]       # but enough points to be a person
        rules.step(t, [unreadable if 10 <= t < 18 else skeleton(knee_drop=0.1)])
    posture = [e for e in rules.finish() if e.kind == "posture"]
    assert len(posture) == 1


def test_a_detection_with_too_few_body_points_is_not_a_person():
    """A dark chair at a webcam's edge, detected with a high score but almost no keypoints."""
    chair = skeleton(knee_drop=0.1)
    chair.keypoints[:, 2] = 0.1
    chair.keypoints[[L_SHOULDER, R_SHOULDER], 2] = 0.9
    rules = Rules("cam", NoStore())
    for i in range(50):
        people, _, _ = rules.step(i * 0.1, [chair])
        assert people == []
    assert rules.finish() == []


def test_enter_and_exit_at_the_edge_only():
    log = EventLog("cam", lost_after=1.0)
    log.update(0.0, {}, edges={})
    log.update(3.0, {1: STANDING}, edges={1: True})
    log.update(5.0, {1: STANDING}, edges={1: True})
    log.update(7.0, {})
    log.update(10.0, {2: STANDING}, edges={2: False})
    log.update(12.0, {2: STANDING}, edges={2: False})
    log.update(14.0, {})
    assert [e.label for e in log.events if e.kind == "change"] == ["enter", "exit"]


def test_nobody_enters_with_edges_off():
    log = EventLog("cam", lost_after=1.0)
    log.update(0.0, {})
    log.update(3.0, {1: STANDING})
    log.update(5.0, {})
    log.update(7.0, {})
    assert not [e for e in log.events if e.kind == "change"]


def test_interval_brackets_the_score_and_narrows_with_more_recordings():
    rows = {i: {"sit down": [1, 1, 1]} if i % 2 else {"sit down": [3, 1, 0]} for i in range(10)}
    (low, high), _, _ = intervals(rows, ("sit down",), samples=500)
    assert low <= 0.667 <= high
    many = {i: rows[i % 10] for i in range(200)}
    (low2, high2), _, _ = intervals(many, ("sit down",), samples=500)
    assert high2 - low2 < high - low


def test_meva_labels_read_in_both_file_formats(tmp_path):
    path = tmp_path / "a.activities.yml"
    path.write_text("- { meta: { team: 'Kitware' } }\n"
                    "- {'act': {'act2': {'person_sits_down': 1.0}, 'actors': [{'id1': 2, "
                    "'timespan': [{'tsr0': [300, 333]}]}], 'id2': 1}}\n"
                    "- { act: { act2: { person_stands_up: 1.0 }, id2: 16, "
                    "timespan: [{tsr0: [ 600, 630 ]}] } }\n"
                    "- { act: { act2: { vehicle_stops: 1.0 }, timespan: [{tsr0: [ 1, 2 ]}] } }\n")
    assert read_labels(path) == [("sit down", 10.0, 11.1), ("stand up", 20.0, 21.0)]


def test_a_phone_segment_counts_if_it_overlaps_the_label():
    truth = [("on_call", 10.0, 20.0)]
    assert match_segments([("on_call", 15.0, 40.0)], truth, 2.0)["on_call"] == [1, 0, 0]
    assert match_segments([("on_call", 30.0, 40.0)], truth, 2.0)["on_call"] == [0, 1, 1]


def test_door_zone_uses_the_feet_then_the_middle_of_the_box():
    doors = [(100, 100, 200, 300)]
    assert at_door((130, 50, 170, 250), doors)              # feet inside
    assert at_door((130, 150, 170, 400), doors)             # feet below, middle inside
    assert not at_door((400, 50, 450, 250), doors)


def test_doors_are_matched_to_the_camera_and_scaled():
    zones = {"G421": {"doors": [[0.1, 0.2, 0.3, 0.4]]}}
    assert doors_for(zones, "2018.school.G421.r13", (1000, 500)) == [(100, 100, 300, 200)]
    assert doors_for(zones, "2018.bus.G331.r13", (1000, 500)) == []
    assert doors_for(None, "G421", (1000, 500)) == []


def test_marked_doors_replace_the_frame_edge():
    doors = [(100, 100, 300, 400)]
    rules = Rules("cam", NoStore(), frame_size=(640, 480), doors=doors)
    at_the_door = skeleton(x=200, y=150, knee_drop=0.9)
    at_the_border = skeleton(x=15, y=150, knee_drop=0.9)
    for i in range(10):
        rules.step(i * 0.5, [])
    for i in range(10, 30):
        rules.step(i * 0.5, [at_the_border])
    entered = [e for e in rules.finish() if e.kind == "change" and e.label == "enter"]
    assert entered == []
    rules = Rules("cam", NoStore(), frame_size=(640, 480), doors=doors)
    for i in range(10):
        rules.step(i * 0.5, [])
    for i in range(10, 30):
        rules.step(i * 0.5, [at_the_door])
    assert [e.label for e in rules.finish() if e.kind == "change"] == ["enter"]


def test_changes_only_count_at_a_marked_seat():
    seat = [(50, 50, 400, 500)]
    def changes(person_x, seats):
        rules = Rules("cam", NoStore(), seats=seats)
        for i in range(100):
            t = i * 0.1
            rules.step(t, [skeleton(x=person_x, knee_drop=0.9 if t < 5 else 0.1)])
        return [e.label for e in rules.finish() if e.kind == "change"]
    assert changes(200, seat) == ["sit down"]
    assert changes(600, seat) == []
    assert changes(600, None) == ["sit down"]


def test_stillness_only_means_sitting_at_a_seat():
    seat = [(50, 50, 200, 500)]
    def label_after_stillness(person_x):
        rules = Rules("cam", NoStore(), seats=seat)
        for i in range(70):
            _, labels, _ = rules.step(i * 0.1, [skeleton(x=person_x, knee_drop=None, box_height=2.0)])
        return labels[1]
    assert label_after_stillness(100) == SITTING
    assert label_after_stillness(600) == UNKNOWN


def moving_track(seconds=6.0, rate=15):
    times = np.arange(0, seconds, 1 / rate)
    keypoints = np.stack([skeleton(y=100 + 2 * i, knee_drop=0.5).keypoints for i in range(len(times))])
    boxes = np.array([skeleton(y=100 + 2 * i).box for i in range(len(times))], np.float32)
    return times, boxes, keypoints.astype(np.float32)


def test_window_features_have_the_right_shape_and_ignore_where_the_person_is():
    times, boxes, keypoints = moving_track()
    a = window_features(times, boxes, keypoints, 3.0)
    assert a.shape == (FRAMES, 51)
    keypoints[:, :, 0] += 500.0
    boxes[:, [0, 2]] += 500.0
    assert np.allclose(a, window_features(times, boxes, keypoints, 3.0))


def test_window_features_refuse_a_mostly_empty_window():
    times, boxes, keypoints = moving_track()
    assert window_features(times[:10], boxes[:10], keypoints[:10], 5.0) is None


def test_skeleton_model_outputs_one_score_per_class():
    model = SkeletonTCN()
    assert model(torch.zeros((2, FRAMES, 51))).shape == (2, len(CLASSES))


def test_meva_events_attach_to_the_overlapping_track(tmp_path):
    from train_skeleton import attach, read_events, read_geom

    labels = tmp_path / "a.activities.yml"
    labels.write_text("- {'act': {'act2': {'person_sits_down': 1.0}, 'actors': [{'id1': 2, "
                      "'timespan': [{'tsr0': [300, 333]}]}], 'id2': 1}}\n")
    geom = tmp_path / "a.geom.yml"
    geom.write_text("- {'geom': {'g0': '100 100 200 300', 'id0': 1, 'id1': 2, 'ts0': 316}}\n")
    times = np.array([10.0, 10.5, 11.0])
    people = {7: (times, np.full((3, 4), [105.0, 105.0, 205.0, 305.0]), np.zeros((3, 17, 3))),
              9: (times, np.full((3, 4), [600.0, 105.0, 700.0, 305.0]), np.zeros((3, 17, 3)))}
    attached, missed = attach(read_events(labels), read_geom(geom), people)
    assert attached == [("sit down", pytest.approx(10.55), 7)] and missed == 0


def saved_model(tmp_path):
    path = tmp_path / "model.pt"
    torch.save(SkeletonTCN().state_dict(), path)
    return path


def test_live_skeleton_model_waits_for_a_full_window_then_can_fire(tmp_path):
    detector = SkeletonEvents(saved_model(tmp_path), threshold=0.0)
    results = [detector.update(skeleton(knee_drop=0.1), i * 0.1) for i in range(50)]
    assert not any(results[:29])
    assert any(results[29:])


def test_live_skeleton_model_stays_quiet_below_its_threshold(tmp_path):
    detector = SkeletonEvents(saved_model(tmp_path), threshold=1.1)
    assert not any(detector.update(skeleton(knee_drop=0.1), i * 0.1) for i in range(60))


def test_skeleton_model_events_reach_the_timeline(tmp_path):
    rules = Rules("cam", NoStore(), skeleton=SkeletonEvents(saved_model(tmp_path), threshold=0.0))
    for i in range(60):
        rules.step(i * 0.1, [skeleton(knee_drop=0.1)])
    assert any(e.kind == "change" for e in rules.finish())


def test_two_cameras_must_agree_when_asked():
    dets = [("sit down", 10.0, "id00"), ("sit down", 11.0, "id02"), ("sit down", 40.0, "id01")]
    assert merge(dets, 2.0, min_cameras=2) == [("sit down", 10.0)]
    assert sorted(merge(dets, 2.0)) == [("sit down", 10.0), ("sit down", 40.0)]


# --- duplicate boxes ------------------------------------------------------------------

def box_person(track_id, box, score):
    return Person(track_id=track_id, box=box, score=score, keypoints=np.zeros((17, 3)))


def test_upper_body_box_inside_full_body_box_is_dropped():
    full = box_person(1, (100, 100, 200, 400), 0.8)
    upper = box_person(4, (105, 100, 195, 250), 0.6)
    assert [p.track_id for p in drop_nested([upper, full])] == [1]


def test_two_people_side_by_side_are_both_kept():
    left = box_person(1, (100, 100, 200, 400), 0.8)
    right = box_person(2, (180, 100, 280, 400), 0.7)   # 20 px overlap
    assert sorted(p.track_id for p in drop_nested([left, right])) == [1, 2]


# --- conversation ----------------------------------------------------------------------

def talker(track_id, x, look=0, torso=50.0):
    """Head turned by `look`: -1 left, +1 right, 0 towards the camera."""
    person = skeleton(x=x, torso=torso, knee_drop=0.9)
    person.track_id = track_id
    person.keypoints[NOSE] = [x + 5 * look, 60, 0.9]
    person.keypoints[[L_EAR, R_EAR]] = [[x + 5, 60, 0.9], [x - 5, 60, 0.9]]
    return person


def conversation(people, seconds=5.0, labels=None):
    tracker = ConversationTracker()
    for i in range(int(seconds * 10) + 1):
        out = tracker.update(i * 0.1, people, labels or {p.track_id: STANDING for p in people})
    return out


def test_two_people_close_and_facing_each_other_are_in_conversation():
    assert list(conversation([talker(1, 100, look=1), talker(2, 180, look=-1)])) == [(1, 2)]


@pytest.mark.parametrize("people, labels", [
    ([talker(1, 100), talker(2, 300)], None),                           # far apart
    ([talker(1, 100), talker(2, 180, torso=30.0)], None),               # one much further back
    ([talker(1, 100, look=-1), talker(2, 180, look=-1)], None),         # 1 looks away from 2
    ([talker(1, 100), talker(2, 180)], {1: WALKING, 2: STANDING}),      # passing by
])
def test_being_near_is_not_enough_for_a_conversation(people, labels):
    assert conversation(people, labels=labels) == {}


def turned(person, span):
    """Shoulders `span` torso lengths apart: + facing the camera, - back to it."""
    size, x = 50.0 if person.track_id != 9 else 30.0, (person.box[0] + person.box[2]) / 2
    person.keypoints[L_SHOULDER, 0], person.keypoints[R_SHOULDER, 0] = x + span * size / 2, x - span * size / 2
    return person


@pytest.mark.parametrize("near, far, talking", [(-0.5, 0.5, True), (0.5, 0.5, False), (-0.5, -0.5, False)])
def test_face_to_face_in_line_with_the_camera_is_a_conversation(near, far, talking):
    """The nearer person looks much bigger, so only which way they face can tell."""
    people = [turned(talker(1, 100), near), turned(talker(9, 120, torso=30.0), far)]
    people[0].keypoints[NOSE, 2] = 0
    assert bool(conversation(people)) == talking


def test_two_people_apart_who_both_face_the_camera_are_not_in_conversation():
    assert conversation([turned(talker(1, 100), 0.55), turned(talker(2, 212), 0.55)]) == {}
    assert conversation([turned(talker(1, 100), 0.1), turned(talker(2, 212), 0.1)]) != {}


def test_a_moment_together_is_not_a_conversation():
    assert conversation([talker(1, 100), talker(2, 180)], seconds=2.0) == {}


def test_a_conversation_survives_a_glance_away_and_ends_when_they_part():
    tracker, log, events = ConversationTracker(), ConversationLog("cam"), []
    for i in range(200):
        t = i * 0.1
        away = 60 <= i < 70                             # one second looking elsewhere
        people = [talker(1, 100, look=-1 if away else 1),
                  talker(2, 180 if i < 100 else 600, look=-1)]
        events += log.update(t, tracker.update(t, people, {1: STANDING, 2: STANDING}))
    assert [(e.person, e.kind, e.label) for e in events] == [
        (1, "conversation", "with P2"), (2, "conversation", "with P1")]
    assert events[0].start == 0.0 and 10.0 <= events[0].end <= 12.5


def test_three_people_linked_by_pairs_are_one_group():
    assert groups([(1, 2), (5, 6), (2, 3)]) == [(1, 2, 3), (5, 6)]


def test_the_monitor_logs_a_conversation_for_both_people():
    rules = Rules("cam", NoStore())
    for i in range(60):
        rules.step(i * 0.1, [talker(1, 100, look=1), talker(2, 180, look=-1)])
    assert rules.partners() == {1: {2}, 2: {1}}
    rows = [(e.person, e.label) for e in rules.finish() if e.kind == "conversation"]
    assert rows == [(1, "with P2"), (2, "with P1")]


def seated_at_laptop(track_id, x, look):
    person = talker(track_id, x, look=look)
    person.keypoints[[L_KNEE, R_KNEE], 1] = 155
    return with_head_and_wrists(person, wrists=[(x, 160)]), Thing("laptop", (x - 25, 150, x + 25, 180), 0.5)


@pytest.mark.parametrize("looks, talking", [((0, 0), False), ((1, -1), True)])
def test_people_at_laptops_talk_only_if_they_turn_to_each_other_and_then_do_not_work(looks, talking):
    rules = Rules("cam", NoStore())
    people, things = zip(seated_at_laptop(1, 100, looks[0]), seated_at_laptop(2, 180, looks[1]))
    for i in range(80):
        rules.step(i * 0.1, list(people), things)
    kinds = {(e.kind, e.label) for e in rules.finish() if e.kind in ("activity", "conversation")}
    if talking:
        assert kinds == {("conversation", "with P1"), ("conversation", "with P2")}
    else:
        assert kinds == {("activity", WORKING)}


def test_an_activity_is_shown_only_once_it_lasts_long_enough_to_be_logged():
    log = EventLog("cam", kind="activity", presence=False, min_segment=2.0)
    log.update(0.0, {1: "using_phone"})
    assert log.steady(1.9) == {}
    log.update(2.0, {1: "using_phone"})
    assert log.steady(2.0) == {1: "using_phone"}


def test_a_faint_monitor_is_dropped_but_a_faint_laptop_is_kept():
    from office.objects import keep_sure
    things = [Thing("tv", (0, 0, 40, 40), 0.26), Thing("tv", (0, 0, 40, 40), 0.5),
              Thing("laptop", (0, 0, 40, 40), 0.26)]
    assert [(t.name, t.score) for t in keep_sure(things)] == [("tv", 0.5), ("laptop", 0.26)]


def test_only_objects_behind_an_activity_are_drawn():
    from office.activity import things_in_use
    person = skeleton(knee_drop=0.1)
    x1, y1, x2, y2 = person.box
    inside = (x1 + 5, y1 + 5, x1 + 25, y1 + 25)
    phone, laptop = Thing("cell phone", inside, 0.5), Thing("laptop", inside, 0.8)
    assert things_in_use([person], {person.track_id: "using_phone"}, [phone, laptop]) == [phone]
    assert things_in_use([person], {person.track_id: "working"}, [phone, laptop]) == [laptop]
    assert things_in_use([person], {}, [phone, laptop]) == []


def test_unseen_frames_do_not_count_towards_showing_an_activity():
    log = EventLog("cam", kind="activity", presence=False, min_segment=2.0)
    log.update(0.0, {1: "working"})
    log.update(1.0, {1: "working"})
    log.update(2.5, {1: "unknown"})     # held over the gap, but not seen
    assert log.steady(2.5) == {}
    assert [e for e in log.close() if e.kind == "activity"] == []


@pytest.mark.parametrize("visitor_look, seated_label, talking", [
    (-1, SITTING, True),        # turned to the seated man, who keeps looking at his phone
    (1, SITTING, False),        # turned away from him
    (-1, STANDING, False),      # two standing people: the usual size check applies
])
def test_a_visitor_at_someones_desk_is_in_conversation(visitor_look, seated_label, talking):
    seated, visitor = talker(1, 100, look=-1), talker(2, 160, look=visitor_look, torso=75.0)
    people = [seated, visitor]
    assert bool(conversation(people, labels={1: seated_label, 2: STANDING})) == talking


def desk_visit(seconds, seated_label=SITTING):
    """P1 seated looking down at their phone, P2 standing beside them turned to them."""
    tracker = ConversationTracker()
    seated, visitor = talker(1, 100, look=-1), talker(2, 160, look=-1, torso=75.0)
    for i in range(int(seconds * 10) + 1):
        tracker.update(i * 0.1, [seated, visitor], {1: seated_label, 2: STANDING})
    return tracker, seated, visitor


def test_the_seated_person_in_a_desk_visit_keeps_the_usual_phone_limit():
    tracker, _, _ = desk_visit(5.0)
    assert tracker.phone_strict() == {2}


def test_a_desk_visit_stops_working_only_once_confirmed():
    tracker, _, _ = desk_visit(0.5)
    assert 1 in tracker.occupied() and 1 not in tracker.not_working()
    tracker, _, _ = desk_visit(5.0)
    assert tracker.not_working() == {1, 2}


def test_a_person_of_unknown_posture_counts_as_seated_only_with_their_head_lower():
    tracker, seated, visitor = desk_visit(5.0, seated_label=UNKNOWN)
    assert seated.box[1] > visitor.box[1] and tracker.talking
    import office.talking as talking
    old, talking.VISIT_BELOW = talking.VISIT_BELOW, 10.0
    try:
        tracker, _, _ = desk_visit(5.0, seated_label=UNKNOWN)
        assert not tracker.talking
    finally:
        talking.VISIT_BELOW = old


# --- live view ---------------------------------------------------------------------------

class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_the_live_view_lists_who_is_in_view_and_says_stopped_at_the_end(tmp_path):
    import json

    from office.live import LiveState

    rules, clock = Rules("cam", NoStore(), confirm_s=1.0), Clock()
    view = LiveState(tmp_path, "cam 1", "20261202-090000", camera=True, clock=clock)
    for i in range(60):
        t = i * 0.1
        people, _, _ = rules.step(t, [skeleton(knee_drop=0.1)])
        clock.now += 0.1
        if view.tick():
            view.write(t, rules.now(t, people), (400, 300))
    data = json.loads((tmp_path / "live" / "cam_1.json").read_text())
    assert data["state"] == "running" and data["source"] == "cam 1" and data["camera"] is True
    assert data["size"] == [400, 300] and data["fps"] == pytest.approx(10.0, abs=0.5)
    (person,) = data["people"]
    assert person["id"] == 1 and person["confirmed"] is True and person["posture"] == SITTING
    assert person["activity"] is None and person["with"] == []
    assert all(0 <= v <= 1 for v in person["box"]) and len(person["points"]) == 17
    view.stop(t)
    data = json.loads((tmp_path / "live" / "cam_1.json").read_text())
    assert data["state"] == "stopped" and data["people"] == []
    assert not list((tmp_path / "live").glob("*.tmp"))


def test_the_live_view_writes_at_most_four_times_a_second(tmp_path):
    from office.live import LiveState

    clock = Clock()
    view = LiveState(tmp_path, "cam", "s", camera=False, clock=clock)
    assert view.tick()
    view.write(0.0, [], (10, 10))
    clock.now += 0.1
    assert not view.tick()
    clock.now += 0.2
    assert view.tick()


def test_the_live_view_shows_an_activity_only_once_it_would_be_logged():
    rules = Rules("cam", NoStore())
    laptop = Thing("laptop", (90, 150, 150, 190), 0.9)
    # hands at the laptop: working needs a computer at a visible wrist (993b014)
    person = with_head_and_wrists(skeleton(knee_drop=0.1), wrists=[(110, 160)])
    seen = []
    for i in range(50):
        t = i * 0.1
        people, _, _ = rules.step(t, [person], [laptop])
        seen.append((t, rules.now(t, people)[0]["activity"]))
    started = min(t for t, activity in seen if activity == WORKING)
    assert all(activity is None for t, activity in seen if t < started)
    assert started >= 2.0


def test_the_live_view_names_conversation_partners():
    rules = Rules("cam", NoStore())
    for i in range(60):
        t = i * 0.1
        people, _, _ = rules.step(t, [talker(1, 100, look=1), talker(2, 180, look=-1)])
    rows = {r["id"]: r["with"] for r in rules.now(t, people)}
    assert rows == {1: [2], 2: [1]}


# --- nothing leaves the machine ------------------------------------------------------------

def test_the_model_library_never_reports_usage():
    from office.offline import no_usage_events
    no_usage_events()
    from ultralytics.utils.events import events
    assert events.enabled is False


def test_every_file_that_loads_a_yolo_model_switches_usage_reports_off():
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    skip = {".venv", "node_modules", "web", "env", ".git"}
    loaders = [p for p in root.rglob("*.py") if not skip & set(p.relative_to(root).parts)
               and "from ultralytics import" in p.read_text(errors="ignore")]
    assert loaders, "expected the YOLO loaders to be found"
    missing = [str(p.relative_to(root)) for p in loaders if "no_usage_events()" not in p.read_text()]
    assert missing == [], f"these load YOLO without no_usage_events(): {missing}"


# --- --features: a run looks only for what was chosen (2026-12-03) ---------------------------

def test_features_are_read_from_a_comma_list_and_posture_is_always_on():
    import argparse
    from office_monitor import FEATURES, features_arg
    assert features_arg("posture, moments,calls") == {"moments", "calls"}
    assert features_arg("posture") == frozenset()
    assert set(FEATURES) == {"moments", "enter_exit", "computer", "phone", "calls", "conversations"}
    with pytest.raises(argparse.ArgumentTypeError):
        features_arg("moments,teleport")


def test_only_the_chosen_features_are_written():
    from office.events import Event
    from office_monitor import FeatureFilter, keep_event
    rows = [Event("cam", 1, "appeared", "edge", 0, 0), Event("cam", 1, "posture", "sitting", 0, 9),
            Event("cam", 1, "change", "sit down", 3, 3), Event("cam", 1, "change", "enter", 0, 0),
            Event("cam", 1, "activity", "working", 2, 9), Event("cam", 1, "activity", "using_phone", 4, 6),
            Event("cam", 1, "activity", "on_call", 6, 8), Event("cam", 1, "conversation", "with P2", 1, 5)]
    assert all(keep_event(e, None) for e in rows), "no --features: everything, as before"
    kept = [(e.kind, e.label) for e in rows if keep_event(e, frozenset({"computer", "conversations"}))]
    assert kept == [("appeared", "edge"), ("posture", "sitting"), ("activity", "working"),
                    ("conversation", "with P2")]

    class Store:
        written = []
        session = "s1"
        def write(self, events):
            self.written += events
    store = FeatureFilter(Store(), frozenset({"moments"}))
    store.write(rows)
    assert [(e.kind, e.label) for e in store.store.written] == [
        ("appeared", "edge"), ("posture", "sitting"), ("change", "sit down")]
    assert store.session == "s1"


def test_a_model_nothing_chosen_needs_is_not_run(monkeypatch):
    import sys
    import office_monitor
    def args(*argv):
        monkeypatch.setattr(sys, "argv", ["office_monitor.py", "--video", "x.mp4", *argv])
        return office_monitor.parse_args()
    a = args("--features", "moments,conversations", "--hands")
    assert (a.objects, a.hands, a.enter_exit) == ("off", False, "off")
    a = args("--features", "computer")
    assert (a.objects, a.hands) == ("frame", False)
    a = args("--features", "phone,enter_exit", "--hands")
    assert (a.objects, a.hands, a.enter_exit) == ("frame", True, "auto")
    a = args()
    assert a.features is None and a.objects == "frame" and a.enter_exit == "auto"


def test_without_moments_or_conversations_the_live_view_shows_neither():
    def run(features):
        rules = Rules("cam", NoStore(), features=features)
        for i in range(80):         # the sit down at 5 s is confirmed a second later
            t = i * 0.1
            people, _, _ = rules.step(t, [skeleton(knee_drop=0.9 if t < 5 else 0.1)])
        return rules, rules.now(t, people)
    rules, rows = run(None)
    assert rows and rows[0]["moment"] == "sit down", "with everything on, the sit down shows"
    rules, rows = run(frozenset())
    assert rows and rows[0]["moment"] is None and rows[0]["with"] == []
    assert rules.talking == {}


# ------------------------------------------------------------------ the drawn frame (--save-video, --show)

def _person_filling_frame(h, w):
    from office.perception import Person
    kp = np.zeros((17, 3), dtype=np.float32)
    return Person(track_id=1, box=(int(w * 0.4), 0, int(w * 0.6), h - 1), score=0.9, keypoints=kp)


def test_draw_label_stays_inside_a_frame_the_person_fills():
    """Someone filling the frame top to bottom: the label goes just inside the box's top edge,
    not above the picture where nothing would show."""
    from office_monitor import COLORS, draw
    h, w = 1080, 1920
    frame = np.zeros((h, w, 3), dtype=np.uint8)
    p = _person_filling_frame(h, w)
    draw(frame, [p], {1: SITTING}, {}, [], blur=False)
    x1 = p.box[0]
    strip = frame[2:20, x1 + 6:x1 + 60]
    assert (strip == np.array(COLORS[SITTING], dtype=np.uint8)).all(axis=2).any(), "the label's fill is inside the frame"


def test_draw_label_grows_with_the_frame():
    """A 1080p frame's label is about twice a 540p frame's, so it reads the same once scaled."""
    from office_monitor import label_box
    small = label_box(np.zeros((540, 960, 3), np.uint8), "P1 sitting", 100, 200, (0, 200, 0), 0.45, 1)
    big = label_box(np.zeros((1080, 1920, 3), np.uint8), "P1 sitting", 200, 400, (0, 200, 0), 0.9, 2)
    assert 1.7 < (big[3] - big[1]) / (small[3] - small[1]) < 2.3
    assert 1.7 < (big[2] - big[0]) / (small[2] - small[0]) < 2.3


def test_draw_label_never_runs_off_the_right_edge():
    from office_monitor import label_box
    frame = np.zeros((540, 960, 3), np.uint8)
    x1, y1, x2, y2 = label_box(frame, "P7 walking | in conversation with P2", 940, 300, (0, 140, 255), 0.45, 1)
    assert x2 <= 960 and x1 >= 0 and y1 >= 0


def test_draw_overlapping_things_print_one_label():
    """Two detections of one phone: two boxes, but one "cell phone" label, not two printed over
    each other. A different thing at the same place keeps its own label."""
    from office_monitor import label_box
    frame = np.zeros((1080, 1920, 3), np.uint8)
    shown = []
    assert label_box(frame, "cell phone", 500, 500, (0, 220, 255), 0.7, 2, shown) is not None
    assert label_box(frame, "cell phone", 508, 506, (0, 220, 255), 0.7, 2, shown) is None
    assert label_box(frame, "cell phone", 900, 500, (0, 220, 255), 0.7, 2, shown) is not None
    assert label_box(frame, "laptop", 500, 500, (0, 220, 255), 0.7, 2, []) is not None
    assert len(shown) == 2


def test_draw_keeps_both_boxes_of_overlapping_things():
    from office_monitor import draw
    frame = np.zeros((1080, 1920, 3), np.uint8)
    things = [Thing("cell phone", (500, 500, 600, 700), 0.8), Thing("cell phone", (510, 520, 590, 690), 0.6)]
    draw(frame, [], {}, {}, things, blur=False)
    yellow = (frame == np.array((0, 220, 255), np.uint8)).all(axis=2)
    assert yellow[600, 500] and yellow[600, 510], "both boxes' left edges are drawn"
