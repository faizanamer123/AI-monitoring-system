"""
Serve the web dashboard, and the monitor's event log to it, from this machine.

    python serve_dashboard.py                          # http://127.0.0.1:8000/dashboard/
    python serve_dashboard.py --runs ../results/runs   # the folder office_monitor.py --out wrote
    python serve_dashboard.py --port 8080 --host 0.0.0.0
    python serve_dashboard.py --checkins ../results/checkins   # checkin.py --out

Build the site once first:  cd web && npm install && npm run build

The dashboard polls /api/events every few seconds, so a monitor that is still running
shows up live: office_monitor.py commits every processed frame's events to events.db.
A row only lands when a stretch ends, so for the present tense it also polls /api/live,
the small files office_monitor.py rewrites while it runs (who is in view right now).

Endpoints that read (the database is opened with mode=ro and never written):
    /api/status              where the log is, whether it exists, its sessions, uploads
    /api/events?after=N      rows with rowid > N, oldest first, at most --page rows
    /api/live                each running source's view right now (<runs>/live/*.json)
    /api/checkins?after=N    door check-in rows after the first N (checkin.py's
                             checkins.csv); the snapshots of unknown visitors are counted,
                             never served
    /api/jobs                videos uploaded from the dashboard and how far each one got

and the ones that write, so the dashboard can process a video ("Process a video"):
    POST /api/refs?batch=<32 hex>&person=<name>&n=<0-9>
                             one reference photo (JPEG, PNG or WebP) of a person for the
                             check-in by name; staged under --uploads until the video comes
    POST /api/videos?name=clip.mp4&pace=1&features=posture,moments,...&refs=<batch>
                             the file as the request body; saved under --uploads and
                             processed: with checkin chosen, each person in the batch is
                             enrolled into a faces folder made for this video only and
                             checkin.py run reads the video into --checkins; then
                             office_monitor.py --video (--features) writes into --runs (with
                             --pace: at the video's own speed, like a live camera). The copy,
                             the photos and that faces folder are deleted once processed. One
                             video at a time. Without features: everything but the check-in.
    POST /api/jobs/<id>/cancel

Uploads are on only while the server listens on this machine (127.0.0.1) unless
--allow-uploads says otherwise, and only from the dashboard's own page: a request needs
the X-Roomlog header (a header other sites cannot send without asking first) and, when
the browser names its origin, this server's own.

Standard library only, so it serves the log without the model's environment. Processing
an uploaded video runs office_monitor.py with this same Python, so start the server from
the monitor's environment (.venv/bin/python) to use uploads. It binds to 127.0.0.1 by
default: the log is about people, so it is not offered to the network unless --host says so.
"""

import argparse
import csv
import json
import math
import re
import secrets
import shlex
import shutil
import signal
import sqlite3
import subprocess
import sys
import threading
import time
from collections import deque
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

REPO = Path(__file__).resolve().parent
# must match office.events.EventStore.COLUMNS (a test checks it); not imported, so this
# script needs neither torch nor OpenCV
COLUMNS = ("session", "source", "person", "kind", "label", "start", "end", "duration")
PAGE = 5000
# a running monitor rewrites its live file four times a second: this long without a write
# means it has stopped or hung; a file older than KEEP_S is an earlier run and not shown
STALE_S = 5.0
KEEP_S = 300.0
# checkin.py's header (a test checks it against the script)
CHECKIN_COLUMNS = ("time", "seconds", "name", "event", "similarity", "source")
# what OpenCV reads here; anything else is refused before a byte is written
VIDEO_TYPES = (".avi", ".m4v", ".mkv", ".mov", ".mp4", ".webm")
MAX_UPLOAD_MB = 4096
CHUNK = 1 << 20
LOG_LINES = 40
# an upload that sends nothing for this long is dropped, so a stalled browser cannot hold the
# one job slot; reads wait at most READ_S at a time so a cancel is seen at once
UPLOAD_IDLE_S = 30.0
READ_S = 1.0
# the names this machine answers to; any other Host is a page that pointed its own name here
LOCAL_NAMES = ("127.0.0.1", "localhost", "[::1]")
# what a processed video can look for (office_monitor.py --features, plus the door check-in).
# posture is the base of every monitor feature: it runs whenever any of them is chosen.
MONITOR_FEATURES = ("moments", "enter_exit", "computer", "phone", "calls", "conversations")
FEATURES = ("posture", *MONITOR_FEATURES, "checkin")
# reference photos for the check-in by name: per person, at least REF_MIN (the owner: "at
# least 3 or 4"), at most REF_MAX, each at most REF_MAX_MB; at most REF_PEOPLE people
REF_MIN, REF_MAX, REF_PEOPLE, REF_MAX_MB = 3, 10, 8, 12
REF_TYPES = {b"\xff\xd8\xff": ".jpg", b"\x89PNG": ".png"}     # and WebP (RIFF....WEBP)
REF_NAME = re.compile(r"[^\W\d_][\w .'-]{0,39}")          # starts with a letter
# a batch of photos whose video never came is deleted after this long
REFS_TTL_S = 3600.0
CHECKIN_SETUP = ("Check-in by name needs the face model runtime. In a terminal, in the project "
                 "folder: .venv/bin/python -m pip install onnxruntime==1.32.0, then restart the "
                 "dashboard. The face models (about 15 MB) download on first use.")


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--runs", default=str(REPO.parent / "results" / "runs"),
                        help="folder holding events.db (office_monitor.py --out)")
    parser.add_argument("--checkins", default=str(REPO.parent / "results" / "checkins"),
                        help="folder holding checkins.csv (checkin.py run --out)")
    parser.add_argument("--uploads", default=str(REPO.parent / "results" / "uploads"),
                        help="where an uploaded video waits while it is processed")
    parser.add_argument("--allow-uploads", action="store_true",
                        help="accept video uploads even when --host offers the server to the network")
    parser.add_argument("--keep-uploads", action="store_true",
                        help="keep an uploaded video after processing (default: delete the copy)")
    parser.add_argument("--max-upload-mb", type=int, default=MAX_UPLOAD_MB)
    parser.add_argument("--monitor", default=None,
                        help="command that processes a video, given --video and --out (default: "
                             "this Python running office_monitor.py; for tests)")
    parser.add_argument("--checkin", default=None,
                        help="command that enrolls faces and reads a video for check-ins (default: "
                             "this Python running checkin.py; for tests)")
    parser.add_argument("--site", default=str(REPO / "web" / "dist"),
                        help="the built website (npm run build in web/)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--page", type=int, default=PAGE, help="most rows per request")
    return parser.parse_args(argv)


class EventLogReader:
    """events.db, read-only. Opened per request: the monitor may create the file after
    the server starts, and SQLite handles one writer with many readers."""

    def __init__(self, runs, page=PAGE):
        self.db_path = Path(runs) / "events.db"
        self.page = page

    def _connect(self):
        uri = f"{self.db_path.resolve().as_uri()}?mode=ro"
        return sqlite3.connect(uri, uri=True, timeout=2.0)

    def status(self):
        info = {"runs": str(self.db_path.parent), "exists": self.db_path.is_file(),
                "rows": 0, "sessions": []}
        if not info["exists"]:
            return info
        with self._connect() as db:
            if not _has_events_table(db):
                return info
            info["rows"] = db.execute("SELECT COUNT(*) FROM events").fetchone()[0]
            info["sessions"] = [
                {"session": s, "rows": n, "sources": k}
                for s, n, k in db.execute(
                    "SELECT session, COUNT(*), COUNT(DISTINCT source) FROM events "
                    "GROUP BY session ORDER BY session DESC")]
        return info

    def events(self, after=0):
        """{"columns", "rows": [[rowid, *COLUMNS]], "last", "more"} for rowid > after."""
        empty = {"columns": ["id", *COLUMNS], "rows": [], "last": after, "more": False}
        if not self.db_path.is_file():
            return empty
        with self._connect() as db:
            if not _has_events_table(db):
                return empty
            rows = db.execute(
                'SELECT rowid, session, source, person, kind, label, start, "end", duration '
                "FROM events WHERE rowid > ? ORDER BY rowid LIMIT ?",
                (after, self.page + 1)).fetchall()
        more = len(rows) > self.page
        rows = rows[: self.page]
        return {"columns": ["id", *COLUMNS], "rows": [list(r) for r in rows],
                "last": rows[-1][0] if rows else after, "more": more}


class LiveReader:
    """<runs>/live/*.json, one per source, written by office_monitor.py while it runs."""

    def __init__(self, runs, clock=time.time):
        self.folder = Path(runs) / "live"
        self.clock = clock

    def read(self):
        now = self.clock()
        sources = []
        for path in sorted(self.folder.glob("*.json")) if self.folder.is_dir() else []:
            try:
                data = json.loads(path.read_text(errors="replace"))
                if not isinstance(data, dict):
                    continue
                age = now - float(data["updated"])
            except (OSError, ValueError, KeyError, TypeError):
                continue        # mid-rename, or not one of ours
            if not math.isfinite(age) or age > KEEP_S:
                continue
            data = _finite(data)
            data["source"] = str(data.get("source", ""))
            data["age"] = round(max(age, 0.0), 1)
            data["stale"] = data.get("state") != "running" or age > STALE_S
            sources.append(data)
        sources.sort(key=lambda d: (d["stale"], d["source"]))
        return {"now": round(now, 3), "folder": str(self.folder), "sources": sources}


class CheckinReader:
    """checkin.py's checkins.csv, read-only. Rows are only ever appended, so a row count is
    a cursor; a shorter file than the cursor means it was replaced, and all of it is sent."""

    def __init__(self, folder):
        self.folder = Path(folder)
        self.path = self.folder / "checkins.csv"

    def read(self, after=0):
        info = {"path": str(self.path), "exists": self.path.is_file(),
                "columns": list(CHECKIN_COLUMNS), "rows": [], "last": 0, "reset": False,
                "unknown_snapshots": 0}
        unknown = self.folder / "unknown"
        if unknown.is_dir():
            info["unknown_snapshots"] = sum(1 for p in unknown.iterdir() if p.suffix.lower() == ".jpg")
        if not info["exists"]:
            return info
        with open(self.path, newline="", encoding="utf-8", errors="replace") as f:
            rows = list(csv.reader(f))
        if not rows or tuple(rows[0]) != CHECKIN_COLUMNS:
            info["error"] = "not a checkin.py log"
            return info
        rows = [r for r in rows[1:] if len(r) == len(CHECKIN_COLUMNS)]
        if after > len(rows):
            after, info["reset"] = 0, True
        info["rows"] = [[time_, _number(seconds), name, event, _number(similarity), source]
                        for time_, seconds, name, event, similarity, source in rows[after:]]
        info["last"] = len(rows)
        return info


class Busy(Exception):
    pass


def loopback(host):
    return host in ("localhost", "::1") or host.startswith("127.")


class Jobs:
    """Videos uploaded from the dashboard, processed one at a time by office_monitor.py.

    The monitor writes the same events.db and live/<name>.json as any other run, so the
    dashboard follows a processed video exactly as it follows a camera."""

    def __init__(self, runs, uploads, monitor=None, enabled=True, reason=None, keep=False,
                 max_mb=MAX_UPLOAD_MB, checkin=None, checkins=None):
        self.runs, self.uploads = Path(runs), Path(uploads)
        self.monitor = list(monitor) if monitor else [sys.executable, "-u", str(REPO / "office_monitor.py")]
        self.checkin = list(checkin) if checkin else [sys.executable, "-u", str(REPO / "checkin.py")]
        self.checkins = Path(checkins) if checkins is not None else self.runs.parent / "checkins"
        self.keep, self.max_mb = keep, max_mb
        self.lock = threading.Lock()
        self.jobs, self.order = {}, []
        self.proc = None
        self.enabled, self.reason = enabled, (None if enabled else reason)
        self.state = "off" if not enabled else "ready" if monitor else "checking"
        # the check-in by name needs the face runtime, which the monitor does not
        self.checkin_ok = None if enabled and not checkin else bool(checkin)
        self.checkin_reason = None if checkin or enabled else self.reason
        if self.state == "checking" or self.checkin_ok is None:
            threading.Thread(target=self._check, daemon=True).start()

    @staticmethod
    def _imports(modules):
        try:
            r = subprocess.run([sys.executable, "-c", f"import {modules}"], cwd=REPO,
                               capture_output=True, text=True, timeout=300)
            return r.returncode == 0, (r.stderr.strip().splitlines() or ["unknown error"])[-1]
        except (OSError, subprocess.TimeoutExpired) as err:
            return False, str(err)

    def _check(self):
        """Can this Python run the monitor, and the check-in? Checked once, in the background:
        importing the model libraries takes seconds and the server should answer at once."""
        if self.state == "checking":
            ok, why = self._imports("cv2, ultralytics")
            with self.lock:
                self.state = "ready" if ok else "unavailable"
                if not ok:
                    self.reason = (f"This Python cannot run the monitor ({why}). Start serve_dashboard.py "
                                   "with the monitor's environment, for example .venv/bin/python serve_dashboard.py.")
        if self.checkin_ok is None:
            ok, _ = self._imports("cv2, numpy, onnxruntime")
            with self.lock:
                self.checkin_ok, self.checkin_reason = ok, None if ok else CHECKIN_SETUP

    def status(self):
        with self.lock:
            return self._status()

    def _status(self):
        busy = any(j["status"] in ("uploading", "running") for j in self.jobs.values())
        return {"enabled": self.state == "ready", "state": self.state, "reason": self.reason,
                "max_mb": self.max_mb, "types": list(VIDEO_TYPES), "busy": busy,
                "features": list(FEATURES),
                "checkin": {"available": bool(self.checkin_ok) and self.state == "ready",
                            "checking": self.checkin_ok is None, "reason": self.checkin_reason,
                            "min_photos": REF_MIN, "max_photos": REF_MAX, "max_people": REF_PEOPLE,
                            "max_mb": REF_MAX_MB}}

    def list(self):
        with self.lock:
            return {**self._status(), "jobs": [self._public(self.jobs[i]) for i in self.order[-10:]]}

    @staticmethod
    def _public(job):
        return {k: (list(v) if k in ("log", "people", "features") and v is not None else v)
                for k, v in job.items() if k not in ("path", "cancel", "refs")}

    def begin(self, name, size, pace, features=None, refs=None):
        """A new job for an upload about to arrive, or Busy while another one is in hand.
        features: what to look for (None: everything but the check-in); refs: the staged
        reference photos' folder, one subfolder per person, for the check-in."""
        stem = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(name).stem).strip("._-")[:60] or "video"
        people = sorted(p.name for p in refs.iterdir() if p.is_dir()) if refs else []
        with self.lock:
            if self._status()["busy"]:
                raise Busy()
            job_id = secrets.token_hex(4)
            folder = self.uploads / job_id
            job = {"id": job_id, "name": Path(name).name[:120], "source": stem, "size": size,
                   "pace": bool(pace), "status": "uploading", "stage": "uploading",
                   "features": list(features) if features is not None else None, "people": people,
                   "created": round(time.time(), 3),
                   "started": None, "ended": None, "code": None, "error": None,
                   "log": deque(maxlen=LOG_LINES), "path": folder / f"{stem}{Path(name).suffix.lower()}",
                   "refs": refs, "cancel": False}
            self.jobs[job_id] = job
            self.order.append(job_id)
        folder.mkdir(parents=True, exist_ok=True)
        return job

    def fail(self, job, error, status="failed"):
        with self.lock:
            job.update(status=status, stage=status, error=error, ended=round(time.time(), 3))
        self._clean(job)

    def start(self, job):
        if job["cancel"]:
            return self.fail(job, None, "cancelled")
        threading.Thread(target=self._run, args=(job,), daemon=True).start()

    def sweep(self):
        """Copies left by a server that was stopped mid-job (a crash, a kill): no job owns them now."""
        if self.keep or not self.uploads.is_dir():
            return
        for folder in self.uploads.iterdir():
            if folder.is_dir() and re.fullmatch(r"[0-9a-f]{8}|refs-[0-9a-f]{32}", folder.name):
                shutil.rmtree(folder, ignore_errors=True)

    def refs_folder(self, batch):
        return self.uploads / f"refs-{batch}"

    def drop_stale_refs(self):
        """Photos staged for a video that never came: deleted after REFS_TTL_S."""
        if self.keep or not self.uploads.is_dir():
            return
        for folder in self.uploads.glob("refs-*"):
            try:
                old = time.time() - folder.stat().st_mtime > REFS_TTL_S
            except OSError:
                continue
            if old and folder.is_dir():
                shutil.rmtree(folder, ignore_errors=True)

    def _run(self, job):
        """The chosen features, one step after another: learn the faces and read the video for
        check-ins (fast), then the monitor (at the video's own speed with --pace, so the
        dashboard follows it live and the door check-ins are already there)."""
        features = job["features"]
        chosen = set(MONITOR_FEATURES) | {"posture"} if features is None else set(features)
        with self.lock:
            job.update(status="running", started=round(time.time(), 3))
        steps = []
        if "checkin" in chosen:
            faces = job["path"].parent / "faces"
            for person in job["people"]:
                steps.append(("enrolling", [*self.checkin, "--faces", str(faces), "enroll", "--name", person,
                                            "--images", str(job["refs"] / person)], "the check-in"))
            steps.append(("checking in", [*self.checkin, "--faces", str(faces), "run",
                                          "--video", str(job["path"]), "--out", str(self.checkins)],
                          "the check-in"))
        looks = sorted(chosen & set(MONITOR_FEATURES))
        if "posture" in chosen or looks:
            cmd = [*self.monitor, "--video", str(job["path"]), "--out", str(self.runs)]
            if job["pace"]:
                cmd.append("--pace")
            if features is not None:
                cmd += ["--features", ",".join(looks) or "posture"]
            steps.append(("processing", cmd, "the monitor"))
        code = 0
        for stage, cmd, what in steps:
            code = self._step(job, stage, cmd, what)
            if code != 0 or job["cancel"]:
                break
        with self.lock:
            status = "cancelled" if job["cancel"] else "done" if code == 0 else "failed"
            if status == "failed" and job["error"] is None:
                last = next((l for l in reversed(job["log"]) if l.strip()), "")
                job["error"] = last or f"it stopped with code {code}"
            job.update(status=status, stage=status, code=code, ended=round(time.time(), 3))
        self._clean(job)

    def _step(self, job, stage, cmd, what):
        """One process of the job, its output kept in the job's log. Its exit code."""
        try:
            proc = subprocess.Popen(cmd, cwd=REPO, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                    text=True, bufsize=1, errors="replace")
        except OSError as err:
            with self.lock:
                job["error"] = f"could not start {what}: {err}"
            return -1
        with self.lock:
            self.proc = proc
            job["stage"] = stage
        if job["cancel"]:       # cancelled between two steps
            self._stop(proc)
        for line in proc.stdout:
            line = line.rstrip()
            if line:
                with self.lock:     # read by /api/jobs from another thread
                    job["log"].append(line[:300])
        code = proc.wait()
        with self.lock:
            self.proc = None
        return code

    def cancel(self, job_id):
        with self.lock:
            job = self.jobs.get(job_id)
            if job is None:
                return None
            job["cancel"] = True
            proc = self.proc if job["status"] == "running" else None
            # an upload still arriving stops at its next read (at most READ_S away)
        if proc is not None:
            threading.Thread(target=self._stop, args=(proc,), daemon=True).start()
        return job

    @staticmethod
    def _stop(proc, wait=8.0):
        # Ctrl+C first, so the monitor writes what it has and marks its live view stopped
        try:
            proc.send_signal(signal.SIGINT)
            proc.wait(timeout=wait)
        except subprocess.TimeoutExpired:
            proc.kill()
        except OSError:
            pass

    def shutdown(self):
        with self.lock:
            proc = self.proc
        if proc is not None:
            self._stop(proc, wait=5.0)

    def _clean(self, job):
        """The uploaded copy goes once processed, with the reference photos and the faces
        folder made for it: the log keeps rows, never frames or faces."""
        if not self.keep:
            shutil.rmtree(job["path"].parent, ignore_errors=True)
            if job.get("refs"):
                shutil.rmtree(job["refs"], ignore_errors=True)


def _finite(value):
    """NaN and infinity are not JSON a browser can read: they become null."""
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, dict):
        return {k: _finite(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_finite(v) for v in value]
    return value


def _number(text):
    try:
        return float(text)
    except ValueError:
        return None


def _has_events_table(db):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='events'"
                      ).fetchone() is not None


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".txt": "text/plain; charset=utf-8"}
    def __init__(self, *args, reader, live=None, checkins=None, jobs=None, **kwargs):
        self.reader = reader
        self.live = live
        self.checkins = checkins
        self.jobs = jobs
        super().__init__(*args, **kwargs)

    def _host_ok(self):
        """While the server listens only on this machine, answer only requests that name it. A
        web page whose own domain has been pointed at 127.0.0.1 (DNS rebinding) would otherwise
        be treated as this dashboard and could read the log or start a video."""
        if not getattr(self.server, "local_only", False):
            return True
        host = (self.headers.get("Host") or "").strip().lower()
        name = host.split("]")[0] + "]" if host.startswith("[") else host.rsplit(":", 1)[0]
        if name in LOCAL_NAMES:
            return True
        self.send_error(421, "Misdirected request: this dashboard answers only to 127.0.0.1 or localhost")
        return False

    def do_HEAD(self):
        if self._host_ok():
            super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404, "Not found")     # never list a folder of the built site
        return None

    def do_GET(self):
        if not self._host_ok():
            return
        url = urlparse(self.path)
        if url.path == "/api/status":
            info = self.reader.status()
            info["uploads"] = self.jobs.status() if self.jobs else {"enabled": False, "state": "off"}
            return self._json(info)
        if url.path == "/api/jobs" and self.jobs is not None:
            return self._json(self.jobs.list())
        if url.path == "/api/events":
            try:
                after = int(parse_qs(url.query).get("after", ["0"])[0])
            except ValueError:
                return self._json({"error": "after must be an integer"}, 400)
            return self._json(self.reader.events(min(max(after, 0), 1 << 62)))
        if url.path == "/api/live" and self.live is not None:
            return self._json(self.live.read())
        if url.path == "/api/checkins" and self.checkins is not None:
            try:
                after = int(parse_qs(url.query).get("after", ["0"])[0])
            except ValueError:
                return self._json({"error": "after must be an integer"}, 400)
            return self._json(self.checkins.read(min(max(after, 0), 1 << 62)))
        if url.path.startswith("/api/"):
            return self._json({"error": "not found"}, 404)
        return super().do_GET()

    def do_POST(self):
        if not self._host_ok():
            return
        url = urlparse(self.path)
        if self.jobs is None or not url.path.startswith("/api/"):
            return self._json({"error": "not found"}, 404)
        if not self._from_dashboard():
            return self._json({"error": "uploads are taken only from this dashboard's own page"}, 403)
        if url.path == "/api/videos":
            return self._upload(url)
        if url.path == "/api/refs":
            return self._ref(url)
        match = re.fullmatch(r"/api/jobs/([0-9a-f]{8})/cancel", url.path)
        if match:
            job = self.jobs.cancel(match.group(1))
            return self._json(Jobs._public(job) if job else {"error": "no such job"}, 200 if job else 404)
        return self._json({"error": "not found"}, 404)

    def _from_dashboard(self):
        """Another site can make a browser post a form here, but not with a custom header
        (that needs a preflight this server never answers), and the browser names its origin."""
        if self.headers.get("X-Roomlog") != "1":
            return False
        origin = self.headers.get("Origin")
        return origin is None or origin == f"http://{self.headers.get('Host', '')}"

    def _ref(self, url):
        """One reference photo of one person, staged until its video arrives."""
        status = self.jobs.status()
        if not status["enabled"]:
            return self._json({"error": status["reason"] or "video uploads are not available here"}, 503)
        if not status["checkin"]["available"]:
            return self._json({"error": status["checkin"]["reason"] or "check-in is not available here"}, 503)
        query = parse_qs(url.query)
        batch, person = query.get("batch", [""])[0], query.get("person", [""])[0].strip()
        n = query.get("n", [""])[0]
        if not re.fullmatch(r"[0-9a-f]{32}", batch):
            return self._json({"error": "batch must be 32 hexadecimal characters"}, 400)
        if not REF_NAME.fullmatch(person) or person.strip(". ") != person:
            return self._json({"error": "a name is 1 to 40 letters, digits, spaces, dots, dashes or "
                                        "apostrophes, starting with a letter"}, 400)
        if not n.isdigit() or int(n) >= REF_MAX:
            return self._json({"error": f"at most {REF_MAX} photos per person"}, 400)
        length = self.headers.get("Content-Length", "")
        if not length.isdigit() or int(length) <= 0:
            return self._json({"error": "the photo is empty or has no Content-Length"}, 400)
        if int(length) > REF_MAX_MB << 20:
            return self._json({"error": f"a photo is at most {REF_MAX_MB} MB"}, 413)
        self.connection.settimeout(UPLOAD_IDLE_S)
        try:
            data = self.rfile.read(int(length))
        except (OSError, TimeoutError):
            self.close_connection = True
            return self._json({"error": "the photo did not arrive"}, 400)
        if len(data) < int(length):
            self.close_connection = True
            return self._json({"error": "the photo did not arrive"}, 400)
        kind = next((ext for magic, ext in REF_TYPES.items() if data.startswith(magic)), None)
        if kind is None and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            kind = ".webp"
        if kind is None:
            return self._json({"error": "a photo must be a JPEG, PNG or WebP image"}, 415)
        self.jobs.drop_stale_refs()
        folder = self.jobs.refs_folder(batch)
        people = {p.name for p in folder.iterdir() if p.is_dir()} if folder.is_dir() else set()
        if person not in people and len(people) >= REF_PEOPLE:
            return self._json({"error": f"at most {REF_PEOPLE} people per video"}, 400)
        target = folder / person
        target.mkdir(parents=True, exist_ok=True)
        for old in target.glob(f"{int(n)}.*"):      # a photo sent again replaces the first
            old.unlink(missing_ok=True)
        (target / f"{int(n)}{kind}").write_bytes(data)
        return self._json({"ok": True, "batch": batch, "person": person, "n": int(n)}, 201)

    def _choices(self, query):
        """The features and the staged photos a video asked for: (features, refs folder,
        error). No features: everything but the check-in, as before there was a choice."""
        raw = query.get("features", [None])[0]
        if raw is None:
            return None, None, None
        features = [f for f in dict.fromkeys(x.strip() for x in raw.split(",")) if f]
        unknown = [f for f in features if f not in FEATURES]
        if unknown:
            return None, None, f"unknown feature {', '.join(unknown)}; choose from {', '.join(FEATURES)}"
        if not features:
            return None, None, "choose at least one thing to look for"
        if "checkin" not in features:
            return features, None, None
        checkin = self.jobs.status()["checkin"]
        if not checkin["available"]:
            return None, None, checkin["reason"] or "check-in is not available here"
        batch = query.get("refs", [""])[0]
        folder = self.jobs.refs_folder(batch) if re.fullmatch(r"[0-9a-f]{32}", batch) else None
        people = sorted(p for p in folder.iterdir() if p.is_dir()) if folder and folder.is_dir() else []
        if not people:
            return None, None, "check-in by name needs photos of at least one person"
        short = [p.name for p in people if sum(1 for _ in p.iterdir()) < REF_MIN]
        if short:
            return None, None, (f"{', '.join(short)}: each person needs at least {REF_MIN} photos "
                                "(4 is better): a clear face, one person per photo")
        return features, folder, None

    def _upload(self, url):
        status = self.jobs.status()
        if not status["enabled"]:
            return self._json({"error": status["reason"] or "video uploads are not available here"}, 503)
        query = parse_qs(url.query)
        name = query.get("name", [""])[0]
        if Path(name).suffix.lower() not in VIDEO_TYPES:
            return self._json({"error": f"not a video this monitor reads ({', '.join(VIDEO_TYPES)})"}, 400)
        features, refs, problem = self._choices(query)
        if problem:
            return self._json({"error": problem}, 400)
        length = self.headers.get("Content-Length", "")
        if not length.isdigit():
            return self._json({"error": "the upload needs a Content-Length"}, 411)
        size = int(length)
        if size <= 0:
            return self._json({"error": "the file is empty"}, 400)
        if size > self.jobs.max_mb * (1 << 20):
            return self._json({"error": f"larger than {self.jobs.max_mb} MB"}, 413)
        self.jobs.uploads.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(self.jobs.uploads).free < size + (256 << 20):
            return self._json({"error": "not enough free disk space for this video"}, 507)
        try:
            job = self.jobs.begin(name, size, query.get("pace", ["0"])[0] == "1", features, refs)
        except Busy:
            return self._json({"error": "a video is already being processed; wait for it or cancel it"}, 409)
        written, quiet = 0, time.monotonic()
        self.connection.settimeout(READ_S)
        try:
            with open(job["path"], "wb") as out:
                while written < size and not job["cancel"]:
                    try:
                        chunk = self.rfile.read1(min(CHUNK, size - written))
                    except TimeoutError:
                        if time.monotonic() - quiet > UPLOAD_IDLE_S:
                            break
                        continue
                    if not chunk:
                        break
                    out.write(chunk)
                    written += len(chunk)
                    quiet = time.monotonic()
        except OSError as err:
            self.jobs.fail(job, f"the upload could not be saved: {err}")
            self.close_connection = True
            return self._json({"error": job["error"]}, 500)
        if job["cancel"]:
            self.jobs.fail(job, None, "cancelled")
            self.close_connection = True
            return self._json({"error": "cancelled"}, 409)
        if written < size:
            self.jobs.fail(job, "the upload stopped before the whole file arrived", "cancelled")
            self.close_connection = True
            return self._json({"error": job["error"]}, 400)
        self.jobs.start(job)
        return self._json(Jobs._public(job), 202)
    def end_headers(self):
        # pages are revalidated on every load, so a rebuilt site shows at once instead of a copy
        # the browser kept; Astro's /_astro/ files carry a content hash and can be kept for good.
        # /api/ answers set their own no-store.
        if not self.path.startswith("/api/"):
            hashed = self.path.startswith("/_astro/")
            self.send_header("Cache-Control", "public, max-age=31536000, immutable" if hashed else "no-cache")
        # no MIME guessing, no framing by another site, no full URLs leaked to other origins
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
        self.send_header("Referrer-Policy", "same-origin")
        super().end_headers()

    def _json(self, payload, code=200):
        body = json.dumps(_finite(payload), allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        # the dashboard polls every second or two; logging each poll buries real errors
        if not self.path.startswith(("/api/events", "/api/live", "/api/checkins", "/api/jobs")):
            super().log_message(fmt, *args)


def make_server(runs, site, host="127.0.0.1", port=8000, page=PAGE, checkins=None, uploads=None,
                monitor=None, allow_uploads=False, keep_uploads=False, max_upload_mb=MAX_UPLOAD_MB,
                checkin=None):
    checkins = Path(checkins) if checkins is not None else Path(runs).parent / "checkins"
    uploads = Path(uploads) if uploads is not None else Path(runs).parent / "uploads"
    on = allow_uploads or loopback(host)
    jobs = Jobs(runs, uploads, monitor, enabled=on, keep=keep_uploads, max_mb=max_upload_mb,
                reason=None if on else "Video uploads are off because this dashboard is offered to the "
                                       "network (--host); start it with --allow-uploads to turn them on.",
                checkin=checkin, checkins=checkins)
    handler = partial(Handler, reader=EventLogReader(runs, page), live=LiveReader(runs),
                      checkins=CheckinReader(checkins), jobs=jobs, directory=str(site))
    server = ThreadingHTTPServer((host, port), handler)
    server.jobs = jobs
    server.local_only = loopback(host)
    jobs.sweep()
    return server


def main(argv=None):
    args = parse_args(argv)
    site = Path(args.site)
    if not (site / "index.html").is_file():
        raise SystemExit(f"no built site at {site}; run: cd web && npm install && npm run build")
    server = make_server(args.runs, site, args.host, args.port, args.page, args.checkins, args.uploads,
                         shlex.split(args.monitor) if args.monitor else None, args.allow_uploads,
                         args.keep_uploads, args.max_upload_mb,
                         shlex.split(args.checkin) if args.checkin else None)
    db = Path(args.runs) / "events.db"
    log = Path(args.checkins) / "checkins.csv"
    print(f"dashboard:  http://{args.host}:{server.server_port}/dashboard/")
    print(f"event log:  {db}" + ("" if db.is_file() else "  (not there yet; waiting for a run)"))
    print(f"check-ins:  {log}" + ("" if log.is_file() else "  (none yet; checkin.py run writes it)"),
          flush=True)
    if not loopback(args.host):
        print("warning: the dashboard is offered to the network with no login: anyone who can reach "
              f"{args.host}:{server.server_port} can read the log and the door check-in names", flush=True)

    # a polite stop (kill, a closed terminal) shuts the monitor down and deletes its copy, like Ctrl+C
    def stop(signum, frame):
        raise KeyboardInterrupt
    for name in ("SIGTERM", "SIGHUP"):
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), stop)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.jobs.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
