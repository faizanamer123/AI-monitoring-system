"""
Sitting, standing or walking -- from body keypoints, with no training.

    classify_frame(person)      one frame -> sitting / standing / unknown
    PostureTracker.update(...)  adds walking (needs motion over time) and smooths

THE RULE. Everything is measured in TORSO LENGTHS (mid-shoulder to mid-hip), never in
pixels, so a person near the camera and one across the room are judged alike.

  * Knees visible: how far the knee sits BELOW the hip. Standing, the thigh hangs
    straight down, roughly 0.8-1.0 torso lengths. Sitting, it points forward, so on
    screen the knee is nearly level with the hip. This also holds for a camera looking
    down from the ceiling: a forward-pointing thigh foreshortens, it does not hang.

  * Knees hidden (behind a desk -- the usual office case): a TALL box, over ~2.8 torso
    lengths, can only be someone standing. A SHORT box proves nothing: a seated person
    and a standing person behind a desk both show only head to waist. Measured on
    MM-Office, reading a short box as "sitting" labelled people standing behind desks
    as seated. So a short box with hidden knees is unknown, and the event log carries
    the last known posture through it.

  * Neither clear: "unknown". Saying unknown is better than guessing -- downstream,
    a wrong "standing" becomes a wrong "stood up" event.

STILLNESS. The commonest office view is a ceiling camera looking down at someone at a
desk: torso visible, knees under the desk, every frame unknown by the rules above. What
does tell us something is that they have not moved. People rarely stand motionless for
long, so a person with no posture evidence who has stayed put for STILL_SECONDS is
called sitting. It can be fooled -- someone standing still behind a counter -- which is
why it applies only when the keypoints said nothing.

Walking is not a pose but a speed: the hips moving more than WALK_SPEED torso lengths
per second, measured as displacement across the window rather than summed frame steps,
so keypoint jitter on a seated person does not add up to a walk. Someone walking towards
or away from the camera hardly moves in the image but changes size, so a standing person
whose torso and box both grow (or both shrink) by APPROACH per second is walking too.
Both, because sitting down changes the box alone and leaning changes the torso alone.
"""

from collections import deque

import numpy as np

from .perception import (L_ANKLE, L_HIP, L_KNEE, L_SHOULDER, R_ANKLE, R_HIP, R_KNEE,
                         R_SHOULDER)

SITTING, STANDING, WALKING, UNKNOWN = "sitting", "standing", "walking", "unknown"
POSTURES = (SITTING, STANDING, WALKING)

MIN_CONF = 0.4            # keypoint confidence below this is treated as not seen
KNEE_DROP_STANDING = 0.6  # knee this many torso lengths below the hip -> standing
KNEE_DROP_SITTING = 0.4   # ... less than this -> sitting
# Seated facing the camera, the knees are well below the hips but the thighs point at the
# lens and look short: thigh / shin was 0.57-0.74 for two such people, and about 0.86-1.1
# for people standing in nine videos.
SHORT_THIGH = 0.8
BOX_STANDING = 2.8        # box height in torso lengths, when the knees are hidden
WALK_SPEED = 1.0          # torso lengths per second
# Size change per second that counts as walking towards or away. On a door video people
# approaching changed by 0.11-0.20 in the seconds the speed rule missed; in no second did
# a clearly standing person's torso and box both pass 0.10.
APPROACH = 0.10
STILL_SPEED = 0.3         # below this the person is not going anywhere
STILL_SECONDS = 5.0       # this long still, with no posture evidence -> sitting


def midpoint(kp, a, b, min_conf=MIN_CONF):
    """Mean of whichever of two keypoints is visible; None if neither is."""
    seen = [kp[i, :2] for i in (a, b) if kp[i, 2] >= min_conf]
    return np.mean(seen, axis=0) if seen else None


def torso_length(kp):
    shoulders, hips = midpoint(kp, L_SHOULDER, R_SHOULDER), midpoint(kp, L_HIP, R_HIP)
    if shoulders is None or hips is None:
        return None
    length = float(np.linalg.norm(shoulders - hips))
    return length if length > 1.0 else None


def thigh_to_shin(kp):
    """Height of the thigh over height of the shin, averaged over the legs seen whole; None
    when no leg is, or the shin itself is foreshortened."""
    ratios = []
    for hip, knee, ankle in ((L_HIP, L_KNEE, L_ANKLE), (R_HIP, R_KNEE, R_ANKLE)):
        if min(kp[hip, 2], kp[knee, 2], kp[ankle, 2]) >= MIN_CONF:
            thigh, shin = kp[knee, 1] - kp[hip, 1], kp[ankle, 1] - kp[knee, 1]
            if shin > 0.3 * torso_length(kp):
                ratios.append(thigh / shin)
    return float(np.mean(ratios)) if ratios else None


def classify_frame(person):
    """One frame, no history: sitting, standing or unknown."""
    kp = person.keypoints
    torso = torso_length(kp)
    if torso is None:
        return UNKNOWN

    hips, knees = midpoint(kp, L_HIP, R_HIP), midpoint(kp, L_KNEE, R_KNEE)
    if knees is not None:
        drop = (knees[1] - hips[1]) / torso
        ratio = thigh_to_shin(kp)
        if drop > KNEE_DROP_SITTING and ratio is not None and ratio < SHORT_THIGH:
            return SITTING
        if drop >= KNEE_DROP_STANDING:
            return STANDING
        if drop <= KNEE_DROP_SITTING:
            return SITTING
        return UNKNOWN

    x1, y1, x2, y2 = person.box
    return STANDING if (y2 - y1) / torso >= BOX_STANDING else UNKNOWN


class PostureTracker:
    """Per-person history: adds walking, and votes over a window so one bad frame
    doesn't flip the label."""

    def __init__(self, window_s=1.0, walk_speed=WALK_SPEED, still_speed=STILL_SPEED,
                 still_seconds=STILL_SECONDS):
        self.window_s = window_s
        self.walk_speed = walk_speed
        self.still_speed = still_speed
        self.still_seconds = still_seconds
        self.history = {}       # track_id -> deque of (t, label, hip xy, torso, box height)
        self.still_since = {}   # track_id -> when they stopped moving
        self.inferred = {}      # track_id -> onset, while SITTING comes from stillness

    def update(self, person, t, infer_sitting=True):
        """infer_sitting=False stops stillness from calling this person seated, for
        cameras with marked seats when the person is not at one."""
        kp = person.keypoints
        anchor = midpoint(kp, L_HIP, R_HIP)
        if anchor is None:
            x1, y1, x2, y2 = person.box
            anchor = np.array([(x1 + x2) / 2, (y1 + y2) / 2])
        history = self.history.setdefault(person.track_id, deque())
        history.append((t, classify_frame(person), anchor, torso_length(kp),
                        person.box[3] - person.box[1]))
        while history and t - history[0][0] > self.window_s:
            history.popleft()

        speed = self._speed(history)
        if speed < self.still_speed:
            self.still_since.setdefault(person.track_id, t)
        else:
            self.still_since.pop(person.track_id, None)

        self.inferred.pop(person.track_id, None)
        if speed > self.walk_speed:
            return WALKING
        votes = [label for _, label, *_ in history if label != UNKNOWN]
        if votes:
            # Ties go to the most recent label. Not max(set(votes), ...): set order of
            # strings changes with Python's per-process hash seed, so a tied vote came
            # out differently from one run to the next on identical input.
            winner = max(reversed(votes), key=votes.count)
            return WALKING if winner == STANDING and self._approach(history) >= APPROACH else winner
        still_since = self.still_since.get(person.track_id, t)
        if infer_sitting and t - still_since >= self.still_seconds:
            self.inferred[person.track_id] = still_since
            return SITTING
        return UNKNOWN

    def onset(self, track_id):
        """When the current label really began, if that is earlier than now.

        Stillness can only call someone seated after STILL_SECONDS, but they sat down
        when they stopped moving. Without this, every inferred sit-down is logged five
        seconds late -- outside any reasonable scoring tolerance."""
        return self.inferred.get(track_id)

    def _speed(self, history):
        """Torso lengths per second, end to end across the window."""
        if len(history) < 2:
            return 0.0
        (t0, _, p0, *_), (t1, _, p1, *_) = history[0], history[-1]
        torsos = [torso for _, _, _, torso, _ in history if torso]
        if t1 - t0 < 0.3 or not torsos:
            return 0.0      # too short a span to tell motion from jitter
        return float(np.linalg.norm(p1 - p0)) / float(np.median(torsos)) / (t1 - t0)

    def _approach(self, history):
        """Relative size change per second shared by the torso and the box; 0 if they differ."""
        sized = [(t, torso, height) for t, _, _, torso, height in history if torso and height > 0]
        if len(sized) < 5 or sized[-1][0] - sized[0][0] < 0.5:
            return 0.0
        t, torso, height = np.array(sized).T
        a, b = (np.polyfit(t - t[0], np.log(v), 1)[0] for v in (torso, height))
        return float(min(abs(a), abs(b))) if a * b > 0 else 0.0

    def forget(self, track_id):
        self.history.pop(track_id, None)
        self.still_since.pop(track_id, None)
        self.inferred.pop(track_id, None)
