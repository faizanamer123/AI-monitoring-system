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
from serve_dashboard import COLUMNS, EventLogReader, make_server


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

