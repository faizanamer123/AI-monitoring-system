"""
Keep the model library from reporting usage.

Ultralytics, which runs the YOLO models, sends anonymous usage events (the model, its speed, the
CPU, a hashed machine id) to Google Analytics unless its "sync" setting is off. This project says
that what the camera sees stays on the machine, so every place that loads a YOLO model calls
no_usage_events() right after importing it. Only the running process is affected; the user's own
Ultralytics settings file is left as it is.
"""


def no_usage_events():
    try:
        from ultralytics.utils import events
    except Exception:       # a version without this module: nothing of the kind to switch off
        return
    events.events.enabled = False
    events.events.events.clear()
