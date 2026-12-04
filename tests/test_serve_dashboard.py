"""
The dashboard server: it reads the monitor's own events.db and serves it as JSON.

The database here is written by office.events.EventStore itself, not a hand-made copy,
so a change to the monitor's log format breaks these tests instead of the dashboard.

Run:  python -m pytest tests/test_serve_dashboard.py -v
"""

import json
import sqlite3
import threading
from urllib.request import urlopen

import pytest

from office.events import Event, EventStore
from office.live import LiveState
from serve_dashboard import (CHECKIN_COLUMNS, COLUMNS, KEEP_S, STALE_S, CheckinReader,
                             EventLogReader, LiveReader, loopback, make_server)


def write_run(out, session, events):
    store = EventStore(out, session=session)
    store.write(events)
    store.close()


EVENTS = [
    Event("cam1", 1, "appeared", "edge", 0.0, 0.0),
    Event("cam1", 1, "change", "enter", 0.0, 0.0),
    Event("cam1", 1, "posture", "sitting", 0.5, 40.0),
    Event("cam1", 1, "activity", "working", 2.0, 30.0),
    Event("cam1", 1, "left", "inside", 41.0, 41.0),
]


def test_columns_match_the_monitors_log():
    assert COLUMNS == EventStore.COLUMNS


def test_missing_log_is_empty_not_an_error(tmp_path):
    reader = EventLogReader(tmp_path)
    assert reader.status()["exists"] is False
    assert reader.events()["rows"] == []


def test_rows_come_back_in_order_with_the_monitors_values(tmp_path):
    write_run(tmp_path, "20261113-090000", EVENTS)
    page = EventLogReader(tmp_path).events()
    assert page["columns"] == ["id", *COLUMNS]
    assert [r[4] for r in page["rows"]] == ["appeared", "change", "posture", "activity", "left"]
    sitting = page["rows"][2]
    assert sitting[1:] == ["20261113-090000", "cam1", 1, "posture", "sitting", 0.5, 40.0, 39.5]
    assert page["last"] == page["rows"][-1][0] and page["more"] is False


def test_after_returns_only_new_rows_so_a_live_run_can_be_followed(tmp_path):
    write_run(tmp_path, "20261113-090000", EVENTS[:2])
    reader = EventLogReader(tmp_path)
    first = reader.events()
    write_run(tmp_path, "20261113-090000", EVENTS[2:])
    second = reader.events(after=first["last"])
    assert [r[5] for r in second["rows"]] == ["sitting", "working", "inside"]
    assert reader.events(after=second["last"])["rows"] == []


def test_paging_reports_more(tmp_path):
    write_run(tmp_path, "s", EVENTS)
    page = EventLogReader(tmp_path, page=2).events()
    assert len(page["rows"]) == 2 and page["more"] is True


def test_status_lists_sessions_newest_first(tmp_path):
    write_run(tmp_path, "20261112-080000", EVENTS[:1])
    write_run(tmp_path, "20261113-090000", EVENTS)
    status = EventLogReader(tmp_path).status()
    assert status["rows"] == 6
    assert [s["session"] for s in status["sessions"]] == ["20261113-090000", "20261112-080000"]


def test_reader_never_writes(tmp_path):
    write_run(tmp_path, "s", EVENTS)
    reader = EventLogReader(tmp_path)
    with pytest.raises(sqlite3.OperationalError):
        with reader._connect() as db:
            db.execute("DELETE FROM events")


@pytest.fixture
def server(tmp_path):
    site = tmp_path / "site"
    (site / "dashboard").mkdir(parents=True)
    (site / "index.html").write_text("<h1>home</h1>")
    (site / "dashboard" / "index.html").write_text("<h1>dashboard</h1>")
    runs = tmp_path / "runs"
    runs.mkdir()
    write_run(runs, "s", EVENTS)
    srv = make_server(runs, site, port=0)
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()
    srv.server_close()


def get(url):
    with urlopen(url, timeout=5) as response:
        return response.status, response.headers.get("Content-Type"), response.read()


def test_http_serves_api_and_site(server):
    status, kind, body = get(f"{server}/api/events?after=0")
    assert status == 200 and kind == "application/json"
    assert len(json.loads(body)["rows"]) == len(EVENTS)
    assert b"dashboard" in get(f"{server}/dashboard/")[2]


def test_http_rejects_a_bad_cursor(server):
    from urllib.error import HTTPError
    with pytest.raises(HTTPError) as err:
        get(f"{server}/api/events?after=abc")
    assert err.value.code == 400


def test_pages_are_revalidated_and_hashed_assets_cached(server):
    with urlopen(f"{server}/dashboard/", timeout=5) as response:
        assert response.headers.get("Cache-Control") == "no-cache"
    with urlopen(f"{server}/api/status", timeout=5) as response:
        assert response.headers.get("Cache-Control") == "no-store"



# --- the live view and the door check-ins --------------------------------------------------

class Clock:
    def __init__(self, now=5000.0):
        self.now = now

    def __call__(self):
        return self.now


def test_live_lists_each_running_source_and_marks_a_silent_one_stale(tmp_path):
    clock = Clock()
    for name in ("camera0", "camera1"):
        view = LiveState(tmp_path, name, "s", camera=True, clock=clock)
        view.write(1.0, [{"id": 3, "posture": "sitting", "box": (0, 0, 50, 100), "points": None}],
                   (100, 100))
    clock.now += 1.0
    LiveState(tmp_path, "camera1", "s", camera=True, clock=Clock(clock.now - STALE_S - 2)).write(
        1.0, [], (100, 100))
    sources = LiveReader(tmp_path, clock=clock).read()["sources"]
    assert [(d["source"], d["stale"]) for d in sources] == [("camera0", False), ("camera1", True)]
    assert sources[0]["people"][0]["box"] == [0.0, 0.0, 0.5, 1.0]
    assert sources[0]["age"] == 1.0


def test_live_says_stopped_and_drops_old_runs_and_broken_files(tmp_path):
    clock = Clock()
    LiveState(tmp_path, "ended", "s", camera=False, clock=clock).stop(12.0)
    LiveState(tmp_path, "old", "s", camera=False, clock=Clock(clock.now - KEEP_S - 1)).stop()
    (tmp_path / "live" / "half.json").write_text('{"source": "half", "upd')
    sources = LiveReader(tmp_path, clock=clock).read()["sources"]
    assert [(d["source"], d["state"], d["stale"]) for d in sources] == [("ended", "stopped", True)]
    assert LiveReader(tmp_path / "nowhere").read()["sources"] == []


def write_checkins(folder, rows):
    import csv
    folder.mkdir(parents=True, exist_ok=True)
    new = not (folder / "checkins.csv").is_file()
    with open(folder / "checkins.csv", "a", newline="") as f:
        out = csv.writer(f)
        if new:
            out.writerow(CHECKIN_COLUMNS)
        out.writerows(rows)


CHECKINS = [
    ["2026-12-02T09:01:12", "4.0", "Ali", "check_in", "0.61", "camera0"],
    ["2026-12-02T09:03:40", "152.5", "unknown", "unknown", "0.22", "camera0"],
    ["2026-12-02T09:20:02", "1134.0", "Ali", "check_out", "", "camera0"],
]


def test_checkin_columns_match_the_script():
    from pathlib import Path
    source = (Path(__file__).resolve().parents[1] / "checkin.py").read_text()
    assert "writer.writerow([" + ", ".join(f'"{c}"' for c in CHECKIN_COLUMNS) + "])" in source


def test_checkins_follow_the_log_with_a_cursor(tmp_path):
    reader = CheckinReader(tmp_path)
    assert reader.read()["exists"] is False and reader.read()["rows"] == []
    write_checkins(tmp_path, CHECKINS[:2])
    (tmp_path / "unknown").mkdir()
    (tmp_path / "unknown" / "20261202-090340.jpg").write_bytes(b"x")
    first = reader.read()
    assert first["rows"][0] == ["2026-12-02T09:01:12", 4.0, "Ali", "check_in", 0.61, "camera0"]
    assert first["last"] == 2 and first["unknown_snapshots"] == 1
    write_checkins(tmp_path, CHECKINS[2:])
    second = reader.read(after=first["last"])
    assert [r[3] for r in second["rows"]] == ["check_out"] and second["rows"][0][4] is None
    assert reader.read(after=9)["reset"] is True


def test_a_csv_that_is_not_a_checkin_log_is_refused(tmp_path):
    (tmp_path / "checkins.csv").write_text("a,b\n1,2\n")
    info = CheckinReader(tmp_path).read()
    assert info["rows"] == [] and "error" in info


def test_http_serves_live_and_checkins(server):
    status, kind, body = get(f"{server}/api/live")
    assert status == 200 and kind == "application/json" and json.loads(body)["sources"] == []
    status, kind, body = get(f"{server}/api/checkins?after=0")
    assert status == 200 and json.loads(body)["exists"] is False


# --- a video uploaded from the dashboard ------------------------------------------------------

import sys  # noqa: E402
from pathlib import Path  # noqa: E402
import time  # noqa: E402
from urllib.request import Request  # noqa: E402

# stands in for office_monitor.py: records its arguments, writes one event the way the monitor
# does, and prints a line (so a test never needs the model)
FAKE_MONITOR = """
import json, sys, time
from pathlib import Path
sys.path.insert(0, sys.argv[1])
args = sys.argv[2:]
video, out = Path(args[args.index('--video') + 1]), Path(args[args.index('--out') + 1])
(out / 'monitor-args.json').write_text(json.dumps({'args': args, 'size': video.stat().st_size}))
if 'slow' in video.name:
    time.sleep(3)
if 'broken' in video.name:
    print('could not open the video', flush=True)
    sys.exit(2)
from office.events import Event, EventStore
store = EventStore(out, session='20261202-120000')
store.write([Event(video.stem, 1, 'appeared', 'edge', 0.0, 0.0)])
store.close()
print(video.stem + ': 10 frames', flush=True)
"""


@pytest.fixture
def upload_server(tmp_path):
    site = tmp_path / "site"
    (site / "dashboard").mkdir(parents=True)
    (site / "index.html").write_text("home")
    runs = tmp_path / "runs"
    runs.mkdir()
    script = tmp_path / "fake_monitor.py"
    script.write_text(FAKE_MONITOR)
    repo = str(Path(__file__).resolve().parents[1])
    srv = make_server(runs, site, port=0, uploads=tmp_path / "uploads",
                      monitor=[sys.executable, str(script), repo])
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{srv.server_port}", tmp_path
    srv.jobs.shutdown()
    srv.shutdown()
    srv.server_close()


def post(url, body=b"", headers=None):
    from urllib.error import HTTPError
    req = Request(url, data=body, method="POST", headers={"Content-Type": "application/octet-stream", **(headers or {})})
    try:
        with urlopen(req, timeout=10) as response:
            return response.status, json.loads(response.read())
    except HTTPError as err:
        return err.code, json.loads(err.read())


def wait_for(base, job_id, status, seconds=15):
    for _ in range(int(seconds * 10)):
        jobs = {j["id"]: j for j in json.loads(get(f"{base}/api/jobs")[2])["jobs"]}
        if jobs.get(job_id, {}).get("status") == status:
            return jobs[job_id]
        time.sleep(0.1)
    raise AssertionError(f"{job_id} never reached {status}: {jobs.get(job_id)}")


def test_an_uploaded_video_is_processed_into_the_log_and_its_copy_deleted(upload_server):
    base, tmp = upload_server
    status = json.loads(get(f"{base}/api/status")[2])
    assert status["uploads"]["enabled"] is True and status["uploads"]["state"] == "ready"
    code, job = post(f"{base}/api/videos?name=Door%20clip.mp4&pace=1", b"x" * 2048, {"X-Roomlog": "1"})
    assert code == 202 and job["source"] == "Door_clip" and job["pace"] is True
    done = wait_for(base, job["id"], "done")
    assert done["code"] == 0 and done["log"] == ["Door_clip: 10 frames"]
    sent = json.loads((tmp / "runs" / "monitor-args.json").read_text())
    assert sent["size"] == 2048 and "--pace" in sent["args"]
    assert sent["args"][sent["args"].index("--out") + 1] == str(tmp / "runs")
    assert not any((tmp / "uploads").iterdir()), "the uploaded copy is deleted after processing"
    rows = json.loads(get(f"{base}/api/events?after=0")[2])["rows"]
    assert [r[2] for r in rows] == ["Door_clip"]


def test_uploads_come_only_from_the_dashboard_and_only_as_videos(upload_server):
    base, _ = upload_server
    assert post(f"{base}/api/videos?name=a.mp4", b"x")[0] == 403                       # no header
    assert post(f"{base}/api/videos?name=a.mp4", b"x", {"X-Roomlog": "1", "Origin": "http://evil.example"})[0] == 403
    assert post(f"{base}/api/videos?name=notes.txt", b"x", {"X-Roomlog": "1"})[0] == 400
    assert post(f"{base}/api/videos?name=a.mp4", b"", {"X-Roomlog": "1"})[0] == 400      # empty


def test_one_video_at_a_time_and_a_failure_says_why(upload_server):
    base, _ = upload_server
    code, slow = post(f"{base}/api/videos?name=slow.mp4", b"x", {"X-Roomlog": "1"})
    assert code == 202
    assert post(f"{base}/api/videos?name=other.mp4", b"x", {"X-Roomlog": "1"})[0] == 409
    wait_for(base, slow["id"], "done")
    code, broken = post(f"{base}/api/videos?name=broken.mov", b"x", {"X-Roomlog": "1"})
    failed = wait_for(base, broken["id"], "failed")
    assert failed["code"] == 2 and failed["error"] == "could not open the video"


def test_a_running_video_can_be_cancelled(upload_server):
    base, tmp = upload_server
    code, job = post(f"{base}/api/videos?name=slow.mp4", b"x", {"X-Roomlog": "1"})
    wait_for(base, job["id"], "running")
    assert post(f"{base}/api/jobs/{job['id']}/cancel", b"", {"X-Roomlog": "1"})[0] == 200
    wait_for(base, job["id"], "cancelled")
    assert not any((tmp / "uploads").iterdir())


def test_uploads_are_off_when_the_server_is_offered_to_the_network(tmp_path):
    assert loopback("127.0.0.1") and loopback("localhost") and not loopback("0.0.0.0")
    srv = make_server(tmp_path, tmp_path, host="127.0.0.1", port=0, monitor=["true"])
    try:
        assert srv.jobs.status()["enabled"] is True
    finally:
        srv.server_close()
    from serve_dashboard import Jobs
    off = Jobs(tmp_path, tmp_path / "u", monitor=["true"], enabled=False, reason="network")
    assert off.status() == {**off.status(), "enabled": False, "state": "off", "reason": "network"}


# --- hardening (2026-12-02 security review) --------------------------------------------------

import http.client  # noqa: E402
import socket  # noqa: E402


def raw_get(base, path, host=None):
    port = int(base.rsplit(":", 1)[1])
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    conn.putrequest("GET", path, skip_host=True)
    conn.putheader("Host", host or f"127.0.0.1:{port}")
    conn.endheaders()
    response = conn.getresponse()
    body = response.read()
    conn.close()
    return response.status, dict(response.getheaders()), body


def test_a_page_that_points_its_own_name_here_is_refused(server):
    """DNS rebinding: a page on evil.example whose name now resolves to 127.0.0.1."""
    port = server.rsplit(":", 1)[1]
    assert raw_get(server, "/api/status", f"evil.example:{port}")[0] == 421
    assert raw_get(server, "/dashboard/", f"evil.example:{port}")[0] == 421
    assert raw_get(server, "/api/status", f"localhost:{port}")[0] == 200
    assert raw_get(server, "/api/status", f"127.0.0.1:{port}")[0] == 200


def test_pages_send_safety_headers_and_folders_are_never_listed(server, tmp_path):
    status, headers, _ = raw_get(server, "/dashboard/")
    assert headers["X-Content-Type-Options"] == "nosniff" and headers["X-Frame-Options"] == "DENY"
    assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
    (tmp_path / "site" / "_astro").mkdir()
    (tmp_path / "site" / "_astro" / "a.js").write_text("x")
    assert raw_get(server, "/_astro/")[0] == 404


def test_a_broken_live_file_never_reaches_the_browser_as_bad_json(tmp_path):
    clock = Clock()
    LiveState(tmp_path, "good", "s", camera=True, clock=clock).write(1.0, [], (10, 10))
    live = tmp_path / "live"
    (live / "nan.json").write_text('{"source": "nan", "updated": NaN, "state": "running"}')
    (live / "list.json").write_text('[1, 2, 3]')
    (live / "odd.json").write_text(json.dumps({"source": 7, "updated": clock.now, "state": "running", "t": float("inf")}).replace("Infinity", "1e999"))
    data = LiveReader(tmp_path, clock=clock).read()
    names = sorted(d["source"] for d in data["sources"])
    assert names == ["7", "good"]
    json.dumps(data, allow_nan=False)


def test_a_cancel_stops_an_upload_still_arriving_and_a_stalled_one_frees_the_slot(upload_server, monkeypatch):
    import serve_dashboard
    base, tmp = upload_server
    port = int(base.rsplit(":", 1)[1])

    def start_upload(name, size):
        sock = socket.create_connection(("127.0.0.1", port), timeout=10)
        sock.sendall((f"POST /api/videos?name={name} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nX-Roomlog: 1\r\n"
                      f"Content-Type: application/octet-stream\r\nContent-Length: {size}\r\n\r\n").encode() + b"x" * 1000)
        return sock

    def job_named(source):
        for _ in range(50):
            jobs = json.loads(get(f"{base}/api/jobs")[2])["jobs"]
            hit = [j for j in jobs if j["source"] == source]
            if hit:
                return hit[-1]
            time.sleep(0.1)
        raise AssertionError(f"no job for {source}")

    sock = start_upload("halfway.mp4", 5_000_000)
    job = job_named("halfway")
    assert job["status"] == "uploading"
    assert post(f"{base}/api/jobs/{job['id']}/cancel", b"", {"X-Roomlog": "1"})[0] == 200
    assert wait_for(base, job["id"], "cancelled", seconds=5)["status"] == "cancelled"
    sock.close()

    monkeypatch.setattr(serve_dashboard, "UPLOAD_IDLE_S", 1.0)
    sock = start_upload("stalled.mp4", 5_000_000)
    job = job_named("stalled")
    wait_for(base, job["id"], "cancelled", seconds=6)
    sock.close()
    code, _ = post(f"{base}/api/videos?name=next.mp4", b"x", {"X-Roomlog": "1"})
    assert code == 202, "the slot is free again"


def test_copies_left_by_a_crashed_server_are_swept_at_startup(tmp_path):
    uploads = tmp_path / "uploads"
    (uploads / "0a1b2c3d").mkdir(parents=True)
    (uploads / "0a1b2c3d" / "left.mp4").write_bytes(b"x")
    (uploads / "keep-me").mkdir()
    srv = make_server(tmp_path, tmp_path, port=0, uploads=uploads, monitor=["true"])
    srv.server_close()
    assert not (uploads / "0a1b2c3d").exists() and (uploads / "keep-me").exists()


# --- choosing what a processed video looks for, and the check-in by name (2026-12-03) ---------
# The owner: "when choosing process video ask to upload reference images of the person … at
# least 3 or 4 … choose which he wants to detect like check-in, check-out, other features …
# only those models run".

# stands in for checkin.py: records every call; "run" appends one check-in row the way
# checkin.py writes them
FAKE_CHECKIN = """
import csv, json, sys
from pathlib import Path
record, args = Path(sys.argv[1]), sys.argv[2:]
with open(record, 'a') as f:
    f.write(json.dumps(args) + '\\n')
if 'run' in args:
    video = Path(args[args.index('--video') + 1])
    if 'nofaces' in video.name:
        print('no face models', flush=True)
        sys.exit(3)
    out = Path(args[args.index('--out') + 1])
    out.mkdir(parents=True, exist_ok=True)
    path = out / 'checkins.csv'
    new = not path.is_file()
    with open(path, 'a', newline='') as f:
        w = csv.writer(f)
        if new:
            w.writerow(['time', 'seconds', 'name', 'event', 'similarity', 'source'])
        w.writerow(['2026-12-03T09:00:00', '1.0', 'Ali', 'check_in', '0.6', video.stem])
print('ok', flush=True)
"""

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WEBP = b"RIFF\x40\x00\x00\x00WEBPVP8 " + b"\x00" * 64
HDR = {"X-Roomlog": "1"}


@pytest.fixture
def checkin_server(tmp_path):
    site = tmp_path / "site"
    (site / "dashboard").mkdir(parents=True)
    (site / "index.html").write_text("home")
    runs = tmp_path / "runs"
    runs.mkdir()
    (tmp_path / "fake_monitor.py").write_text(FAKE_MONITOR)
    (tmp_path / "fake_checkin.py").write_text(FAKE_CHECKIN)
    repo = str(Path(__file__).resolve().parents[1])
    srv = make_server(runs, site, port=0, uploads=tmp_path / "uploads", checkins=tmp_path / "checkins",
                      monitor=[sys.executable, str(tmp_path / "fake_monitor.py"), repo],
                      checkin=[sys.executable, str(tmp_path / "fake_checkin.py"), str(tmp_path / "calls.jsonl")])
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{srv.server_port}", tmp_path, srv
    srv.jobs.shutdown()
    srv.shutdown()
    srv.server_close()


def ref(base, batch, person, n, body=JPEG):
    from urllib.parse import quote
    return post(f"{base}/api/refs?batch={batch}&person={quote(person)}&n={n}", body,
                {**HDR, "Content-Type": "image/jpeg"})


def calls(tmp):
    path = tmp / "calls.jsonl"
    return [json.loads(line) for line in path.read_text().splitlines()] if path.is_file() else []


def test_status_offers_the_features_and_says_whether_check_in_can_run(checkin_server):
    base, _, _ = checkin_server
    up = json.loads(get(f"{base}/api/status")[2])["uploads"]
    assert up["features"] == ["posture", "moments", "enter_exit", "computer", "phone", "calls",
                              "conversations", "checkin"]
    assert up["checkin"]["available"] is True and up["checkin"]["min_photos"] == 3


def test_reference_photos_are_checked_before_they_are_kept(checkin_server):
    base, tmp, _ = checkin_server
    batch = "a" * 32
    assert ref(base, "nothex", "Ali", 0)[0] == 400                          # not a batch id
    assert ref(base, batch, "../etc", 0)[0] == 400                          # not a name
    assert ref(base, batch, "Ali", 10)[0] == 400                            # an 11th photo
    assert ref(base, batch, "Ali", 0, b"GIF89a" + b"\x00" * 32)[0] == 415   # not JPEG/PNG/WebP
    assert post(f"{base}/api/refs?batch={batch}&person=Ali&n=0", JPEG)[0] == 403   # not from the page
    for n, body in enumerate((JPEG, PNG, WEBP)):
        assert ref(base, batch, "Ali", n, body)[0] == 201
    assert sorted(p.name for p in (tmp / "uploads" / f"refs-{batch}" / "Ali").iterdir()) == ["0.jpg", "1.png", "2.webp"]
    for i in range(7):
        assert ref(base, batch, f"Person {chr(65 + i)}", 0)[0] == 201
    assert ref(base, batch, "One Too Many", 0)[0] == 400                    # a ninth person


def test_check_in_needs_three_photos_of_each_person(checkin_server):
    base, tmp, _ = checkin_server
    batch = "b" * 32
    for n in range(3):
        ref(base, batch, "Ali", n)
    for n in range(2):
        ref(base, batch, "Sara", n)
    code, body = post(f"{base}/api/videos?name=door.mp4&features=posture,checkin&refs={batch}", b"x", HDR)
    assert code == 400 and "Sara" in body["error"] and "at least 3" in body["error"]
    assert post(f"{base}/api/videos?name=door.mp4&features=checkin&refs={'c' * 32}", b"x", HDR)[0] == 400
    assert post(f"{base}/api/videos?name=door.mp4&features=posture,teleport", b"x", HDR)[0] == 400


def test_a_video_runs_only_what_was_chosen_faces_first_then_the_monitor(checkin_server):
    base, tmp, _ = checkin_server
    batch = "d" * 32
    for n in range(3):
        ref(base, batch, "Ali", n)
    for n in range(4):
        ref(base, batch, "Sara", n, PNG)
    code, job = post(f"{base}/api/videos?name=door.mp4&pace=1&features=posture,moments,checkin&refs={batch}",
                     b"x" * 512, HDR)
    assert code == 202 and job["people"] == ["Ali", "Sara"] and job["features"] == ["posture", "moments", "checkin"]
    done = wait_for(base, job["id"], "done")
    assert done["stage"] == "done" and done["code"] == 0
    made = calls(tmp)
    assert [c[2] for c in made] == ["enroll", "enroll", "run"]
    assert made[0][made[0].index("--name") + 1] == "Ali" and made[1][made[1].index("--name") + 1] == "Sara"
    assert made[2][made[2].index("--out") + 1] == str(tmp / "checkins")
    faces = {c[c.index("--faces") + 1] for c in made}
    assert len(faces) == 1 and not Path(faces.pop()).exists(), "the faces folder made for this video is gone"
    sent = json.loads((tmp / "runs" / "monitor-args.json").read_text())["args"]
    assert sent[sent.index("--features") + 1] == "moments" and "--pace" in sent
    assert not any((tmp / "uploads").iterdir()), "the copy and the photos are deleted after processing"
    rows = json.loads(get(f"{base}/api/checkins?after=0")[2])["rows"]
    assert rows and rows[0][2] == "Ali" and rows[0][5] == "door"


def test_check_in_alone_never_starts_the_monitor_and_the_monitor_alone_never_reads_faces(checkin_server):
    base, tmp, _ = checkin_server
    batch = "e" * 32
    for n in range(3):
        ref(base, batch, "Ali", n)
    code, job = post(f"{base}/api/videos?name=door.mp4&features=checkin&refs={batch}", b"x", HDR)
    wait_for(base, job["id"], "done")
    assert not (tmp / "runs" / "monitor-args.json").exists(), "no pose model for a check-in alone"
    before = len(calls(tmp))
    code, job = post(f"{base}/api/videos?name=room.mp4&features=posture,computer,phone", b"x", HDR)
    wait_for(base, job["id"], "done")
    assert len(calls(tmp)) == before, "no face model when check-in was not chosen"
    sent = json.loads((tmp / "runs" / "monitor-args.json").read_text())["args"]
    assert sent[sent.index("--features") + 1] == "computer,phone"
    code, job = post(f"{base}/api/videos?name=all.mp4", b"x", HDR)       # no choice sent: as before
    wait_for(base, job["id"], "done")
    assert "--features" not in json.loads((tmp / "runs" / "monitor-args.json").read_text())["args"]


def test_a_failed_check_in_stops_the_job_and_says_why(checkin_server):
    base, tmp, _ = checkin_server
    batch = "f" * 32
    for n in range(3):
        ref(base, batch, "Ali", n)
    code, job = post(f"{base}/api/videos?name=nofaces.mp4&features=posture,checkin&refs={batch}", b"x", HDR)
    failed = wait_for(base, job["id"], "failed")
    assert failed["error"] == "no face models" and failed["stage"] == "failed"
    assert not (tmp / "runs" / "monitor-args.json").exists()
    assert not any((tmp / "uploads").iterdir())


def test_without_the_face_runtime_check_in_is_refused_with_the_command_to_fix_it(checkin_server):
    base, _, srv = checkin_server
    from serve_dashboard import CHECKIN_SETUP
    srv.jobs.checkin_ok, srv.jobs.checkin_reason = False, CHECKIN_SETUP
    up = json.loads(get(f"{base}/api/status")[2])["uploads"]
    assert up["checkin"]["available"] is False and "pip install onnxruntime" in up["checkin"]["reason"]
    code, body = ref(base, "1" * 32, "Ali", 0)
    assert code == 503 and "onnxruntime" in body["error"]
    code, body = post(f"{base}/api/videos?name=door.mp4&features=posture,checkin&refs={'1' * 32}", b"x", HDR)
    assert code == 400 and "onnxruntime" in body["error"]


def test_photos_left_by_an_earlier_server_are_swept(tmp_path):
    uploads = tmp_path / "uploads"
    (uploads / f"refs-{'9' * 32}" / "Ali").mkdir(parents=True)
    (uploads / f"refs-{'9' * 32}" / "Ali" / "0.jpg").write_bytes(JPEG)
    srv = make_server(tmp_path, tmp_path, port=0, uploads=uploads, monitor=["true"], checkin=["true"])
    try:
        assert not (uploads / f"refs-{'9' * 32}").exists()
    finally:
        srv.server_close()
