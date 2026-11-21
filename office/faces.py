"""
Who is at the door: face detection, face fingerprints, and a check-in / check-out log.

    FaceFinder    SCRFD (InsightFace's det_500m): face boxes + 5 landmarks (eyes, nose, mouth)
    FaceEmbedder  ArcFace (InsightFace's w600k_mbf): a 512-number fingerprint per aligned face
    Gallery       enrolled people's fingerprints; a face matches the most similar person
    Attendance    turns per-frame matches into check_in / check_out / unknown events

The InsightFace models are plain ONNX files run with onnxruntime. The insightface pip
package itself only ships as source on Windows and needs a C++ compiler, so the few
lines it would provide (SCRFD decoding, face alignment) are written out here.

Faces must be large enough to recognise: a door camera at head height, facing people as
they come in. A high corner room camera sees faces too small and from above.
"""

import io
import urllib.request
import zipfile
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

MODEL_DIR = Path(__file__).resolve().parent.parent / "models" / "face"
MODEL_URL = "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_s.zip"
DETECTOR, EMBEDDER = "det_500m.onnx", "w600k_mbf.onnx"

# Where ArcFace expects the eyes, nose tip and mouth corners in its 112x112 input.
ARCFACE_POINTS = np.array([[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366],
                           [41.5493, 92.3655], [70.7299, 92.2041]], np.float32)

MATCH = 0.40        # cosine similarity needed to call a face an enrolled person
MIN_FACE = 40       # px: a narrower face gives an unreliable fingerprint and is skipped


def ensure_models(folder=MODEL_DIR):
    """Download InsightFace's buffalo_s pack on first use, keeping only the two models used."""
    folder = Path(folder)
    if all((folder / name).is_file() for name in (DETECTOR, EMBEDDER)):
        return folder
    folder.mkdir(parents=True, exist_ok=True)
    print(f"downloading face models from {MODEL_URL}", flush=True)
    with urllib.request.urlopen(MODEL_URL, timeout=300) as response:
        pack = zipfile.ZipFile(io.BytesIO(response.read()))
    for name in (DETECTOR, EMBEDDER):
        member = next(m for m in pack.namelist() if m.endswith(name))
        (folder / name).write_bytes(pack.read(member))
    return folder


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

    @property
    def width(self):
        return self.box[2] - self.box[0]


class FaceFinder:
    """SCRFD: three strides, two anchors per location, boxes and landmarks as distances."""

    STRIDES = (8, 16, 32)

    def __init__(self, folder=None, size=640, threshold=0.5, nms=0.4):
        self.session = _session(ensure_models(folder or MODEL_DIR) / DETECTOR)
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
    def __init__(self, folder=None):
        self.session = _session(ensure_models(folder or MODEL_DIR) / EMBEDDER)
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
class _Seen:
    times: deque = field(default_factory=deque)
    present: bool = False
    last: float = 0.0
    best: float = 0.0


class Attendance:
    """Per-frame matches -> events.

    A person checks in once their face has matched in `confirm` frames within `window_s`
    -- one stray match is not an arrival. With a single camera, check-out is inferred:
    someone checked in and not seen for `away_s` checked out when last seen. An unknown
    face that holds for the same `confirm` frames is logged at most once per `away_s`.
    """

    def __init__(self, confirm=3, window_s=1.5, away_s=60.0):
        self.confirm, self.window_s, self.away_s = confirm, window_s, away_s
        self.seen = {}
        self.unknown = _Seen()
        self.last_unknown = -np.inf

    def _count(self, seen, t):
        seen.times.append(t)
        while seen.times and t - seen.times[0] > self.window_s:
            seen.times.popleft()
        return len(seen.times) >= self.confirm

    def update(self, t, matches):
        """matches: (name or None, similarity) per face in this frame. Returns new events."""
        events = []
        for name, sim in matches:
            if name is None:
                if self._count(self.unknown, t) and t - self.last_unknown > self.away_s:
                    self.last_unknown = t
                    events.append(Event(t, "unknown", "unknown", sim))
                continue
            seen = self.seen.setdefault(name, _Seen())
            seen.best = max(seen.best, sim)
            if seen.present:
                seen.last = t
            elif self._count(seen, t):
                seen.present, seen.last = True, t
                events.append(Event(seen.times[0], name, "check_in", seen.best))
        for name, seen in self.seen.items():
            if seen.present and t - seen.last > self.away_s:
                seen.present, seen.best = False, 0.0
                seen.times.clear()
                events.append(Event(seen.last, name, "check_out"))
        return events

    def close(self):
        """End of the run: everyone still in checks out when last seen."""
        events = [Event(s.last, n, "check_out") for n, s in self.seen.items() if s.present]
        for seen in self.seen.values():
            seen.present = False
        return events
