#!/usr/bin/env python3
"""
Motion clips for the simulated live view (web/src/lib/sim/), converted from the CMU Graphics Lab
Motion Capture Database (http://mocap.cs.cmu.edu), in its original ASF/AMC form.

    The data used in this project was obtained from mocap.cs.cmu.edu.
    The database was created with funding from NSF EIA-0196217.

CMU's terms (home page and FAQ, read 2026-12-04): "free for all uses", "may be copied, modified,
or redistributed without permission", "you may not resell this data directly, even in converted
form". The tracks written here are a converted form shown inside the site; they are not sold.

What it does, offline, with numpy and the standard library only:
  1. reads each trial's skeleton (<subject>.asf) and motion (<subject>_<trial>.amc) from a cache
     folder, and downloads the ones that are missing there, one file at a time (CMU asks people
     not to crawl the site, so nothing else is fetched);
  2. forward kinematics in CMU's own convention: per bone C = Rz Ry Rx of its ASF axis, motion
     M = Rz Ry Rx of its AMC dof values, G = G_parent C M C^-1, end = start + length G direction,
     in ASF units times 0.0254 / 0.45 = 0.056444 m;
  3. COCO-17 body points from the bones (a shoulder is where the humerus starts, an elbow where the
     radius starts, a wrist where the wrist bone starts, a hip where the femur starts, and so on);
     the five face points from the head bone's frame, with its forward lean taken out (CMU heads
     are pitched 14-24 degrees down at rest), on a floor estimated from the lowest toe points;
  4. a triangular low-pass filter, then 15 frames a second (the monitor's own skeleton rate);
  5. cuts the segments the scene uses and expresses each in the person's own frame (left, up,
     forward), scaled to a body height of 1; the walk becomes one cycle in the frame of a root
     moving at the clip's own speed, with its stride length and the stance phase of each foot;
  6. quantises to integers, codes them as second differences in a printable alphabet (small
     values cost one character, so gzip sees a short, skewed alphabet), and writes
     web/src/lib/sim/clips.data.ts.

Usage (from the repository root):
    .venv/bin/python -I web/scripts/mocap_clips.py --cache <folder> [--out web/src/lib/sim/clips.data.ts]
    .venv/bin/python -I web/scripts/mocap_clips.py --cache <folder> --inspect 18_08   # look at a trial
"""
from __future__ import annotations

import argparse
import gzip
import math
import sys
import urllib.request
from datetime import date
from pathlib import Path

import numpy as np

BASE_URL = 'http://mocap.cs.cmu.edu/subjects'
OUT_FPS = 15
#: units per body height in the shipped integers (1/400 of a 1.75 m person is 4.4 mm)
Q = 400
#: CMU heads lean forward at rest: the head frame's forward axis is raised by this much
HEAD_PITCH_FIX = 17.0

# COCO-17 order. Eyes are not shipped: the runtime puts them between the nose and the ears.
COCO = ['nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear', 'left_shoulder', 'right_shoulder',
        'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist', 'left_hip', 'right_hip',
        'left_knee', 'right_knee', 'left_ankle', 'right_ankle']
#: the 15 points shipped per frame, as COCO indices
SHIPPED = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
#: left/right pairs among the shipped points (positions in SHIPPED), for mirroring
MIRROR = {1: 2, 2: 1, 3: 4, 4: 3, 5: 6, 6: 5, 7: 8, 8: 7, 9: 10, 10: 9, 11: 12, 12: 11, 13: 14, 14: 13}

#: trials and their capture rates (from CMU's motion index; AMC files carry no rate)
FPS = {'16': 120, '18': 120, '19': 120, '113': 120, '143': 120, '82': 120, '79': 60, '80': 60}


# ------------------------------------------------------------------ reading

def fetch(cache: Path, name: str) -> Path:
    """A file from the cache, downloaded into it first if missing (one request, no crawling)."""
    path = cache / name
    if path.exists() and path.stat().st_size > 0:
        return path
    subject = name.split('_')[0].split('.')[0]
    url = f'{BASE_URL}/{subject}/{name}'
    print(f'  downloading {url}', file=sys.stderr)
    with urllib.request.urlopen(url, timeout=120) as r:  # noqa: S310 (fixed http URL by design)
        data = r.read()
    path.write_bytes(data)
    return path


class Skeleton:
    """An ASF skeleton: bones (direction, length, axis, dof) and the hierarchy below the root."""

    def __init__(self, path: Path):
        self.bones: dict[str, dict] = {}
        self.children: dict[str, list[str]] = {}
        self.unit = 0.45
        self.root_orient = np.zeros(3)
        section, cur = None, None
        for raw in path.read_text(encoding='ascii', errors='replace').splitlines():
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            if line.startswith(':'):
                tk = line.split()
                section = tk[0]
                continue
            tk = line.split()
            if section == ':units' and tk[0] == 'length':
                self.unit = float(tk[1])
            elif section == ':root' and tk[0] == 'orientation':
                self.root_orient = np.array([float(x) for x in tk[1:4]])
            elif section == ':bonedata':
                if tk[0] == 'begin':
                    cur = {'dof': []}
                elif tk[0] == 'end':
                    self.bones[cur['name']] = cur
                elif tk[0] == 'name':
                    cur['name'] = tk[1]
                elif tk[0] == 'direction':
                    cur['dir'] = np.array([float(x) for x in tk[1:4]])
                elif tk[0] == 'length':
                    cur['len'] = float(tk[1])
                elif tk[0] == 'axis':
                    cur['axis'] = np.array([float(x) for x in tk[1:4]])
                elif tk[0] == 'dof':
                    cur['dof'] = tk[1:]
            elif section == ':hierarchy' and tk[0] not in ('begin', 'end'):
                self.children[tk[0]] = tk[1:]
        for b in self.bones.values():
            b['C'] = euler(b['axis'][None, :])[0]
        # metres per ASF length unit: (1 / 0.45) inches = 0.056444 m
        self.metres = (1.0 / self.unit) * 0.0254


def read_amc(path: Path) -> dict[str, np.ndarray]:
    """AMC frames as one (frames, dof) array per bone."""
    rows: dict[str, list[list[float]]] = {}
    for raw in path.read_text(encoding='ascii', errors='replace').splitlines():
        line = raw.strip()
        if not line or line.startswith('#') or line.startswith(':'):
            continue
        tk = line.split()
        if len(tk) == 1 and tk[0].isdigit():
            continue
        rows.setdefault(tk[0], []).append([float(x) for x in tk[1:]])
    n = len(rows['root'])
    return {k: np.array(v, dtype=np.float64) for k, v in rows.items() if len(v) == n}


def euler(a_deg: np.ndarray) -> np.ndarray:
    """(n, 3) angles in degrees -> (n, 3, 3) rotations Rz Ry Rx (CMU's static xyz)."""
    r = np.radians(a_deg)
    cx, cy, cz = np.cos(r[:, 0]), np.cos(r[:, 1]), np.cos(r[:, 2])
    sx, sy, sz = np.sin(r[:, 0]), np.sin(r[:, 1]), np.sin(r[:, 2])
    out = np.empty((len(r), 3, 3))
    out[:, 0, 0] = cz * cy
    out[:, 0, 1] = cz * sy * sx - sz * cx
    out[:, 0, 2] = cz * sy * cx + sz * sx
    out[:, 1, 0] = sz * cy
    out[:, 1, 1] = sz * sy * sx + cz * cx
    out[:, 1, 2] = sz * sy * cx - cz * sx
    out[:, 2, 0] = -sy
    out[:, 2, 1] = cy * sx
    out[:, 2, 2] = cy * cx
    return out


def forward(skel: Skeleton, motion: dict[str, np.ndarray]):
    """Forward kinematics for every frame at once: start and end of every bone (metres), and each
    bone's global rotation."""
    root = motion['root']
    n = len(root)
    C0 = euler(skel.root_orient[None, :])[0]
    G = {'root': C0 @ euler(root[:, 3:6]) @ C0.T}
    start = {'root': root[:, 0:3].copy()}
    end = {'root': root[:, 0:3].copy()}
    stack = list(skel.children.get('root', []))[::-1]
    parent = {c: 'root' for c in skel.children.get('root', [])}
    while stack:
        name = stack.pop()
        b = skel.bones[name]
        angles = np.zeros((n, 3))
        vals = motion.get(name)
        for i, d in enumerate(b['dof']):
            angles[:, 'xyz'.index(d[1])] = vals[:, i]
        C = b['C']
        R = G[parent[name]] @ C @ euler(angles) @ C.T
        G[name] = R
        start[name] = end[parent[name]]
        end[name] = start[name] + b['len'] * (R @ b['dir'])
        for c in skel.children.get(name, [])[::-1]:
            parent[c] = name
            stack.append(c)
    s = skel.metres
    return ({k: v * s for k, v in start.items()}, {k: v * s for k, v in end.items()}, G)


def coco(skel: Skeleton, motion: dict[str, np.ndarray]):
    """(frames, 17, 3) COCO points in metres (CMU world: y up), the lowest foot point per frame,
    and the head's forward elevation in degrees (before the lean is taken out)."""
    start, end, G = forward(skel, motion)
    n = len(motion['root'])
    P = np.zeros((n, 17, 3))
    P[:, 5], P[:, 6] = start['lhumerus'], start['rhumerus']
    P[:, 7], P[:, 8] = start['lradius'], start['rradius']
    P[:, 9], P[:, 10] = start['lwrist'], start['rwrist']
    P[:, 11], P[:, 12] = start['lfemur'], start['rfemur']
    P[:, 13], P[:, 14] = start['ltibia'], start['rtibia']
    P[:, 15], P[:, 16] = start['lfoot'], start['rfoot']
    # the face from the head bone's frame: at rest the body faces +z, its left is +x, up is +y
    R = G['head']
    fwd, left, up = R[:, :, 2], R[:, :, 0], R[:, :, 1]
    elev = np.degrees(np.arcsin(np.clip(fwd[:, 1], -1, 1)))
    a = math.radians(HEAD_PITCH_FIX)
    fwd, up = fwd * math.cos(a) + up * math.sin(a), up * math.cos(a) - fwd * math.sin(a)
    h0, h1 = start['head'], end['head']
    k = (np.linalg.norm(h1 - h0, axis=1) / 0.095)[:, None]
    t = h0 + k * (0.025 * up + 0.015 * fwd)
    P[:, 3], P[:, 4] = t + k * 0.073 * left, t - k * 0.073 * left
    P[:, 1] = t + k * (0.08 * fwd + 0.025 * up + 0.032 * left)
    P[:, 2] = t + k * (0.08 * fwd + 0.025 * up - 0.032 * left)
    P[:, 0] = t + k * (0.105 * fwd - 0.01 * up)
    feet = np.stack([end['ltoes'][:, 1], end['rtoes'][:, 1], end['lfoot'][:, 1], end['rfoot'][:, 1]], 1)
    return P, feet.min(1), elev


def stature(skel: Skeleton) -> float:
    """Standing height in metres, from bone lengths alone so that every subject is measured the
    same way: the ankle-to-crown chain at rest (the head bone ends about 3.5 cm under the crown)
    plus a standing ankle height of 8.5 cm. (The rest pose's toes point down, so its lowest point
    is not a sole.)"""
    zero = {'root': np.zeros((1, 6))}
    for name, b in skel.bones.items():
        if b['dof']:
            zero[name] = np.zeros((1, len(b['dof'])))
    start, end, _ = forward(skel, zero)
    ankle = (start['lfoot'][0, 1] + start['rfoot'][0, 1]) / 2
    return float(end['head'][0, 1] + 0.035 - ankle + 0.085)


#: a planted ankle sits this share of the body height above the floor (8.5 cm at 1.70 m)
ANKLE = 0.05


class Trial:
    """One trial at its capture rate: COCO points (metres, floor at y = 0), stature, fps."""

    def __init__(self, cache: Path, trial: str, floor_from: 'Trial | None' = None):
        subject = trial.split('_')[0]
        self.name = trial
        self.fps = FPS[subject]
        self.skel = Skeleton(fetch(cache, f'{subject}.asf'))
        self.height = stature(self.skel)
        P, low, self.head_elev = coco(self.skel, read_amc(fetch(cache, f'{trial}.amc')))
        # the floor: under the lowest toe points, then moved so that a planted ankle of this
        # subject, standing, sits at ANKLE x height (marker setups differ between sessions)
        floor = float(np.percentile(low, 3) - 0.02)
        P[:, :, 1] -= floor
        self.P = P
        self.shift = floor_from.shift if floor_from else self._ankle_shift()
        self.P[:, :, 1] -= self.shift

    def _ankle_shift(self) -> float:
        P, fps = self.P, self.fps
        pel = (P[:, 11, 1] + P[:, 12, 1]) / 2
        standing = pel > 0.45 * self.height
        heights = []
        for j in (15, 16):
            v = np.linalg.norm(np.diff(P[:, j, [0, 2]], axis=0), axis=1) * fps
            v = np.append(v, v[-1])
            heights.append(P[standing & (v < 0.1), j, 1])
        h = np.concatenate(heights)
        if len(h) < 10:
            return 0.0
        return float(np.median(h) - ANKLE * self.height)

    def seconds(self) -> float:
        return len(self.P) / self.fps


# ------------------------------------------------------------------ geometry helpers

def heading_of(P: np.ndarray) -> np.ndarray:
    """Per frame, the horizontal facing (unit x, z) from the hip line: forward = left x up."""
    l = P[:, 11] - P[:, 12]
    f = np.stack([-l[:, 2], l[:, 0]], 1)
    return f / np.linalg.norm(f, axis=1, keepdims=True)


def mean_dir(f: np.ndarray) -> np.ndarray:
    m = f.mean(0)
    return m / np.linalg.norm(m)


def local(P: np.ndarray, origin: np.ndarray, fwd: np.ndarray, height: float) -> np.ndarray:
    """Points in a person's own frame: (left, up, forward), divided by the person's height.
    `origin` is a floor point (x, z) per frame or one for all; `fwd` a unit (x, z), same."""
    origin = np.broadcast_to(origin, (len(P), 2))
    fwd = np.broadcast_to(fwd, (len(P), 2))
    # CMU's frame is right-handed with y up and forward = left x up, so for a forward (fx, fz)
    # on the floor the person's left is (fz, -fx)
    left = np.stack([fwd[:, 1], -fwd[:, 0]], 1)
    dx = P[:, :, 0] - origin[:, None, 0]
    dz = P[:, :, 2] - origin[:, None, 1]
    out = np.empty_like(P)
    out[:, :, 0] = dx * left[:, None, 0] + dz * left[:, None, 1]
    out[:, :, 1] = P[:, :, 1]
    out[:, :, 2] = dx * fwd[:, None, 0] + dz * fwd[:, None, 1]
    return out / height


def lowpass(P: np.ndarray, k: int) -> np.ndarray:
    """A triangular filter (a box of k applied twice) along the frames, edges held."""
    if k <= 1:
        return P.copy()
    out = P
    for _ in range(2):
        pad = np.concatenate([np.repeat(out[:1], k, 0), out, np.repeat(out[-1:], k, 0)], 0)
        c = np.cumsum(pad, 0)
        box = (c[k:] - c[:-k]) / k
        lo = k // 2
        out = box[lo + 1: lo + 1 + len(P)]
    return out


def resample(P: np.ndarray, fps: int, t0: float, t1: float, out_fps: int = OUT_FPS) -> np.ndarray:
    """Frames at out_fps from t0 to t1 (seconds into the trial), after the low-pass."""
    F = lowpass(P, max(1, fps // out_fps))
    times = np.arange(t0, t1 + 1e-9, 1.0 / out_fps)
    x = np.clip(times * fps, 0, len(F) - 1)
    i = np.floor(x).astype(int)
    j = np.minimum(i + 1, len(F) - 1)
    w = (x - i)[:, None, None]
    return F[i] * (1 - w) + F[j] * w


def mirror(L: np.ndarray) -> np.ndarray:
    """A clip in the person's own frame, mirrored left for right (shipped point order)."""
    out = L.copy()
    for a, b in MIRROR.items():
        out[:, a] = L[:, b]
    out[:, :, 0] *= -1
    return out


# ------------------------------------------------------------------ the clips the scene uses

def smooth01(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def pelvis(F: np.ndarray) -> np.ndarray:
    return (F[:, 11] + F[:, 12]) / 2


def frame_ref(F: np.ndarray, where: str) -> tuple[np.ndarray, np.ndarray]:
    """A floor point (x, z) and facing for a clip's own frame: its mean, its first or last frames."""
    pel, head = pelvis(F)[:, [0, 2]], heading_of(F)
    if where == 'start':
        return pel[:3].mean(0), mean_dir(head[:3])
    if where == 'end':
        return pel[-3:].mean(0), mean_dir(head[-3:])
    return pel.mean(0), mean_dir(head)


def pose_clip(T: Trial, t0: float, t1: float, where: str = 'mean') -> np.ndarray:
    """A plain clip at 15 fps from t0 to t1, in the person's own frame."""
    F = resample(T.P, T.fps, t0, t1)
    o, f = frame_ref(F, where)
    return local(F, o, f, T.height)[:, SHIPPED]


def yaw_of(L: np.ndarray) -> np.ndarray:
    """Facing per frame in a clip's own frame (radians; 0 = forward, positive = towards its left)."""
    l = L[:, 9] - L[:, 10]  # shipped 9/10 = left/right hip
    return np.arctan2(-l[:, 2], l[:, 0])


def loop_clip(T: Trial, t0: float, period: float, cross: float, flip: bool = False) -> np.ndarray:
    """A seamless loop of `period` seconds starting at t0: the root's drift over one period is
    spread evenly across it (so nothing slides at the seam), and the last `cross` seconds are
    crossfaded into the first."""
    F = resample(T.P, T.fps, t0, t0 + period + cross)
    n, w = round(period * OUT_FPS), round(cross * OUT_FPS)
    o, f = frame_ref(F[:n], 'mean')
    L = local(F, o, f, T.height)[:, SHIPPED]
    if flip:
        L = mirror(L)
    # drift of the pelvis floor point and of the facing over one period, measured on short means
    root = (L[:, 9] + L[:, 10]) / 2
    yaw = np.unwrap(yaw_of(L))
    k = 3
    d_pos = root[n - k:n + k + 1].mean(0) - root[:2 * k + 1].mean(0) if n + k < len(L) else root[n] - root[0]
    d_yaw = yaw[n - k:n + k + 1].mean() - yaw[:2 * k + 1].mean()
    out = L.copy()
    for i in range(len(L)):
        r = i / n
        a = -r * d_yaw
        c, s = math.cos(a), math.sin(a)
        x = L[i, :, 0] - r * d_pos[0]
        z = L[i, :, 2] - r * d_pos[2]
        # turn back about the clip's own origin (positive yaw is towards the left: l -> f)
        out[i, :, 0] = x * c + z * s
        out[i, :, 2] = -x * s + z * c
    loop = out[:n].copy()
    for i in range(w):
        s = smooth01((i + 0.5) / w)
        loop[i] = (1 - s) * out[n + i] + s * out[i]
    return loop


def contacts(T: Trial, j: int) -> np.ndarray:
    """Frames (at the trial's rate) where ankle j is planted: slow and low."""
    P = lowpass(T.P, 4)
    a = P[:, j]
    v = np.linalg.norm(np.diff(a[:, [0, 2]], axis=0), axis=1) * T.fps
    v = np.append(v, v[-1])
    return (v < 0.35) & (a[:, 1] < np.percentile(a[:, 1], 40) + 0.03)


def walk_clip(T: Trial, cycles: int, samples: int, t_from: float):
    """`cycles` gait cycles from the first left heel strike after t_from, sampled evenly in phase
    (`samples` in all), in the frame of a root moving in a straight line at the clip's own speed.
    Returns the frames, the loop's duration (s), its stride (body heights per loop) and, per
    foot, the phase intervals in which that ankle is planted."""
    left = contacts(T, 15)
    strikes = [i for i in range(1, len(left)) if left[i] and not left[i - 1] and i / T.fps >= t_from]
    i0, i1 = strikes[0], strikes[cycles]
    t0, t1 = i0 / T.fps, i1 / T.fps
    P = lowpass(T.P, 4)
    pel = pelvis(P)[i0:i1 + 1][:, [0, 2]]
    tt = np.arange(i0, i1 + 1) / T.fps - t0
    A = np.stack([np.ones_like(tt), tt], 1)
    coef, *_ = np.linalg.lstsq(A, pel, rcond=None)
    origin, vel = coef[0], coef[1]
    speed = float(np.linalg.norm(vel))
    d = vel / speed
    times = t0 + (t1 - t0) * np.arange(samples + 1) / samples
    x = times * T.fps
    i = np.floor(x).astype(int)
    w = (x - i)[:, None, None]
    F = P[i] * (1 - w) + P[np.minimum(i + 1, len(P) - 1)] * w
    roots = origin[None, :] + (times - t0)[:, None] * vel[None, :]
    L = local(F, roots, d, T.height)[:, SHIPPED]
    # close the loop: spread the small mismatch between the last sample and the first
    gap = L[samples] - L[0]
    L = L[:samples] - (np.arange(samples) / samples)[:, None, None] * gap[None]
    duration = t1 - t0
    stride = speed * duration / T.height
    stance = []
    for j in (15, 16):
        c = contacts(T, j)[i0:i1]
        edges = []
        for k in range(len(c)):
            prev = c[k - 1] if k else c[-1]
            if c[k] and not prev:
                edges.append(['on', k / len(c)])
            if not c[k] and prev:
                edges.append(['off', k / len(c)])
        # pair each touchdown with the next lift-off (wrapping round the loop)
        ons = [e[1] for e in edges if e[0] == 'on']
        offs = [e[1] for e in edges if e[0] == 'off']
        spans = []
        for a in ons:
            later = [b for b in offs if b > a] or [b + 1 for b in offs]
            spans.append([a, min(later)])
        # a touchdown read twice (the heel lands, rocks, lands) is one stance
        spans.sort()
        merged = []
        for a, b in spans:
            if merged and a - merged[-1][1] < 0.04:
                merged[-1][1] = max(merged[-1][1], b)
            else:
                merged.append([a, b])
        stance.append([[round(a, 4), round(b, 4)] for a, b in merged if b - a > 0.05])
    return L, duration, stride, stance


# ------------------------------------------------------------------ encoding

#: printable ASCII without the double quote and the backslash: 92 symbols
ALPHABET = ''.join(chr(c) for c in range(33, 127) if chr(c) not in '"\\')
ONE = 88  # zigzag values below this are one character; ALPHABET[88] starts a three-character value


def encode(frames: np.ndarray) -> str:
    """Integers (frames x 15 points x 3) as second differences along time, one series per
    point and axis, zigzag-mapped onto the alphabet."""
    q = np.round(frames * Q).astype(np.int64)
    out: list[str] = []
    for j in range(q.shape[1]):
        for c in range(3):
            s = q[:, j, c]
            e = s.copy()
            if len(s) > 1:
                e[1] = s[1] - s[0]
            if len(s) > 2:
                e[2:] = s[2:] - 2 * s[1:-1] + s[:-2]
            for v in e.tolist():
                z = 2 * v if v >= 0 else -2 * v - 1
                if z < ONE:
                    out.append(ALPHABET[z])
                else:
                    z -= ONE
                    if z >= 92 * 92:
                        raise ValueError(f'value out of range: {v}')
                    out.append(ALPHABET[ONE] + ALPHABET[z // 92] + ALPHABET[z % 92])
    return ''.join(out)


def decode(text: str, n: int) -> np.ndarray:
    """The inverse of encode (used to check the round trip)."""
    vals = []
    i = 0
    while i < len(text):
        z = ALPHABET.index(text[i])
        if z == ONE:
            z = ONE + ALPHABET.index(text[i + 1]) * 92 + ALPHABET.index(text[i + 2])
            i += 3
        else:
            i += 1
        vals.append(z // 2 if z % 2 == 0 else -(z + 1) // 2)
    e = np.array(vals, dtype=np.int64).reshape(15, 3, n)
    s = np.zeros_like(e)
    for t in range(n):
        if t == 0:
            s[:, :, 0] = e[:, :, 0]
        elif t == 1:
            s[:, :, 1] = s[:, :, 0] + e[:, :, 1]
        else:
            s[:, :, t] = 2 * s[:, :, t - 1] - s[:, :, t - 2] + e[:, :, t]
    return np.transpose(s, (2, 0, 1)) / Q


# ------------------------------------------------------------------ the set

#: what the scene uses: name -> (trial, how, arguments, what it is)
SET = [
    ('walk', '16_15', 'walk', {'cycles': 2, 'samples': 64, 't_from': 1.0}, 'walk, two strides at its own speed (16_15)'),
    ('talkA', '18_08', 'loop', {'t0': 2.4, 'period': 12.0, 'cross': 1.0}, 'conversation, subject A (18_08)'),
    ('talkB', '19_08', 'loop', {'t0': 2.4, 'period': 12.0, 'cross': 1.0}, 'conversation, subject B (19_08), recorded with A'),
    ('seated', '18_12', 'loop', {'t0': 3.2, 'period': 6.4, 'cross': 0.8}, 'seated (18_12, subject A)'),
    ('typing', '79_85', 'loop', {'t0': 5.6, 'period': 4.8, 'cross': 0.8}, 'typing on a laptop, standing pantomime: arms and head only (79_85)'),
    ('texting', '79_80', 'loop', {'t0': 4.0, 'period': 6.4, 'cross': 0.8}, 'using a palm pilot, standing: arms and head only (79_80)'),
    ('pickup', '79_36', 'clip', {'t0': 2.2, 't1': 4.4}, 'answering the phone: reach, lift to the right ear (79_36)'),
    ('putdown', '79_36', 'clip', {'t0': 6.0, 't1': 8.2}, 'answering the phone: lower and put it down (79_36)'),
    ('call', '80_25', 'loop', {'t0': 5.6, 'period': 8.0, 'cross': 0.8, 'flip': True}, 'answering a phone: holding it at the ear, mirrored to the right hand (80_25)'),
    ('sitdown', '113_15', 'clip', {'t0': 0.9, 't1': 2.7, 'where': 'end'}, 'sit in chair: back up and sit down (113_15)'),
    ('idle', '82_08', 'loop', {'t0': 0.8, 'period': 6.4, 'cross': 0.8}, 'stand still: a relaxed stance with small weight shifts (82_08)'),
    ('standup', '113_15', 'clip', {'t0': 4.6, 't1': 6.0, 'where': 'start'}, 'sit in chair: stand up (113_15)'),
]
#: a subject's floor taken from its standing trial when the trial itself never stands
FLOOR_FROM = {'18_12': '18_08'}


def build(cache: Path):
    trials: dict[str, Trial] = {}

    def trial(name: str) -> Trial:
        if name not in trials:
            src = FLOOR_FROM.get(name)
            trials[name] = Trial(cache, name, trial(src) if src else None)
        return trials[name]

    clips = {}
    for key, name, how, args, what in SET:
        T = trial(name)
        meta: dict = {'what': what, 'trial': name}
        if how == 'walk':
            L, duration, stride, stance = walk_clip(T, **args)
            meta.update(duration=round(duration, 4), stride=round(stride, 5), stance=stance)
            frames, loop = L, True
        elif how == 'loop':
            frames, loop = loop_clip(T, **args), True
            meta['segment'] = [args['t0'], round(args['t0'] + args['period'] + args['cross'], 3)]
        else:
            frames, loop = pose_clip(T, **args), False
            meta['segment'] = [args['t0'], args['t1']]
        clips[key] = (frames, loop, meta)
        print(f'  {key:8s} {name:7s} {len(frames):4d} frames  height {T.height:.3f} m  {what}', file=sys.stderr)
    return clips, trials


def write_ts(clips, trials, out: Path):
    total = ''
    parts = []
    for key, (frames, loop, meta) in clips.items():
        text = encode(frames)
        back = decode(text, len(frames))
        err = np.abs(back - np.round(frames * Q) / Q).max()
        assert err < 1e-9, f'{key}: round trip off by {err}'
        total += text
        extra = ''
        if 'duration' in meta:
            extra = f" duration: {meta['duration']}, stride: {meta['stride']}, stance: {meta['stance']},"
        seg = f"[{meta['segment'][0]}, {meta['segment'][1]}]" if 'segment' in meta else 'null'
        parts.append(
            f"  /** {meta['what']}; seconds {seg if seg != 'null' else 'two heel strikes apart'} of {meta['trial']} */\n"
            f"  {key}: {{ n: {len(frames)}, loop: {str(loop).lower()},{extra} data: \"{text}\" }},")
    subjects = sorted({t.name for t in trials.values()}, key=lambda s: [int(x) for x in s.split('_')])
    body = '\n'.join(parts)
    ts = f'''/**
 * Motion for the simulated live view, generated by web/scripts/mocap_clips.py on {date.today().isoformat()}.
 * Do not edit by hand: change the script and run it again.
 *
 * Source: the CMU Graphics Lab Motion Capture Database, http://mocap.cs.cmu.edu, trials
 * {', '.join(subjects)} (original ASF/AMC files).
 * "The data used in this project was obtained from mocap.cs.cmu.edu.
 *  The database was created with funding from NSF EIA-0196217."
 * CMU's terms: free for all uses; may be copied, modified or redistributed; may not be resold,
 * even in converted form.
 *
 * Each clip is 15 frames a second of 15 COCO-17 points (the eyes are placed at run time), in the
 * person's own frame: x to their left, y up from the floor, z forward, in body heights. Values
 * are integers (1/{Q} of a body height) coded as second differences along time, one series per
 * point and axis, zigzag-mapped onto MOTION_ALPHABET; a value of {ONE} or more takes three
 * characters. The walk is sampled evenly in phase over two strides instead of in time.
 */
export const MOTION_Q = {Q};
export const MOTION_ONE = {ONE};
export const MOTION_ALPHABET = "{ALPHABET}";

export interface RawClip {{
  n: number;
  loop: boolean;
  /** the walk: seconds per loop, stride per loop in body heights, and the phases in which each
   *  ankle is planted (left, right), as [touchdown, lift-off] pairs */
  duration?: number;
  stride?: number;
  stance?: number[][][];
  data: string;
}}

export const CLIPS = {{
{body}
}} satisfies Record<string, RawClip>;
'''
    out.write_text(ts, encoding='utf-8')
    raw = len(ts.encode())
    gz = len(gzip.compress(ts.encode(), 9))
    print(f'wrote {out}: {raw} bytes, {gz} bytes gzipped (data alone: {len(total)} chars)', file=sys.stderr)


def inspect(cache: Path, name: str):
    T = Trial(cache, name)
    P = T.P
    pel = pelvis(P)
    head = heading_of(P)
    ang = np.degrees(np.arctan2(head[:, 0], head[:, 1]))
    print(f'{name}: {len(P)} frames at {T.fps} fps = {T.seconds():.2f} s; height {T.height:.3f} m')
    for i in range(0, len(P), T.fps // 4):
        print(f'{i / T.fps:6.2f}s pelvis y {pel[i, 1]:.2f} at ({pel[i, 0]:+.2f}, {pel[i, 2]:+.2f}) facing {ang[i]:+5.0f}  '
              f'wrists y {P[i, 9, 1]:.2f} {P[i, 10, 1]:.2f}  nose y {P[i, 0, 1]:.2f}')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--cache', type=Path, required=True, help='folder holding (or receiving) the ASF/AMC files')
    ap.add_argument('--out', type=Path, default=Path(__file__).resolve().parent.parent / 'src' / 'lib' / 'sim' / 'clips.data.ts')
    ap.add_argument('--inspect', help='print a timeline of one trial instead, e.g. 18_08')
    a = ap.parse_args()
    a.cache.mkdir(parents=True, exist_ok=True)
    if a.inspect:
        inspect(a.cache, a.inspect)
        return
    clips, trials = build(a.cache)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    write_ts(clips, trials, a.out)


if __name__ == '__main__':
    main()
