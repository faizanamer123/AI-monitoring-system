"""
Who is in conversation with whom, from where people stand and which way they face.

A camera without sound cannot tell who is speaking, and faces are too small to read lips.
What it can see is people close together, not looking away from each other, for a while.
That is what this reports: "in conversation", not "talking".

Distances are in torso lengths, as in posture.py. Two people who look close in the image
can be far apart in the room, one behind the other, so their sizes must be similar too.
Pairs are judged separately; people linked by pairs form one group.
"""

from collections import deque
from itertools import combinations

import numpy as np

from .events import Event
from .perception import L_EAR, L_SHOULDER, NOSE, R_EAR, R_SHOULDER
from .posture import MIN_CONF, WALKING, torso_length

# Chosen on 123 MEVA clips (135 settings), for precision over recall: 0.83 of the labelled
# people it named were talking, where naming everyone would be right 0.58 of the time.
# The 60 test clips were not used. Dropping the size and facing checks finds more (recall
# 0.32 against 0.23 of all talking time) but precision falls from 0.63 to 0.53.
NEAR = 2.5          # torso lengths between the two
SIMILAR = 0.8       # smaller person's torso / larger person's torso, at least
LOOK_AWAY = 0.7     # a head turned this far from the other person rules the pair out
# Which way the body faces: left shoulder minus right, in torso lengths (+ towards the
# camera, - back to it). Two people in line with the camera, the nearer with their back to
# it and the further facing it, face each other however different their sizes; two who
# both simply face the camera at a distance do not. On the 123 training clips the two
# rules together moved precision 0.633 -> 0.636 and recall 0.226 -> 0.240.
IN_LINE_NEAR, IN_LINE_SIMILAR, IN_LINE_TURN = 1.5, 0.5, 0.3
APART, FRONTAL = 2.0, 0.4
BUSY_FACING = 0.3   # two people of whom one is at a computer must also turn this far to each other
WINDOW_S = 3.0      # judged over this long ...
START, STAY = 0.7, 0.4      # ... starts at this share of it, ends below this one


def look(person):
    """Which way the head is turned in the image: -1 left, 0 towards the camera, +1 right;
    None when the face is not visible."""
    kp = person.keypoints
    if kp[NOSE, 2] < MIN_CONF:
        return None
    ears = [kp[i, 0] for i in (L_EAR, R_EAR) if kp[i, 2] >= MIN_CONF]
    if not ears:
        return None
    if len(ears) == 1:
        return float(np.sign(kp[NOSE, 0] - ears[0]))
    half = max(abs(ears[0] - ears[1]) / 2, 1.0)
    return float(np.clip((kp[NOSE, 0] - sum(ears) / 2) / half, -1, 1))


def _size(person):
    torso = torso_length(person.keypoints)
    return torso if torso else (person.box[3] - person.box[1]) / 3


def body_turn(person):
    """Left shoulder minus right in torso lengths: + facing the camera, - back to it, 0 side
    on; None when a shoulder is hidden."""
    kp = person.keypoints
    if min(kp[L_SHOULDER, 2], kp[R_SHOULDER, 2]) < MIN_CONF:
        return None
    return float(kp[L_SHOULDER, 0] - kp[R_SHOULDER, 0]) / max(_size(person), 1.0)


def pair_features(a, b):
    """(distance in torso lengths, size ratio, how far the least interested head is turned
    towards the other: -1 away, +1 towards, 0 when it cannot be told, body_turn of the larger
    person, body_turn of the smaller)."""
    sa, sb = _size(a), _size(b)
    # top of the box: the head end, which a desk rarely hides
    ca = np.array([(a.box[0] + a.box[2]) / 2, a.box[1]])
    cb = np.array([(b.box[0] + b.box[2]) / 2, b.box[1]])
    distance = float(np.linalg.norm(ca - cb)) / max((sa + sb) / 2, 1.0)
    side = np.sign(cb[0] - ca[0])
    la, lb = look(a), look(b)
    towards = min(side * la if la is not None else 0.0, -side * lb if lb is not None else 0.0)
    larger, smaller = (a, b) if sa >= sb else (b, a)
    return (distance, min(sa, sb) / max(sa, sb, 1.0), float(towards),
            body_turn(larger), body_turn(smaller))


class ConversationTracker:
    def __init__(self, near=NEAR, similar=SIMILAR, look_away=LOOK_AWAY, window_s=WINDOW_S,
                 start=START, stay=STAY):
        self.near, self.similar, self.look_away = near, similar, look_away
        self.window_s, self.start, self.stay = window_s, start, stay
        self.history = {}       # (id, id) -> deque of (t, engaged)
        self.talking = {}       # (id, id) -> when it began

    def engaged(self, features, busy=False):
        distance, ratio, towards, near_turn, far_turn = features
        if distance > self.near or not (towards >= BUSY_FACING if busy else towards > -self.look_away):
            return False
        if near_turn is not None and far_turn is not None:
            if (distance <= IN_LINE_NEAR and ratio >= IN_LINE_SIMILAR
                    and near_turn <= -IN_LINE_TURN and far_turn >= IN_LINE_TURN):
                return True
            if distance > APART and min(near_turn, far_turn) >= FRONTAL:
                return False
        return ratio >= self.similar

    def update(self, t, people, labels, busy=()):
        """{(id, id): since} for the pairs in conversation now. busy: ids at a computer."""
        people = sorted(people, key=lambda p: p.track_id)
        engaged = {(a.track_id, b.track_id):
                   WALKING not in (labels.get(a.track_id), labels.get(b.track_id))
                   and self.engaged(pair_features(a, b), a.track_id in busy or b.track_id in busy)
                   for a, b in combinations(people, 2)}
        return self.vote(t, engaged)

    def occupied(self):
        """Ids in conversation, or so engaged that one is about to be confirmed."""
        ids = {i for pair in self.talking for i in pair}
        for pair, seen in self.history.items():
            if sum(yes for _, yes in seen) >= self.start * len(seen):
                ids.update(pair)
        return ids

    def vote(self, t, engaged):
        """engaged: {(id, id): bool} for pairs both in view. A pair out of view just ages."""
        for pair, yes in engaged.items():
            if yes or pair in self.history:
                self.history.setdefault(pair, deque()).append((t, yes))
        for pair, seen in list(self.history.items()):
            while seen and t - seen[0][0] > self.window_s:
                seen.popleft()
            if not any(yes for _, yes in seen):
                del self.history[pair]
                self.talking.pop(pair, None)
                continue
            share = sum(yes for _, yes in seen) / len(seen)
            if pair in self.talking:
                if share < self.stay:
                    del self.talking[pair]
            elif share >= self.start and seen[-1][0] - seen[0][0] >= 0.8 * self.window_s:
                self.talking[pair] = seen[0][0]
        return dict(self.talking)


class ConversationLog:
    """Closed conversations as events, one row for each of the two people."""

    def __init__(self, source, min_segment=WINDOW_S):
        self.source, self.min_segment = source, min_segment
        self.open = {}          # (id, id) -> [since, last seen talking]

    def update(self, t, talking):
        """talking: ConversationTracker.update's result. Returns the events this closed."""
        events = []
        for pair in [p for p in self.open if p not in talking]:
            events += self._close(pair)
        for pair, since in talking.items():
            self.open.setdefault(pair, [since, t])[1] = t
        return events

    def close(self):
        return [e for pair in list(self.open) for e in self._close(pair)]

    def _close(self, pair):
        since, until = self.open.pop(pair)
        if until - since < self.min_segment:
            return []
        a, b = pair
        return [Event(self.source, a, "conversation", f"with P{b}", since, until),
                Event(self.source, b, "conversation", f"with P{a}", since, until)]


def groups(pairs):
    """Pairs joined through a shared person, as sorted id tuples."""
    out = []
    for pair in pairs:
        merged, rest = set(pair), []
        for group in out:
            if merged & group:
                merged |= group
            else:
                rest.append(group)
        out = rest + [merged]
    return sorted(tuple(sorted(g)) for g in out)
