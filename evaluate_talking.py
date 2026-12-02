"""
Score "in conversation" on MEVA, person by person, about five times a second.

    python evaluate_talking.py TRACKS_DIR LABEL_DIR

MEVA names the people in each person_talks_to_person activity and boxes them, so unlike
evaluate_meva.py this asks whether the RIGHT person was in conversation. For every
sampled moment:

    found          a labelled talker the monitor had in conversation
    missed         a labelled talker it did not, including ones it never detected
    false          someone it had in conversation whom MEVA labels as not talking
    unlabelled     someone it had in conversation who matches no labelled person; counted
                   as false, though MEVA does not box everybody

"Everyone" is the precision of calling every detected labelled person in conversation:
the bar the rule has to beat. 95% ranges resample clips.
"""

import argparse
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import yaml

from evaluate_tracking import people_ids
from office.cache import read_tracks
from office_monitor import Rules
from train_skeleton import FPS, iou, read_geom

KEYS = ("found", "missed", "undetected", "false", "unlabelled", "labelled", "talking")


class NoStore:
    def write(self, events):
        pass


def talk_spans(path):
    """[(actor, first frame, last frame)] of person_talks_to_person."""
    out = []
    for line in Path(path).read_text(errors="replace").splitlines():
        if "person_talks_to_person" in line and "meta:" not in line:
            for actor in yaml.safe_load(line.strip())[0]["act"]["actors"]:
                out += [(int(actor["id1"]), *map(int, s["tsr0"])) for s in actor["timespan"]]
    return out


def score_clip(job):
    path, labels = job
    clip = path.name.removesuffix(".r13.npz")
    spans = talk_spans(labels / f"{clip}.activities.yml")
    persons = people_ids(labels / f"{clip}.types.yml")
    boxes = {a: dict(zip(f.tolist(), b)) for a, (f, b) in read_geom(labels / f"{clip}.geom.yml").items()
             if a in persons}
    rules, counts, last = Rules(clip, NoStore(), 3.0, 5.0), dict.fromkeys(KEYS, 0), -1.0
    for t, raw, things in read_tracks(path):
        people, _, _ = rules.step(t, raw, things)
        if t - last < 0.19:
            continue
        last, frame = t, int(round(t * FPS))
        on = set(rules.partners()) & {p.track_id for p in people}
        known, talkers = set(), set()
        for actor, by_frame in boxes.items():
            if frame not in by_frame:
                continue
            best, overlap = None, 0.3
            for p in people:
                v = iou(by_frame[frame], p.box)
                if v > overlap:
                    best, overlap = p.track_id, v
            talking = any(a == actor and s <= frame <= e for a, s, e in spans)
            if best is not None:
                known.add(best)
                counts["labelled"] += 1
                counts["talking"] += talking
                if talking:
                    talkers.add(best)
            if talking and best not in on:
                counts["missed"] += 1
                counts["undetected"] += best is None
        counts["found"] += len(on & talkers)
        counts["false"] += len(on & known - talkers)
        counts["unlabelled"] += len(on - known)
    return clip, counts


def scores(clips):
    c = {k: sum(x[k] for x in clips) for k in KEYS}
    ratio = lambda a, b: a / b if b else 0.0
    p = ratio(c["found"], c["found"] + c["false"] + c["unlabelled"])
    r = ratio(c["found"], c["found"] + c["missed"])
    return {"precision": p, "recall": r, "F1": ratio(2 * p * r, p + r),
            "precision, labelled people": ratio(c["found"], c["found"] + c["false"]),
            "everyone": ratio(c["talking"], c["labelled"]),
            "recall, detected talkers": ratio(c["found"], c["found"] + c["missed"] - c["undetected"])}, c


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tracks", type=Path)
    parser.add_argument("labels", type=Path)
    args = parser.parse_args()
    jobs = [(p, args.labels) for p in sorted(args.tracks.glob("*.npz"))]
    with Pool(4) as pool:
        results = pool.map(score_clip, jobs, chunksize=1)
    rng = np.random.default_rng(0)
    for camera in ("ALL", *sorted({clip.rsplit(".", 1)[1] for clip, _ in results})):
        clips = [c for clip, c in results if camera in ("ALL", clip.rsplit(".", 1)[1])]
        best, counts = scores(clips)
        samples = [scores([clips[i] for i in rng.integers(len(clips), size=len(clips))])[0]
                   for _ in range(1000)]
        print(f"{camera}: {len(clips)} clips  {counts}")
        for key, value in best.items():
            low, high = np.percentile([s[key] for s in samples], [2.5, 97.5])
            print(f"  {key:<28} {value:.3f} ({low:.3f}-{high:.3f})")


if __name__ == "__main__":
    main()
