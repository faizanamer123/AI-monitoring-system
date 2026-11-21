"""Check-in / check-out logic and the face gallery, without the face models."""

import numpy as np
import pytest

from office.faces import Attendance, Gallery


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
    frames = [(i * 0.3, [(None, 0.1)]) for i in range(40)]           # 12 s of a stranger
    events = run(attendance, frames)
    assert [(e.kind, e.name) for e in events] == [("unknown", "unknown")] * 2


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
