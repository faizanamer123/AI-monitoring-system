"""Face tracking, check-in / check-out logic and the face gallery, without the face models."""

import numpy as np
import pytest

from office.faces import Attendance, Face, FaceTracks, Gallery


def unit(seed):
    v = np.random.default_rng(seed).normal(size=512).astype(np.float32)
    return v / np.linalg.norm(v)


def face_at(x, width=60):
    return Face((x, 100, x + width, 100 + width), 0.9, np.zeros((5, 2), np.float32))


def run(frames, attendance=None, tracks=None):
    """frames: (t, [(x, name or None, similarity)]) -- each face's position and match."""
    attendance = attendance or Attendance()
    tracks = tracks or FaceTracks()
    events = []
    for t, seen in frames:
        faces = [face_at(x) for x, _, _ in seen]
        tracked = tracks.assign(t, faces)
        for face, (_, name, sim) in zip(faces, seen):
            if tracks.needs_check(face.track, t):
                tracks.record(face.track, t, name, sim)
        events += attendance.update(t, tracked)
    return events


def walk(start, end, name, sim, x=100, step=0.3):
    return [(round(start + i * step, 3), [(x, name, sim)])
            for i in range(int(round((end - start) / step)) + 1)]


def test_a_person_checks_in_after_three_matches_in_their_track():
    events = run(walk(0.0, 0.6, "ali", 0.8))
    assert [(e.kind, e.name, e.t) for e in events] == [("check_in", "ali", 0.0)]


def test_matches_spread_over_separate_tracks_are_not_an_arrival():
    """One stray match each time a face appears is not someone arriving."""
    frames = [(t, [(100, "ali", 0.5)]) for t in (0.0, 5.0, 10.0)]   # 5 s gaps end each track
    assert run(frames) == []


def test_a_person_checks_in_only_once_while_present():
    assert [e.kind for e in run(walk(0.0, 9.0, "ali", 0.8))] == ["check_in"]


def test_a_named_face_stays_present_while_turned_away():
    """Once the track is named, unmatched frames (a turned head) do not end the visit."""
    frames = walk(0.0, 0.6, "ali", 0.8) + walk(0.9, 2.7, None, 0.2)
    attendance = Attendance(away_s=2.0)
    events = run(frames, attendance)
    assert [e.kind for e in events] == ["check_in"]
    assert attendance.seen["ali"].last == pytest.approx(2.7)


def test_a_turned_head_never_becomes_an_unknown_visitor():
    frames = walk(0.0, 0.6, "ali", 0.8) + walk(0.9, 6.0, None, 0.3)
    assert [(e.kind, e.name) for e in run(frames)] == [("check_in", "ali")]


def test_an_enrolled_person_walking_up_is_not_logged_as_unknown_first():
    """Far away they do not match yet; closer they do. One arrival, no visitor."""
    frames = walk(0.0, 1.5, None, 0.38) + walk(1.8, 2.4, "ali", 0.45)
    assert [(e.kind, e.name, e.t) for e in run(frames)] == [("check_in", "ali", 1.8)]


def test_not_seen_for_the_away_time_is_a_check_out_when_last_seen():
    frames = walk(0.0, 2.7, "ali", 0.8) + [(t, []) for t in (5.0, 12.0, 13.0)]
    events = run(frames, Attendance(away_s=10.0))
    assert [e.kind for e in events] == ["check_in", "check_out"]
    assert [e.t for e in events] == pytest.approx([0.0, 2.7])


def test_coming_back_after_a_check_out_is_a_new_check_in():
    frames = walk(0.0, 0.6, "ali", 0.8) + [(10.0, [])] + walk(20.0, 20.6, "ali", 0.8)
    events = run(frames, Attendance(away_s=5.0))
    assert [(e.kind, e.t) for e in events] == [("check_in", 0.0), ("check_out", 0.6), ("check_in", 20.0)]


def test_the_end_of_a_run_checks_everyone_out():
    attendance = Attendance()
    run(walk(0.0, 0.9, "ali", 0.8), attendance)
    assert [(e.kind, e.name, e.t) for e in attendance.close()] == [("check_out", "ali", 0.9)]


def test_a_stranger_is_logged_once_per_track_after_two_seconds():
    events = run(walk(0.0, 15.0, None, 0.1))
    assert [(e.kind, e.t) for e in events] == [("unknown", 0.0)]


def test_a_brief_unknown_face_is_not_logged():
    assert run(walk(0.0, 1.2, None, 0.1)) == []


def test_two_strangers_are_two_entries_and_a_friend_beside_them_is_named():
    frames = [(round(i * 0.3, 3), [(100, None, 0.1), (400, None, 0.05), (700, "ali", 0.7)])
              for i in range(10)]
    events = run(frames)
    assert sorted((e.kind, e.name) for e in events) == [
        ("check_in", "ali"), ("unknown", "unknown"), ("unknown", "unknown")]


def test_a_face_moving_across_the_frame_keeps_its_track():
    tracks = FaceTracks()
    ids = []
    for i in range(10):
        face = face_at(100 + 40 * i)          # moves 2/3 of a face width per frame
        tracks.assign(i * 0.3, [face])
        ids.append(face.track.id)
    assert len(set(ids)) == 1


def test_a_named_track_is_rechecked_only_once_a_second():
    tracks = FaceTracks(recheck_s=1.0)
    checked = 0
    for i in range(20):                       # 6 s at 0.3 s per frame
        t = i * 0.3
        face = face_at(100)
        tracks.assign(t, [face])
        if tracks.needs_check(face.track, t):
            tracks.record(face.track, t, "ali", 0.8)
            checked += 1
    assert face.track.name == "ali" and checked <= 8      # 3 to settle, then about 1 per second


def test_a_track_matching_two_people_equally_stays_unnamed():
    frames = [(round(i * 0.3, 3), [(100, "ali" if i % 2 else "sara", 0.5)]) for i in range(8)]
    assert all(e.kind != "check_in" for e in run(frames))


def test_a_track_that_jumps_to_a_stranger_loses_the_name():
    tracks = FaceTracks()
    run(walk(0.0, 0.6, "ali", 0.5) + walk(0.9, 9.0, None, 0.08), tracks=tracks)
    assert tracks.tracks[0].name is None and tracks.tracks[0].unknown


def test_a_turned_head_keeps_the_name():
    """Low scores for a couple of seconds, then a match again."""
    tracks = FaceTracks()
    run(walk(0.0, 0.6, "ali", 0.6) + walk(0.9, 2.7, None, 0.15) + walk(3.0, 6.0, "ali", 0.5), tracks=tracks)
    assert tracks.tracks[0].name == "ali"


def test_two_faces_in_view_never_share_a_name():
    """The first track jumped to a stranger; the real person is then found by another."""
    tracks, attendance, shared = FaceTracks(), Attendance(), 0
    for i in range(40):
        t = round(i * 0.3, 3)
        first = ("ali", 0.45) if i < 3 else (None, 0.1)
        seen = [(100, *first)] + ([(600, "ali", 0.5)] if i >= 5 else [])
        run([(t, seen)], attendance, tracks)
        names = [tr.name for tr in tracks.tracks if tr.name]
        shared += len(names) > len(set(names))
    assert shared == 0
    assert [tr.name for tr in sorted(tracks.tracks, key=lambda tr: tr.box)] == [None, "ali"]


class StubFinder:
    def __init__(self, widths):
        self.widths = widths

    def find(self, image):
        return [Face((0, 0, w, w), 0.9, np.zeros((5, 2), np.float32)) for w in self.widths]


def test_a_photo_enrolls_its_only_face_or_its_clearly_largest():
    from checkin import main_face
    assert main_face(StubFinder([120]), None).width == 120
    assert main_face(StubFinder([60, 200, 90]), None).width == 200     # a group photo
    assert main_face(StubFinder([120, 100]), None) is None             # no clear choice
    assert main_face(StubFinder([20]), None) is None                   # too small
    assert main_face(StubFinder([]), None) is None


def test_the_gallery_matches_the_closest_person_above_the_threshold():
    gallery = Gallery("unused.npz")
    gallery.add("ali", [unit(1), unit(2)])
    gallery.add("sara", [unit(3)])
    near_ali = unit(2) + 0.3 * unit(9)
    near_ali /= np.linalg.norm(near_ali)
    name, sim = gallery.match(near_ali)
    assert name == "ali" and sim > 0.9
    assert gallery.match(unit(42))[0] is None                       # a stranger


def test_the_gallery_saves_loads_and_removes(tmp_path):
    path = tmp_path / "faces" / "gallery.npz"
    gallery = Gallery(path)
    gallery.add("ali", [unit(1)])
    gallery.add("ali", [unit(2)])
    gallery.add("sara", [unit(3)])
    gallery.save()
    loaded = Gallery(path)
    assert sorted(loaded.people) == ["ali", "sara"] and loaded.people["ali"].shape == (2, 512)
    assert loaded.remove("sara") and not loaded.remove("nobody")
    loaded.save()
    assert sorted(Gallery(path).people) == ["ali"]
