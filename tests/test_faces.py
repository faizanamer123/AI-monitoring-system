"""Check-in / check-out logic and the face gallery, without the face models."""

import numpy as np
import pytest

from office.faces import Attendance, Face, Gallery


def unit(seed):
    v = np.random.default_rng(seed).normal(size=512).astype(np.float32)
    return v / np.linalg.norm(v)


def run(attendance, frames):
    events = []
    for t, matches in frames:
        events += attendance.update(t, matches)
    return events


def test_a_person_checks_in_after_three_matches_within_the_window():
    events = run(Attendance(), [(0.0, [("ali", 0.8)]), (0.3, [("ali", 0.8)]), (0.6, [("ali", 0.9)])])
    assert [(e.kind, e.name, e.t) for e in events] == [("check_in", "ali", 0.0)]
    assert events[0].similarity == 0.9


def test_one_stray_match_is_not_an_arrival():
    events = run(Attendance(), [(0.0, [("ali", 0.5)]), (5.0, [("ali", 0.5)]), (10.0, [("ali", 0.5)])])
    assert events == []


def test_a_person_checks_in_only_once_while_present():
    frames = [(i * 0.3, [("ali", 0.8)]) for i in range(30)]
    events = run(Attendance(), frames)
    assert [e.kind for e in events] == ["check_in"]


def test_not_seen_for_the_away_time_is_a_check_out_when_last_seen():
    attendance = Attendance(away_s=10.0)
    frames = [(i * 0.3, [("ali", 0.8)]) for i in range(10)]          # seen until 2.7 s
    frames += [(t, []) for t in (5.0, 12.0, 13.0)]
    events = run(attendance, frames)
    assert [e.kind for e in events] == ["check_in", "check_out"]
    assert [e.t for e in events] == pytest.approx([0.0, 2.7])


def test_coming_back_after_a_check_out_is_a_new_check_in():
    attendance = Attendance(away_s=5.0)
    frames = [(t, [("ali", 0.8)]) for t in (0.0, 0.3, 0.6)]
    frames += [(10.0, [])]
    frames += [(t, [("ali", 0.8)]) for t in (20.0, 20.3, 20.6)]
    events = run(attendance, frames)
    assert [(e.kind, e.t) for e in events] == [("check_in", 0.0), ("check_out", 0.6), ("check_in", 20.0)]


def test_the_end_of_a_run_checks_everyone_out():
    attendance = Attendance()
    run(attendance, [(t, [("ali", 0.8)]) for t in (0.0, 0.3, 0.6, 0.9)])
    assert [(e.kind, e.name, e.t) for e in attendance.close()] == [("check_out", "ali", 0.9)]


def test_an_unknown_face_is_logged_once_per_away_time():
    attendance = Attendance(away_s=10.0)
    frames = [(i * 0.3, [(None, 0.1)]) for i in range(50)]           # 15 s of a stranger
    events = run(attendance, frames)
    assert [(e.kind, e.name) for e in events] == [("unknown", "unknown")] * 2
    assert events[0].t == 0.0 and events[1].t > 10.0


def test_a_brief_unknown_face_is_not_logged():
    frames = [(i * 0.3, [(None, 0.1)]) for i in range(5)]            # 1.2 s, under 2 s
    assert run(Attendance(), frames) == []


def test_an_enrolled_person_walking_up_is_not_logged_as_unknown_first():
    """Far away they do not match yet; closer they check in. One arrival, no visitor."""
    frames = [(i * 0.3, [(None, 0.38)]) for i in range(6)]           # 0-1.5 s unmatched
    frames += [(1.8 + i * 0.3, [("ali", 0.45)]) for i in range(3)]   # then matched
    frames += [(2.7 + i * 0.3, [(None, 0.36)]) for i in range(4)]    # unmatched again, briefly
    events = run(Attendance(), frames)
    assert [(e.kind, e.name) for e in events] == [("check_in", "ali")]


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
