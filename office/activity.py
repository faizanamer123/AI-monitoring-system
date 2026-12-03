"""
What is a person DOING, as opposed to their posture -- from pose + nearby objects.

    on_call       a phone at the head, with a hand raised to it
    using_phone   a phone at a hand, away from the head (texting, scrolling)
    working       seated with a laptop, keyboard or monitor at the hands

Anything else is "unknown" -- no activity we recognise, which the event log does not
store as a segment. Activity runs IN PARALLEL with posture: a person can be sitting and
on_call at once.

Distances are in torso lengths (see posture.py), so the rules hold near and far from
the camera. The phone outranks the computer: someone texting at their desk is on their
phone, not working, which is the distinction a productivity view needs.

What these rules do NOT claim: a phone hidden by the hand that holds it to the ear is
not seen, so that call is missed rather than guessed from a raised arm alone -- a hand
at the head is also someone scratching it, resting their chin, or adjusting glasses.
"""

from collections import deque

import numpy as np

from .objects import COMPUTER, centre
from .perception import L_EAR, L_SHOULDER, L_WRIST, NOSE, R_EAR, R_SHOULDER, R_WRIST
from .posture import MIN_CONF, SITTING, UNKNOWN, torso_length

ON_CALL, USING_PHONE, WORKING = "on_call", "using_phone", "working"
ACTIVITIES = (ON_CALL, USING_PHONE, WORKING)

# A phone held in front of the chest is within 0.7 torso lengths of the head, so that
# limit called most phone users "on a call": 316 false alarms against 40 real calls on MEVA.
# Tuned for the pose model at 960 px, which finds more people and hands: at the 640 px
# limits (0.4 / 0.6 / 0.6) false calls on the 60 MEVA clips rose from 5 to 33. These give
# 5 found / 15 false there while webcam calls, where the wrist sits about 0.47 from the
# head, stay unbroken. A wrist limit of 0.45 gave 7 false calls but broke webcam calls.
CALL_DIST = 0.3     # phone centre within this many torso lengths of the head
CALL_HAND = 0.5     # and a wrist raised to within this many of the head
CALL_HAND_BOX = 0.45  # and, with the hand detector, a detected hand's centre within this many
HOLD_DIST = 0.6     # ... of a wrist
REACH = 0.5         # computer centre within the person box widened by this fraction
# Chairs and desks are detected as laptops and monitors as surely as real ones (scores of
# 0.26-0.7 against 0.31 for a real laptop), so size and place decide: on seven videos the
# false ones were mostly under 0.6 torsos wide and 1-2 torsos from the hands.
COMPUTER_WIDTH = 0.65   # torso lengths, at least
COMPUTER_HAND = 0.6     # torso lengths from its box to a wrist in view, at most
# Gesturing hands in a conversation were detected as a phone at 0.26-0.29 by YOLO11n, and
# clasped hands at 0.33-0.39 by YOLO11s. Asking this of everyone cost too much: phone F1 on
# MEVA fell from 0.52 to 0.46. With YOLO11s on the 60 MEVA clips, 0.3 -> 0.4 took false
# phone use 159 -> 115 and false calls 14 -> 8 for 243 -> 211 real phone use found (F1
# 0.56 -> 0.53); 0.45 and 0.5 lost more real use and a call for little gain.
TALKING_PHONE_SCORE = 0.4   # a phone in the hands of someone in conversation, at least
# How detected hands (office/hands.py) combine with pose wrists as evidence that a phone is
# held, or raised to the head: "off" (wrists only), "or", "and", or "hand" (hands only).
# With the hand detector running, "and" is used: on MEVA it cut phone false alarms from
# 241 to 157 (precision 0.51 -> 0.59, recall 0.53 -> 0.47). Without it there are no hands
# to require, so wrists alone decide.
HAND_MODE = "off"
WITH_HANDS = "and"
# A wrist the pose model places on the bottom edge of the person's box is a guess: a desk
# webcam that shows head and shoulders puts both wrists there, out of frame, so "and" could
# never be met while the hand detector saw the hand on the phone every frame. With no wrist
# really in view, the detected hand alone is the evidence.
# Once a call has started it ends only when the phone or hand moves clearly away: at the
# strict limits a phone shifted on the ear (0.41-0.48 against 0.4 in a webcam test) flipped
# the call to phone use and back several times a minute. 2x, because the 0.3 start limit
# gave only 0.45 to stay at 1.5x and still broke a webcam call.
CALL_STAY = 2.0
SHOULDERS_TO_TORSO = 1.25
EDGE_WRIST = 0.08 # wrist within this fraction of box height of the box bottom: not seen


def _hand_on(phone_box, hand_box, widen=0.2):
    """Does the phone touch this hand, allowing a little slack around the hand box?"""
    x1, y1, x2, y2 = hand_box
    mx, my = (x2 - x1) * widen, (y2 - y1) * widen
    return not (phone_box[2] < x1 - mx or phone_box[0] > x2 + mx
                or phone_box[3] < y1 - my or phone_box[1] > y2 + my)


def _evidence(by_wrist, by_hand, mode, wrists_seen=True):
    if mode == "and" and not wrists_seen:
        return by_hand
    return {"off": by_wrist, "or": by_wrist or by_hand, "and": by_wrist and by_hand,
            "hand": by_hand}[mode]


def _seen_wrists(person):
    """Wrists the pose model is confident about and has not pushed to the box's bottom edge."""
    kp = person.keypoints
    bottom = person.box[3] - EDGE_WRIST * (person.box[3] - person.box[1])
    return [kp[i, :2] for i in (L_WRIST, R_WRIST) if kp[i, 2] >= MIN_CONF and kp[i, 1] < bottom]


def _head(kp):
    seen = kp[NOSE:R_EAR + 1]
    seen = seen[seen[:, 2] >= MIN_CONF]
    return seen[:, :2].mean(axis=0) if len(seen) else None


def _scale(person):
    """Torso length; when the hips are hidden, an estimate from the box and the shoulders.

    A third of the box height undershoots for a desk webcam's head-and-shoulders view: the
    box is mostly head, so a phone at the ear sat 0.66 "torsos" from the head (limit 0.4).
    A torso is about 1.25 shoulder widths, which only ever enlarges the estimate here.
    """
    kp = person.keypoints
    torso = torso_length(kp)
    if torso:
        return torso
    estimate = (person.box[3] - person.box[1]) / 3
    if kp[L_SHOULDER, 2] >= MIN_CONF and kp[R_SHOULDER, 2] >= MIN_CONF:
        estimate = max(estimate, SHOULDERS_TO_TORSO * np.linalg.norm(kp[L_SHOULDER, :2] - kp[R_SHOULDER, :2]))
    return estimate


def _near_person(box, person, widen):
    x1, y1, x2, y2 = person.box
    mx, my = (x2 - x1) * widen, (y2 - y1) * widen
    cx, cy = centre(box)
    return x1 - mx <= cx <= x2 + mx and y1 - my <= cy <= y2 + my


def _box_gap(box, point):
    """Distance from a point to a box, 0 inside it."""
    x1, y1, x2, y2 = box
    return float(np.hypot(max(x1 - point[0], 0, point[0] - x2), max(y1 - point[1], 0, point[1] - y2)))


def _at_computer(person, things):
    scale = _scale(person)
    return any(t.name in COMPUTER and t.box[2] - t.box[0] >= COMPUTER_WIDTH * scale
               and _near_person(t.box, person, REACH)
               and any(_box_gap(t.box, w) <= COMPUTER_HAND * scale for w in _seen_wrists(person))
               for t in things)


def classify_activity(person, posture, things, hand_mode=None, in_call=False, talking=False):
    """One frame: on_call / using_phone / working / unknown. in_call: the person is already
    on a call, so the looser limits that end one apply. talking: they are in conversation."""
    hand_mode = hand_mode or HAND_MODE
    stay = CALL_STAY if in_call else 1.0
    kp = person.keypoints
    scale = _scale(person)
    head = _head(kp)
    wrists = _seen_wrists(person)

    hands = [t for t in things if t.name == "hand" and _near_person(t.box, person, 0.25)]
    holding = False
    for phone in (t for t in things if t.name == "cell phone" and (not talking or t.score >= TALKING_PHONE_SCORE)
                  and _near_person(t.box, person, 0.25)):
        where = centre(phone.box)
        in_hand = any(_hand_on(phone.box, h.box) for h in hands)
        if head is not None and np.linalg.norm(where - head) <= CALL_DIST * stay * scale and _evidence(
                any(np.linalg.norm(w - head) <= CALL_HAND * stay * scale for w in wrists),
                in_hand and any(np.linalg.norm(centre(h.box) - head) <= CALL_HAND_BOX * stay * scale
                                for h in hands), hand_mode, bool(wrists)):
            return ON_CALL
        if _evidence(any(np.linalg.norm(where - w) <= HOLD_DIST * scale for w in wrists), in_hand,
                     hand_mode, bool(wrists)):
            holding = True
    if holding:
        return USING_PHONE

    if posture == SITTING and _at_computer(person, things):
        return WORKING
    return UNKNOWN


def things_in_use(people, activities, things):
    """The objects behind someone's current activity: phones and hands next to a person on
    the phone, computers next to a person working. Everything else the model reported was
    ignored by the rules, and drawing it looks like a false alarm."""
    used = []
    for thing in things:
        for person in people:
            doing = activities.get(person.track_id)
            if not _near_person(thing.box, person, 0.25):
                continue
            if (thing.name in ("cell phone", "hand") and doing in (ON_CALL, USING_PHONE)
                    or thing.name in COMPUTER and doing == WORKING):
                used.append(thing)
                break
    return used


class ActivityTracker:
    """Per-person vote over a short window, like PostureTracker, so one frame where
    the phone is covered does not end a call."""

    def __init__(self, window_s=1.5, hand_mode=None):
        self.window_s = window_s
        self.hand_mode = hand_mode
        self.history = {}
        self.current = {}

    def update(self, person, posture, things, t, talking=False):
        history = self.history.setdefault(person.track_id, deque())
        in_call = self.current.get(person.track_id) == ON_CALL
        history.append((t, classify_activity(person, posture, things, self.hand_mode, in_call, talking)))
        while history and t - history[0][0] > self.window_s:
            history.popleft()
        votes = [label for _, label in history]
        # ties to the most recent label -- deterministic, see PostureTracker
        self.current[person.track_id] = max(reversed(votes), key=votes.count)
        return self.current[person.track_id]

    def forget(self, track_id):
        self.history.pop(track_id, None)
        self.current.pop(track_id, None)
