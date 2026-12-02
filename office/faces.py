"""
Who is at the door: face detection, face fingerprints, and a check-in / check-out log.

    FaceFinder    SCRFD: face boxes + 5 landmarks (eyes, nose, mouth)
    FaceEmbedder  ArcFace: a 512-number fingerprint per aligned face
    Gallery       enrolled people's fingerprints; a face matches the most similar person
    FaceTracks    follows each face from frame to frame and settles who it is
    Attendance    turns settled tracks into check_in / check_out / unknown events

The InsightFace models are plain ONNX files run with onnxruntime. The insightface pip
package itself only ships as source on Windows and needs a C++ compiler, so the few
lines it would provide (SCRFD decoding, face alignment) are written out here.

Faces must be large enough to recognise: a door camera at head height, facing people as
they come in. A high corner room camera sees faces too small and from above.
"""

import io
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

MODEL_DIR = Path(__file__).resolve().parent.parent / "models" / "face"
MODEL_URL = "https://github.com/deepinsight/insightface/releases/download/v0.7/{pack}.zip"
# InsightFace model packs: (face finder, fingerprint model). buffalo_s is small and fast
# (2 + 13 MB); buffalo_l is larger (16 + 166 MB) and holds up better to turned faces and
# poor light. Fingerprints from one pack cannot be compared with the other's.
PACKS = {"buffalo_s": ("det_500m.onnx", "w600k_mbf.onnx"),
         "buffalo_l": ("det_10g.onnx", "w600k_r50.onnx")}
DEFAULT_PACK = "buffalo_l"   # see the comparison in commit history: far better on door videos

# Where ArcFace expects the eyes, nose tip and mouth corners in its 112x112 input.
ARCFACE_POINTS = np.array([[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366],
                           [41.5493, 92.3655], [70.7299, 92.2041]], np.float32)

MATCH = 0.40        # cosine similarity needed to call a face an enrolled person
# px: a narrower face gives an unreliable fingerprint and is skipped. 40 was a guess; on a
# full-quality door video with buffalo_l, a friend's 24-32 px face scored up to 0.52
# against his photos while 141 other faces scored at most 0.17 against anyone enrolled.
MIN_FACE = 24


def ensure_models(pack=DEFAULT_PACK, root=MODEL_DIR):
    """The pack's two model files, downloaded on first use (the other models are not kept)."""
    folder = Path(root) / pack
    paths = [folder / name for name in PACKS[pack]]
    if all(p.is_file() for p in paths):
        return paths
    folder.mkdir(parents=True, exist_ok=True)
    url = MODEL_URL.format(pack=pack)
    print(f"downloading face models from {url}", flush=True)
    with urllib.request.urlopen(url, timeout=600) as response:
        archive = zipfile.ZipFile(io.BytesIO(response.read()))
    for path in paths:
        member = next(m for m in archive.namelist() if m.endswith(path.name))
        path.write_bytes(archive.read(member))
    return paths


def _session(path):
    import onnxruntime
    options = onnxruntime.SessionOptions()
    options.log_severity_level = 3      # the embedder declares batch 1 but takes any batch
    return onnxruntime.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])


@dataclass
class Face:
    box: tuple              # x1, y1, x2, y2 in full-frame pixels
    score: float
    points: np.ndarray      # (5, 2): eyes, nose tip, mouth corners
    embedding: np.ndarray = None
    name: str = None        # enrolled person, or None when unknown
    similarity: float = 0.0
    track: "Track" = None   # set by FaceTracks.assign

    @property
    def width(self):
        return self.box[2] - self.box[0]


class FaceFinder:
    """SCRFD: three strides, two anchors per location, boxes and landmarks as distances."""

    STRIDES = (8, 16, 32)

    def __init__(self, pack=DEFAULT_PACK, size=640, threshold=0.5, nms=0.4):
        self.session = _session(ensure_models(pack)[0])
        self.input = self.session.get_inputs()[0].name
        self.size, self.threshold, self.nms = size, threshold, nms
        self.centres = {}

    def _anchor_centres(self, stride):
        if stride not in self.centres:
            n = self.size // stride
            grid = np.stack(np.mgrid[:n, :n][::-1], axis=-1).astype(np.float32) * stride
            self.centres[stride] = np.repeat(grid.reshape(-1, 2), 2, axis=0)
        return self.centres[stride]

    def find(self, image):
        h, w = image.shape[:2]
        scale = self.size / max(h, w)
        canvas = np.zeros((self.size, self.size, 3), np.uint8)
        canvas[:round(h * scale), :round(w * scale)] = cv2.resize(image, (round(w * scale), round(h * scale)))
        blob = cv2.dnn.blobFromImage(canvas, 1 / 128, (self.size, self.size), (127.5, 127.5, 127.5),
                                     swapRB=True)
        outputs = self.session.run(None, {self.input: blob})
        boxes, scores, points = [], [], []
        for i, stride in enumerate(self.STRIDES):
            score = outputs[i][:, 0]
            keep = score >= self.threshold
            if not keep.any():
                continue
            centres = self._anchor_centres(stride)[keep]
            d = outputs[i + 3][keep] * stride
            boxes.append(np.hstack([centres - d[:, :2], centres + d[:, 2:]]))
            k = (outputs[i + 6][keep] * stride).reshape(-1, 5, 2)
            points.append(centres[:, None, :] + k)
            scores.append(score[keep])
        if not boxes:
            return []
        boxes, scores, points = np.vstack(boxes) / scale, np.concatenate(scores), np.vstack(points) / scale
        xywh = np.hstack([boxes[:, :2], boxes[:, 2:] - boxes[:, :2]])
        keep = cv2.dnn.NMSBoxes(xywh.tolist(), scores.tolist(), self.threshold, self.nms)
        return [Face(tuple(int(v) for v in boxes[i]), float(scores[i]), points[i].astype(np.float32))
                for i in np.array(keep).reshape(-1)]


def align(image, points, size=112):
    """Rotate, scale and shift the face so its landmarks sit where ArcFace expects them."""
    matrix, _ = cv2.estimateAffinePartial2D(points, ARCFACE_POINTS, method=cv2.LMEDS)
    return cv2.warpAffine(image, matrix, (size, size), borderValue=0)


class FaceEmbedder:
    def __init__(self, pack=DEFAULT_PACK):
        self.session = _session(ensure_models(pack)[1])
        self.input = self.session.get_inputs()[0].name

    def embed(self, image, faces):
        """Fill in each face's unit-length fingerprint (faces narrower than MIN_FACE are skipped)."""
        usable = [f for f in faces if f.width >= MIN_FACE]
        if not usable:
            return faces
        crops = [align(image, f.points) for f in usable]
        blob = cv2.dnn.blobFromImages(crops, 1 / 127.5, (112, 112), (127.5, 127.5, 127.5), swapRB=True)
        vectors = self.session.run(None, {self.input: blob})[0]
        vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
        for face, vector in zip(usable, vectors):
            face.embedding = vector
        return faces


class Gallery:
    """Enrolled people: name -> several fingerprints. Saved as one .npz outside the repo."""

    def __init__(self, path):
        self.path = Path(path)
        self.people = {}
        if self.path.is_file():
            with np.load(self.path) as data:
                self.people = {name: data[name] for name in data.files}

    def add(self, name, vectors):
        vectors = np.asarray(vectors, np.float32).reshape(-1, 512)
        old = self.people.get(name, np.zeros((0, 512), np.float32))
        self.people[name] = np.vstack([old, vectors])

    def remove(self, name):
        return self.people.pop(name, None) is not None

    def save(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        np.savez(self.path, **self.people)

    def match(self, vector, threshold=MATCH):
        """(name, similarity) of the closest enrolled person, name None below the threshold."""
        best, best_sim = None, -1.0
        for name, vectors in self.people.items():
            sim = float((vectors @ vector).max())
            if sim > best_sim:
                best, best_sim = name, sim
        return (best if best_sim >= threshold else None), best_sim


@dataclass
class Event:
    t: float
    name: str               # enrolled name, or "unknown"
    kind: str               # check_in / check_out / unknown
    similarity: float = 0.0


@dataclass
class Track:
    """One face followed from frame to frame, and who it has matched so far."""
    id: int
    box: tuple
    start: float
    last: float
    checks: int = 0                 # times fingerprinted
    checked: float = -np.inf        # when last fingerprinted
    matches: dict = field(default_factory=dict)     # name -> [(t, similarity)]
    best: float = -1.0              # best similarity to anyone, matched or not
    name: str = None                # settled identity
    unknown: bool = False           # settled as nobody enrolled
    logged: bool = False            # unknown entry written
    fails: int = 0                  # rechecks in a row that did not look like `name`
    latest: float = -1.0            # similarity at the last check

    @property
    def width(self):
        return self.box[2] - self.box[0]


class FaceTracks:
    """Link each frame's faces to the faces of earlier frames, and settle who each one is.

    A face joins the nearest live track whose last box is within `reach` face widths and of
    similar size; otherwise it starts a track. A track ends after `max_gap_s` unseen.

    Identity is decided per track, not per frame, so a head turning for a moment cannot
    become a stranger: the track is named once a person has matched `confirm` times and at
    least twice as often as anyone else. It is settled as unknown after `unknown_s` with
    `confirm` fingerprints and at most one stray match. A named track is fingerprinted
    again only every `recheck_s`, which saves most of the slow ArcFace work.

    A track can jump to someone else when people pass each other. On a door video one
    moved from a friend to a stranger, whose face then scored 0.03-0.12, and kept the
    name. So a name is dropped after `release` rechecks in a row that match someone else
    or score under `unlike` (a turned head scores low too, but not for that long), and
    only one face in view can hold a name.
    """

    def __init__(self, confirm=3, unknown_s=2.0, max_gap_s=1.0, recheck_s=1.0, reach=1.5,
                 release=3, unlike=0.25):
        self.release, self.unlike = release, unlike
        self.confirm, self.unknown_s, self.max_gap_s = confirm, unknown_s, max_gap_s
        self.recheck_s, self.reach = recheck_s, reach
        self.tracks, self.next_id = [], 1

    def assign(self, t, faces):
        """Set face.track for every face; returns the tracks seen in this frame."""
        self.tracks = [tr for tr in self.tracks if t - tr.last <= self.max_gap_s]
        pairs = []
        for i, face in enumerate(faces):
            fc = np.array(face.box, float).reshape(2, 2).mean(axis=0)
            for j, tr in enumerate(self.tracks):
                tc = np.array(tr.box, float).reshape(2, 2).mean(axis=0)
                size = max(face.width, tr.width, 1)
                ratio = face.width / max(tr.width, 1)
                distance = np.linalg.norm(fc - tc) / size
                if distance <= self.reach and 0.5 <= ratio <= 2.0:
                    pairs.append((distance, i, j))
        used_faces, used_tracks = set(), set()
        for _, i, j in sorted(pairs):
            if i in used_faces or j in used_tracks:
                continue
            used_faces.add(i)
            used_tracks.add(j)
            faces[i].track = self.tracks[j]
        for i, face in enumerate(faces):
            if i not in used_faces:
                face.track = Track(self.next_id, face.box, t, t)
                self.next_id += 1
                self.tracks.append(face.track)
        for face in faces:
            face.track.box, face.track.last = face.box, t
        return [face.track for face in faces]

    def needs_check(self, track, t):
        return track.name is None or t - track.checked >= self.recheck_s

    def record(self, track, t, name, similarity):
        """One fingerprint of this track: the closest enrolled name, or None below the limit."""
        track.checks += 1
        track.checked = t
        track.best = max(track.best, similarity)
        track.latest = similarity
        if track.name is not None and name != track.name:
            # between `unlike` and the match limit proves nothing either way
            track.fails += name is not None or similarity < self.unlike
            if track.fails >= self.release:
                self._release(track, t)
        else:
            track.fails = 0
        if name is not None:
            track.matches.setdefault(name, []).append((t, similarity))
        if track.name is None:
            counts = sorted(((len(v), n) for n, v in track.matches.items()), reverse=True)
            if counts and counts[0][0] >= self.confirm and (
                    len(counts) == 1 or counts[0][0] >= 2 * counts[1][0]):
                self._name(track, counts[0][1], t)
            elif (not track.unknown and t - track.start >= self.unknown_s
                  and track.checks >= self.confirm and sum(c for c, _ in counts) <= 1):
                track.unknown = True

    def _name(self, track, name, t):
        """Give the name, unless another face in view holds it on better evidence."""
        for other in self.tracks:
            if other is not track and other.name == name and other.last == t:
                if not other.fails and other.latest >= track.latest:
                    return
                self._release(other, t)
        track.name, track.unknown, track.fails = name, False, 0

    @staticmethod
    def _release(track, t):
        """Forget who this was; the face now starts again as nobody in particular."""
        track.name, track.fails, track.checks = None, 0, 0
        track.matches, track.start, track.best = {}, t, track.latest
        track.unknown = track.logged = False


@dataclass
class _Seen:
    present: bool = False
    last: float = 0.0


class Attendance:
    """Settled face tracks -> check_in / check_out / unknown events.

    A named track checks its person in (timed at their first match in that track) and keeps
    them present for every frame it is followed, matched or not. With a single camera,
    check-out is inferred: someone not seen for `away_s` checked out when last seen. Each
    track settled as unknown is logged once, timed at when that face appeared.
    """

    def __init__(self, away_s=60.0):
        self.away_s = away_s
        self.seen = {}

    def update(self, t, tracks):
        events = []
        for track in tracks:
            if track.name is not None:
                seen = self.seen.setdefault(track.name, _Seen())
                if not seen.present:
                    first, _ = track.matches[track.name][0]
                    best = max(s for _, s in track.matches[track.name])
                    seen.present = True
                    events.append(Event(first, track.name, "check_in", best))
                seen.last = t
            elif track.unknown and not track.logged:
                track.logged = True
                events.append(Event(track.start, "unknown", "unknown", track.best))
        for name, seen in self.seen.items():
            if seen.present and t - seen.last > self.away_s:
                seen.present = False
                events.append(Event(seen.last, name, "check_out"))
        return events

    def close(self):
        """End of the run: everyone still in checks out when last seen."""
        events = [Event(s.last, n, "check_out") for n, s in self.seen.items() if s.present]
        for seen in self.seen.values():
            seen.present = False
        return events