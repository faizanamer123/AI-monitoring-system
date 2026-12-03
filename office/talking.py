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
from .posture import MIN_CONF, SITTING, STANDING, UNKNOWN, WALKING, torso_length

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
# A visit to someone's desk: one person standing right next to a seated one, head turned to
# them. The seated one may keep looking at their phone or screen, and the standing one, nearer
# the camera, looks bigger, so neither the look-away nor the usual size check applies.
# VISIT_NEAR = 0 turns it off. Chosen on the 123 MEVA training clips (7 settings): the most
# recall for no more than 0.01 precision, 0.247 -> 0.254 at 0.631 -> 0.621. On the 60 test
# clips, scored once: recall 0.348 -> 0.363, precision 0.652 -> 0.647. MEVA has few desks.
VISIT_NEAR = 2.0        # torso lengths, at most
VISIT_SIMILAR = 0.6     # smaller torso / larger, at least
VISIT_FACING = 0.3      # the standing person's head turned towards the seated one, at least
# Someone at a desk often reads as unknown: the desk hides their legs. Unknown also covers
# people hidden behind someone else, so an unknown one must have their head (box top) lower
# than the standing person's by at least VISIT_BELOW torso lengths.
VISIT_SEATED = (SITTING, UNKNOWN)
VISIT_BELOW = 0.0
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


def visiting(a, b, postures, features):
    """One standing right next to the other, who is seated, and turned to them. Returns the
    seated person's id, or None."""
    if not VISIT_NEAR or STANDING not in postures:
        return None
    other = postures[1] if postures[0] == STANDING else postures[0]
    if other not in VISIT_SEATED:
        return None
    distance, ratio = features[:2]
    if distance > VISIT_NEAR or ratio < VISIT_SIMILAR:
        return None
    standing, seated = (a, b) if postures[0] == STANDING else (b, a)
    if other == UNKNOWN and seated.box[1] - standing.box[1] < VISIT_BELOW * _size(standing):
        return None
    turned = look(standing)
    side = np.sign((seated.box[0] + seated.box[2]) / 2 - (standing.box[0] + standing.box[2]) / 2)
    return seated.track_id if turned is not None and side * turned >= VISIT_FACING else None


class ConversationTracker:
    def __init__(self, near=NEAR, similar=SIMILAR, look_away=LOOK_AWAY, window_s=WINDOW_S,
                 start=START, stay=STAY):
        self.near, self.similar, self.look_away = near, similar, look_away
        self.window_s, self.start, self.stay = window_s, start, stay
        self.history = {}       # (id, id) -> deque of (t, engaged)
        self.talking = {}       # (id, id) -> when it began
        self.visit_seated = {}  # (id, id) -> the seated id, for pairs last engaged only as a desk visit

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
        engaged = {}
        for a, b in combinations(people, 2):
            postures = (labels.get(a.track_id), labels.get(b.track_id))
            features = pair_features(a, b)
            pair = a.track_id, b.track_id
            if WALKING in postures:
                engaged[pair] = False
                continue
            face = self.engaged(features, a.track_id in busy or b.track_id in busy)
            seated = None if face else visiting(a, b, postures, features)
            engaged[pair] = face or seated is not None
            if face:
                self.visit_seated.pop(pair, None)
            elif seated is not None:
                self.visit_seated[pair] = seated
        return self.vote(t, engaged)

    def _occupied_pairs(self):
        pairs = set(self.talking)
        pairs.update(pair for pair, seen in self.history.items()
                     if sum(yes for _, yes in seen) >= self.start * len(seen))
        return pairs

    def occupied(self):
        """Ids in conversation, or so engaged that one is about to be confirmed."""
        return {i for pair in self._occupied_pairs() for i in pair}

    def phone_strict(self):
        """Ids whose phone must be surer (TALKING_PHONE_SCORE): everyone occupied except the
        seated person of a desk visit, who is often really on their phone. Someone also in a
        face-to-face pair stays strict."""
        pairs = self._occupied_pairs()
        strict = {i for pair in pairs if pair not in self.visit_seated for i in pair}
        strict.update(i for pair in pairs if pair in self.visit_seated
                      for i in pair if i != self.visit_seated[pair])
        return strict

    def not_working(self):
        """Ids whose working is replaced by a conversation: a desk visit only once confirmed,
        so someone passing behind a colleague at their computer does not stop their work."""
        return {i for pair in self._occupied_pairs()
                if pair not in self.visit_seated or pair in self.talking for i in pair}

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
                self.visit_seated.pop(pair, None)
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
