"""
Does the dashboard's simulated sample say what the monitor would say?

The sample's labels (posture, activity, who is in conversation, sit down / stand up moments,
confirmation) are timed by hand in web/src/lib/sim/scene.ts. This runs the monitor's own rules
(office_monitor.Rules, the class every live run uses) over the sample's points, boxes and
objects, sampled at 10 frames a second over two passes of its story. It then compares, frame by
frame, the labels the sample shows with the rows Rules.now gives. The first pass warms the
trackers up; the second is compared. A disagreement within SLACK seconds of one of the sample's
own label changes is not counted: the two may be a frame or two apart at the edges.

    .venv/bin/python web/scripts/sample_rules.py          # from the repository root
    .venv/bin/python web/scripts/sample_rules.py --bake   # also write web/src/lib/sim/rows.data.ts

Exits with 1 when any person's label agrees less than MIN_AGREE of the time. After a rule change
in office/, that means the sample's label timings in scene.ts need working out again.

--bake also writes the rows the monitor's rules write during one pass of the story (the second),
each with the moment it is written, into web/src/lib/sim/rows.data.ts: the sample's log is then
exactly what the monitor would log for these frames, printed when it would print it.
"""

import json
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from office.objects import Thing  # noqa: E402
from office.perception import Person  # noqa: E402
from office_monitor import Rules  # noqa: E402

FPS = 10
SLACK = 1.5
MIN_AGREE = 0.98
FIELDS = ("posture", "activity", "with", "moment", "confirmed")

# the sample, exported by Node from the site's own TypeScript (no build needed)
EXPORT = """
const [{ simulatedLive }, { CYCLE }] = await Promise.all([import(%(live)s), import(%(scene)s)]);
const frames = [];
for (let i = 0; i < Math.round(2 * CYCLE * %(fps)d); i++) {
  const t = i / %(fps)d, s = simulatedLive(t);
  frames.push({ t, size: s.size, things: s.things, people: s.people.map((p) => ({ id: p.id,
    confirmed: p.confirmed, posture: p.posture, activity: p.activity, with: p.with,
    moment: p.moment, box: p.box, points: p.points })) });
}
process.stdout.write(JSON.stringify({ cycle: CYCLE, frames }));
"""


class Store:
    """Keeps every row the rules write, with the frame time it was written at."""

    def __init__(self):
        self.t = 0.0
        self.rows = []

    def write(self, events):
        self.rows += [(self.t, e) for e in events]


def export():
    web = ROOT / "web"
    code = EXPORT % {"live": json.dumps(str(web / "src/lib/live.ts")),
                     "scene": json.dumps(str(web / "src/lib/sim/scene.ts")), "fps": FPS}
    out = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "--input-type=module",
                          "-e", code], capture_output=True, text=True, check=True, cwd=web)
    return json.loads(out.stdout)


def replay(frames, store=None):
    """[(t, {id: sample row}, {id: monitor row})] for every frame."""
    width, height = frames[0]["size"] or (1280, 720)
    store = store if store is not None else Store()
    rules = Rules("sample", store, confirm_s=3.0, frame_size=(width, height))
    px = lambda b: (int(b[0] * width), int(b[1] * height), int(b[2] * width), int(b[3] * height))
    rows = []
    for f in frames:
        people = []
        for p in f["people"]:
            points = p["points"] or [[0, 0, 0]] * 17
            kp = np.array([[x * width, y * height, c] for x, y, c in points], dtype=float)
            people.append(Person(track_id=p["id"], box=px(p["box"]), score=0.9, keypoints=kp))
        things = [Thing(th["name"], px(th["box"]), 0.6, f["t"]) for th in f["things"]]
        store.t = f["t"]
        seen, _, _ = rules.step(f["t"], people, things)
        rows.append((f["t"], {p["id"]: p for p in f["people"]},
                     {r["id"]: r for r in rules.now(f["t"], seen)}))
    return rows


def compare(rows, start):
    changes, last = defaultdict(list), {}
    for t, sample, _ in rows:
        for i, p in sample.items():
            for k in FIELDS:
                v = json.dumps(sorted(p[k]) if k == "with" else p[k])
                if last.get((i, k)) not in (None, v):
                    changes[(i, k)].append(t)
                last[(i, k)] = v
    agree = defaultdict(lambda: [0, 0])
    spans = defaultdict(list)
    for t, sample, monitor in rows:
        if t < start:
            continue
        for i, p in sample.items():
            m = monitor.get(i)
            for k in FIELDS:
                if any(abs(t - c) <= SLACK for c in changes[(i, k)]):
                    continue
                want = sorted(p[k]) if k == "with" else p[k]
                got = None if m is None else (sorted(m[k]) if k == "with" else m[k])
                agree[(i, k)][0] += want == got
                agree[(i, k)][1] += 1
                if want != got:
                    s = spans[(i, k)]
                    if s and t - s[-1][1] < 1.5 / FPS and s[-1][2:] == [want, got]:
                        s[-1][1] = t
                    else:
                        s.append([t, t, want, got])
    return agree, spans


ROWS_FILE = ROOT / "web/src/lib/sim/rows.data.ts"
ROWS_HEAD = '''/**
 * The rows the monitor writes during one pass of the simulated story, generated by
 * web/scripts/sample_rules.py --bake from office_monitor.Rules run over the sample's own frames
 * (the second of two passes, so the trackers are warm). Do not edit by hand: change the story,
 * then bake again.
 *
 * at: seconds into the story when the row is written; start / end: the span it covers, in the
 * same seconds (negative when it began before this pass). kind and label are the monitor's own:
 * appeared / left (label: how), posture (sitting, standing, walking), activity (working,
 * using_phone, on_call), conversation (label "with P<n>"), change (enter, exit, sit down, stand up).
 */
export interface SampleRow { at: number; person: number; kind: string; label: string; start: number; end: number }

export const ROWS: SampleRow[] = '''


def bake(rows, cycle):
    out = [{"at": round(t - cycle, 2), "person": e.person, "kind": e.kind, "label": e.label,
            "start": round(e.start - cycle, 2), "end": round(e.end - cycle, 2)}
           for t, e in rows if cycle <= t < 2 * cycle]
    out.sort(key=lambda r: (r["at"], r["person"], r["kind"]))
    body = ",\n".join("  " + json.dumps(r, separators=(", ", ": ")) for r in out)
    ROWS_FILE.write_text(ROWS_HEAD + "[\n" + body + "\n];\n", encoding="utf-8")
    return len(out)


def main():
    data = export()
    store = Store()
    agree, spans = compare(replay(data["frames"], store), start=data["cycle"])
    if "--bake" in sys.argv:
        print(f"baked {bake(store.rows, data['cycle'])} rows into {ROWS_FILE.relative_to(ROOT)}")
    worst = 1.0
    print(f"the sample against office_monitor.Rules: {FPS} fps, second pass of {data['cycle']} s, "
          f"{SLACK} s slack around each label change")
    for (i, k), (ok, n) in sorted(agree.items()):
        share = ok / n if n else 1.0
        worst = min(worst, share)
        print(f"  P{i:<2} {k:<10} {share * 100:5.1f}% agree ({n} frames)")
    for (i, k), s in sorted(spans.items()):
        for t0, t1, want, got in s:
            print(f"  P{i:<2} {k:<10} {t0:6.1f}-{t1:6.1f} s  sample: {want}  monitor: {got}")
    print("PASS" if worst >= MIN_AGREE else f"FAIL: lowest agreement {worst * 100:.1f}%, needs {MIN_AGREE * 100:.0f}%")
    return 0 if worst >= MIN_AGREE else 1


if __name__ == "__main__":
    sys.exit(main())
