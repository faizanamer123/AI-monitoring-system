"""
How well does the tracker keep one id per person? Measured against MEVA's person boxes.

    python evaluate_tracking.py TRACKS_DIR LABEL_DIR

For every labelled person, at every processed frame where they have a box, find the
system's person with the best overlap (IoU >= 0.5), after duplicate removal and track
stitching exactly as the live rules do. Reported:

    coverage        share of all labelled person time with a matching system id, including
                    people who were never matched at all
    ids per person  how many different ids a matched person was given (1 is perfect)
    switches/min    how often the matched id changed, per minute of coverage

Every timeline, and the skeleton model's 3 s of history, depends on a person keeping
one id, so these are the numbers a better tracker has to improve.
"""

import argparse
import re
from collections import defaultdict
from pathlib import Path

import numpy as np

from train_skeleton import FPS, iou, load_people, read_geom

TYPE = re.compile(r"cset3'?:\s*\{\s*'?([a-z_]+)'?")
ID1 = re.compile(r"id1'?:\s*(\d+)")


def people_ids(types_path):
    """Actor ids labelled as people (MEVA also boxes vehicles and objects)."""
    out = set()
    for line in Path(types_path).read_text(errors="replace").splitlines():
        kind, actor = TYPE.search(line), ID1.search(line)
        if kind and actor and kind[1] == "person":
            out.add(int(actor[1]))
    return out


def clip_tracking(track_path, label_dir):
    clip = track_path.name.removesuffix(".r13.npz")
    geom_path, types_path = Path(label_dir) / f"{clip}.geom.yml", Path(label_dir) / f"{clip}.types.yml"
    if not geom_path.is_file() or not types_path.is_file():
        return None
    people = load_people(track_path)
    at_time = defaultdict(list)
    for track, (times, boxes, _) in people.items():
        for t, box in zip(times, boxes):
            at_time[round(float(t), 3)].append((track, box))
    times = sorted(at_time)
    if not times:
        times = []
    persons = people_ids(types_path)
    results = []
    for actor, (frames, boxes) in read_geom(geom_path).items():
        if actor not in persons:
            continue
        by_frame = dict(zip(frames.tolist(), boxes))
        labelled = matched = switches = 0
        ids, last = set(), None
        for t in times:
            box = by_frame.get(int(round(t * FPS)))
            if box is None:
                continue
            labelled += 1
            best, best_iou = None, 0.5
            for track, track_box in at_time[t]:
                overlap = iou(box, track_box)
                if overlap >= best_iou:
                    best, best_iou = track, overlap
            if best is None:
                continue
            matched += 1
            ids.add(best)
            if last is not None and best != last:
                switches += 1
            last = best
        if labelled >= 15:        # at least about a second of labelled presence
            step = np.median(np.diff(times)) if len(times) > 1 else 1 / 15
            results.append((labelled, matched, len(ids), switches, matched * step / 60))
    return clip.rsplit(".", 1)[1], results


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("tracks")
    parser.add_argument("labels")
    args = parser.parse_args()

    by_camera = defaultdict(list)
    for path in sorted(Path(args.tracks).glob("*.npz")):
        found = clip_tracking(path, args.labels)
        if found:
            by_camera[found[0]] += found[1]
    print(f"{'camera':<8} {'people':>6} {'matched':>8} {'coverage':>9} {'ids/person':>11} {'switches/min':>13}")
    for camera, rows in sorted(by_camera.items()) + [("ALL", sum(by_camera.values(), []))]:
        found = [r for r in rows if r[1] > 0]
        labelled, matched = sum(r[0] for r in rows), sum(r[1] for r in rows)
        minutes = sum(r[4] for r in rows)
        print(f"{camera:<8} {len(rows):>6} {len(found):>8} {matched / max(labelled, 1):>9.1%} "
              f"{np.mean([r[2] for r in found] or [0]):>11.2f} "
              f"{sum(r[3] for r in rows) / max(minutes, 1e-9):>13.2f}")


if __name__ == "__main__":
    main()
