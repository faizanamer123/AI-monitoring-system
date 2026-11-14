"""
Serve the web dashboard, and the monitor's event log to it, from this machine.

    python serve_dashboard.py                          # http://127.0.0.1:8000/dashboard/
    python serve_dashboard.py --runs ../results/runs   # the folder office_monitor.py --out wrote
    python serve_dashboard.py --port 8080 --host 0.0.0.0

Build the site once first:  cd web && npm install && npm run build

The dashboard polls /api/events every few seconds, so a monitor that is still running
shows up live: office_monitor.py commits every processed frame's events to events.db.

Endpoints (read-only; the database is opened with mode=ro and never written):
    /api/status              where the log is, whether it exists, its sessions
    /api/events?after=N      rows with rowid > N, oldest first, at most --page rows

Standard library only, so it runs without the model's environment. It binds to
127.0.0.1 by default: the log is about people, so it is not offered to the network
unless --host says so.
"""

import argparse
import json
import sqlite3
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

REPO = Path(__file__).resolve().parent
# must match office.events.EventStore.COLUMNS (a test checks it); not imported, so this
# script needs neither torch nor OpenCV
COLUMNS = ("session", "source", "person", "kind", "label", "start", "end", "duration")
PAGE = 5000


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--runs", default=str(REPO.parent / "results" / "runs"),
                        help="folder holding events.db (office_monitor.py --out)")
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


def _has_events_table(db):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='events'"
                      ).fetchone() is not None


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".txt": "text/plain; charset=utf-8"}
    def __init__(self, *args, reader, **kwargs):
        self.reader = reader
        super().__init__(*args, **kwargs)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/status":
            return self._json(self.reader.status())
        if url.path == "/api/events":
            try:
                after = int(parse_qs(url.query).get("after", ["0"])[0])
            except ValueError:
                return self._json({"error": "after must be an integer"}, 400)
            return self._json(self.reader.events(max(after, 0)))
        if url.path.startswith("/api/"):
            return self._json({"error": "not found"}, 404)
        return super().do_GET()

    def end_headers(self):
        # pages are revalidated on every load, so a rebuilt site shows at once instead of a copy
        # the browser kept; Astro's /_astro/ files carry a content hash and can be kept for good.
        # /api/ answers set their own no-store.
        if not self.path.startswith("/api/"):
            hashed = self.path.startswith("/_astro/")
            self.send_header("Cache-Control", "public, max-age=31536000, immutable" if hashed else "no-cache")
        super().end_headers()

    def _json(self, payload, code=200):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        # the dashboard polls every few seconds; logging each poll buries real errors
        if not self.path.startswith("/api/events"):
            super().log_message(fmt, *args)


def make_server(runs, site, host="127.0.0.1", port=8000, page=PAGE):
    handler = partial(Handler, reader=EventLogReader(runs, page), directory=str(site))
    return ThreadingHTTPServer((host, port), handler)


def main(argv=None):
    args = parse_args(argv)
    site = Path(args.site)
    if not (site / "index.html").is_file():
        raise SystemExit(f"no built site at {site}; run: cd web && npm install && npm run build")
    server = make_server(args.runs, site, args.host, args.port, args.page)
    db = Path(args.runs) / "events.db"
    print(f"dashboard:  http://{args.host}:{server.server_port}/dashboard/")
    print(f"event log:  {db}" + ("" if db.is_file() else "  (not there yet; waiting for a run)"),
          flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
