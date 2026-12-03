"""
What the monitor sees right now, for the dashboard's live view.

    <out>/live/<source>.json        rewritten a few times a second while a source runs

The event log only gets a row when a stretch closes ("P3 sat from 09:02 to 09:40"), so a
dashboard that reads the log alone is always one stretch behind. This file is the present
tense: who is in view this moment, their posture and activity and for how long, who is in
conversation with whom, the objects the activity rules are using, and the body points the
posture was read from.

PRIVACY. Positions and labels only, never a frame: the same rule as the event log. Boxes
and points are fractions of the frame, rounded, so the file says where a body is, not what
it looks like. It holds one moment and is overwritten; nothing accumulates. When a source
ends the file says "stopped" and lists nobody.

One file per source, so two monitors writing to the same --out folder (two cameras) do not
overwrite each other. serve_dashboard.py's /api/live reads them all.
"""

import json
import os
import re
import time
from collections import deque
from pathlib import Path

EVERY_S = 0.25          # at most four writes a second
FPS_FRAMES = 30         # processing speed is measured over this many frames
VERSION = 1


def _safe(name):
    return re.sub(r"[^A-Za-z0-9._-]+", "_", str(name)).strip("._") or "source"


def _box(box, width, height):
    x1, y1, x2, y2 = box
    return [round(x1 / width, 4), round(y1 / height, 4), round(x2 / width, 4), round(y2 / height, 4)]


def _points(keypoints, width, height):
    return [[round(float(x) / width, 4), round(float(y) / height, 4), round(float(c), 2)]
            for x, y, c in keypoints]


class LiveState:
    """Call tick() once per processed frame; when it says a write is due, pass the frame's
    people to write(). stop() at the end of the source, whatever ended it."""

    def __init__(self, out_dir, source, session, camera, every_s=EVERY_S, clock=time.time,
                 duration=None):
        """duration: a video's length in seconds (None for a camera), so a reader can show
        how far into the video the monitor is."""
        self.path = Path(out_dir) / "live" / f"{_safe(source)}.json"
        self.source, self.session, self.camera = str(source), session, bool(camera)
        self.duration = round(float(duration), 2) if duration else None
        self.every_s = every_s
        self.clock = clock
        self.last_write = None
        self.started = clock()
        self.ticks = deque(maxlen=FPS_FRAMES)
        self.failed = False

    def tick(self):
        """Count a processed frame. True when the file is due a rewrite."""
        now = self.clock()
        self.ticks.append(now)
        return self.last_write is None or now - self.last_write >= self.every_s

    def fps(self):
        if len(self.ticks) < 2 or self.ticks[-1] <= self.ticks[0]:
            return None
        return round((len(self.ticks) - 1) / (self.ticks[-1] - self.ticks[0]), 1)

    def write(self, t, people, frame_size, groups=(), things=()):
        """people: Rules.now()'s rows, with "box" and "points" in frame pixels."""
        width, height = (max(int(v), 1) for v in frame_size)
        rows = []
        for person in people:
            row = {k: v for k, v in person.items() if k not in ("box", "points")}
            row["box"] = _box(person["box"], width, height)
            if person.get("points") is not None:
                row["points"] = _points(person["points"], width, height)
            rows.append(row)
        self._save({
            "state": "running", "t": round(float(t), 2), "fps": self.fps(), "size": [width, height],
            "people": rows, "groups": [list(g) for g in groups],
            "things": [{"name": th.name, "box": _box(th.box, width, height)} for th in things],
        })

    def stop(self, t=None):
        self._save({"state": "stopped", "t": None if t is None else round(float(t), 2),
                    "fps": None, "size": None, "people": [], "groups": [], "things": []})

    def _save(self, body):
        now = self.clock()
        payload = {"v": VERSION, "source": self.source, "session": self.session,
                   "camera": self.camera, "duration": self.duration,
                   "started": round(self.started, 2), "updated": round(now, 3), **body}
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            # write then rename: a reader never sees half a file
            tmp = self.path.with_name(self.path.name + ".tmp")
            tmp.write_text(json.dumps(payload, separators=(",", ":")))
            os.replace(tmp, self.path)
            self.last_write = now
        except OSError as err:
            # the live view is a convenience; it must never stop the monitor
            if not self.failed:
                print(f"live view: could not write {self.path}: {err}", flush=True)
                self.failed = True
