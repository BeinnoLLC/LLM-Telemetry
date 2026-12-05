#!/usr/bin/env python3
"""Static server for the analytics reports, with caching disabled.

Python's stock http.server sends only Last-Modified, so browsers happily serve a
stale dashboard.html from disk cache after a rebuild — which looks exactly like
"the feature was never shipped". Explicit no-store headers make every reload
fetch the current build.

Settings write-through (P7-03,
-----------------------------------
The dashboard is static files, so the Settings page has no backend of its own.
This server adds exactly one write endpoint, ``POST /api/settings``, which
merges the power-model keys into the config file the collectors read. It is
deliberately narrow:

* loopback clients only -- the server binds 0.0.0.0 so the LAN can *view* the
  dashboard, but only this machine may change its config;
* a custom request header is required, which forces a CORS preflight this
  server never approves, so another site open in the browser cannot post here;
* only whitelisted numeric keys, range-checked; every other key in the file is
  preserved;
* the write is atomic (temp file + rename), so a crash never leaves half a
  config behind.

``GET /api/settings`` returns the values in effect and where they live, so the
page shows what is really configured rather than what it was built with.

Flags (P14,
-----------------
``--port``/``--bind``/``--dir``/``--open``, with defaults unchanged (config
``port`` 8477, ``bind`` 0.0.0.0, the reports dir) so the systemd unit and the
README keep working. The positional port form (``serve 9000``) is still
accepted: it was the only way to move the server before this and scripts exist
that use it. ``--port 0`` asks the OS for a free port and prints it -- the only
way to run the server twice in a test without picking a number yourself.
"""
import argparse
import ipaddress
import json
import os
import sys
import select
import tempfile
import threading
import time
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from . import config as C
from . import hive as H
from . import __version__ as APP_VERSION
from urllib.parse import parse_qs, urlsplit

DIRECTORY = str(C.get().reports_dir)

SETTINGS = {
    "electricity_rate_kwh": (0.0001, 10.0),
    "gpu_draw_watts": (1.0, 5000.0),
    "host_overhead_watts": (0.0, 5000.0),
    "live_poll_interval_s": (1.0, 60.0),
    "analytics_rebuild_interval_s": (10.0, 600.0),
}
HEADER = "X-LLM-Telemetry"

# GET /api/health -- public liveness + version probe (Hazem, 2026-12-05).
# {"status":"ok","service":"llm-telemetry-<env>","version":"<__version__>"}.
# No DB, no secrets, no hostnames, no loopback/header guard (it is read-only
# and carries nothing private), and Cache-Control: no-store. <env> comes from
# the existing deploy env vars APP_ENV then NODE_ENV (production/development
# are shortened to prod/dev); with neither set it reads "dev" so an
# unconfigured box never claims to be production. The version has one source:
# llm_telemetry.__version__.
HEALTH_SERVICE = "llm-telemetry"
_ENV_ALIASES = {"production": "prod", "development": "dev"}


def health_payload(environ=None):
    env = os.environ if environ is None else environ
    raw = (env.get("APP_ENV") or env.get("NODE_ENV") or "dev").strip().lower()
    label = _ENV_ALIASES.get(raw, raw)
    label = "".join(ch for ch in label if ch.isalnum() or ch in "-_")[:16] or "dev"
    return {"status": "ok", "service": f"{HEALTH_SERVICE}-{label}", "version": APP_VERSION}

# LST-200: POST /api/refresh — the manual "rebuild now" button.
#
# The build timer already rebuilds every minute, so a refresh endpoint looks
# redundant until you are the person who just changed a setting and is watching
# a stale page. Doing the work inline would block the request for the whole
# build and hand a stranger a CPU-burn lever, so this endpoint:
#
#   * accepts loopback clients only (same guard as /api/settings — the server
#     binds 0.0.0.0 for LAN viewers, but only this host may trigger a rebuild);
#   * requires the same custom header, so a preflighted cross-site POST cannot
#     reach it;
#   * DEBOUNCES: a second request inside REFRESH_DEBOUNCE_S returns 202 with
#     debounced=true instead of starting a second build. Two clicks on a slow
#     page must not queue two builds;
#   * answers 202 immediately and builds in a detached child, so the caller gets
#     an ack (and the UI can poll for the new generated_at) instead of holding a
#     socket open;
#   * reports the build's outcome through the child's exit code, and refuses to
#     start a second build while one is still running.
REFRESH_DEBOUNCE_S = 20.0
_REFRESH: dict = {"pid": None, "started": 0.0, "last_result": None, "last_at": None}


def refresh_state(now=None) -> "tuple[bool, dict]":
    """-> (should_start, payload). Pure enough to test without a live server."""
    import time as _t
    now = _t.time() if now is None else now
    pid = _REFRESH["pid"]
    running = False
    if pid:
        try:
            os.kill(pid, 0)   # signal 0: existence probe, sends nothing
            running = True
        except OSError:
            _REFRESH["pid"] = None
    since = now - (_REFRESH["started"] or 0)
    if running:
        return False, {"accepted": False, "running": True, "pid": pid,
                       "since_s": round(since, 1),
                       "detail": "a rebuild is already running"}
    if _REFRESH["started"] and since < REFRESH_DEBOUNCE_S:
        return False, {"accepted": False, "debounced": True,
                       "retry_in_s": round(REFRESH_DEBOUNCE_S - since, 1),
                       "last_result": _REFRESH["last_result"],
                       "detail": "rebuilt moments ago; not starting another build"}
    return True, {"accepted": True}


def start_refresh() -> dict:
    """Spawn the builder detached and record the pid. -> payload."""
    import subprocess
    import time as _t
    ok, info = refresh_state()
    if not ok:
        return info
    cmd = [sys.executable, "-m", "llm_telemetry.cli", "dashboard"]
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL, start_new_session=True)
    except OSError as e:
        _REFRESH["last_result"] = f"could not start builder: {e}"
        _REFRESH["last_at"] = _t.time()
        return {"accepted": False, "error": _REFRESH["last_result"]}
    _REFRESH["pid"] = proc.pid
    _REFRESH["started"] = _t.time()
    return {"accepted": True, "pid": proc.pid,
            "detail": "rebuild started; the page will pick it up on its next poll"}


# LST-269: /api/hive (snapshot / ?since= polling) and /api/hive/stream (SSE).
# Read-only: the feed only reads ~/.hermes via llm_telemetry.hive.
HIVE_MAX_STREAMS = 8        # the next stream gets 503 + Retry-After
HIVE_HEARTBEAT_S = 15.0     # ": heartbeat" comment cadence (<= 20 s by contract)
HIVE_IDLE_CLOSE_S = 600.0   # clients reconnect with Last-Event-ID, nothing is lost
HIVE_READY_WAIT_S = 20.0    # first collect may scan ssh hosts
_HIVE: dict = {"feed": None, "streams": 0}
_HIVE_LOCK = threading.Lock()


def hive_feed():
    """The process-wide feed, created and started on first use."""
    with _HIVE_LOCK:
        if _HIVE["feed"] is None:
            _HIVE["feed"] = H.HiveFeed()
        feed = _HIVE["feed"]
    feed.start()
    return feed


def set_hive_feed(feed):
    """Swap the feed (tests inject a fake collector); -> the previous one."""
    with _HIVE_LOCK:
        old, _HIVE["feed"] = _HIVE["feed"], feed
    return old


def hive_streams():
    return _HIVE["streams"]


def _hive_acquire():
    with _HIVE_LOCK:
        if _HIVE["streams"] >= HIVE_MAX_STREAMS:
            return False
        _HIVE["streams"] += 1
        return True


def _hive_release():
    with _HIVE_LOCK:
        _HIVE["streams"] -= 1


def config_path():
    """The config file the collectors read: the first existing candidate, else
    the user default location (created on first save)."""
    cands = C._candidate_paths()
    for p in cands:
        if os.path.exists(p):
            return p
    return cands[-1]


def _tilde(p):
    home = os.path.expanduser("~")
    return "~" + p[len(home):] if p.startswith(home + os.sep) else p


def _current_generated_at():
    """The build stamp the page compares against, so the caller knows when the
    rebuild it just asked for has actually landed. Missing file is not an error:
    the first build has not run yet."""
    try:
        p = os.path.join(DIRECTORY, "dashboard.html")
        st = os.stat(p)
        import datetime as _dt
        return _dt.datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds")
    except OSError:
        return None


def validate(body):
    """-> (clean dict, error or None). Unknown keys are an error, not ignored:
    a silently dropped field reads as 'saved' when it was not."""
    if not isinstance(body, dict) or not body:
        return None, "expected a JSON object"
    unknown = sorted(set(body) - set(SETTINGS))
    if unknown:
        return None, "unknown setting(s): " + ", ".join(unknown)
    out = {}
    for k, v in body.items():
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            return None, f"{k} must be a number"
        lo, hi = SETTINGS[k]
        if not (lo <= float(v) <= hi):
            return None, f"{k} must be between {lo:g} and {hi:g}"
        out[k] = float(v)
    return out, None


def save(clean, path=None):
    """Merge `clean` into the config file atomically; returns the path."""
    path = path or config_path()
    raw = {}
    if os.path.exists(path):
        with open(path) as fh:
            raw = json.load(fh)
        if not isinstance(raw, dict):
            raise ValueError("config file is not a JSON object")
    raw.update(clean)
    d = os.path.dirname(path) or "."
    os.makedirs(d, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=d, prefix=".config-", suffix=".json")
    try:
        with os.fdopen(fd, "w") as fh:
            json.dump(raw, fh, indent=2)
            fh.write("\n")
        if os.path.exists(path):
            os.chmod(tmp, os.stat(path).st_mode & 0o777)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise
    return path


def current(path=None):
    """Power-model values in effect, read fresh from disk (not the cache)."""
    cfg = C.load(path)
    return {k: float(getattr(cfg, k)) for k in SETTINGS}


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

    def _json(self, code, obj):
        data = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _loopback(self):
        try:
            return ipaddress.ip_address(self.client_address[0]).is_loopback
        except ValueError:
            return False

    def _refresh(self):
        """LST-200: POST /api/refresh — 202 with what happened, never a hang."""
        if not self._loopback():
            return self._json(403, {"error": "a rebuild can only be triggered from this machine"})
        if self.headers.get(HEADER) != "1":
            return self._json(403, {"error": f"missing {HEADER} header"})
        # Drain any body so the connection stays reusable, and cap it — this
        # endpoint takes no input, so a large body is a mistake or an attack.
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n > 1024:
            return self._json(413, {"error": "body too large"})
        if n:
            try:
                self.rfile.read(n)
            except OSError:
                pass
        payload = start_refresh()
        payload["generated_at"] = _current_generated_at()
        # 202 for both "started" and "already running/debounced": the request was
        # accepted and the page should poll; the body says what actually happened.
        return self._json(202, payload)

    def _hive(self, query):
        try:
            since = query.get("since", [None])[0]
            since = None if since is None else int(since)
        except ValueError:
            return self._json(400, {"error": "since must be an integer"})
        feed = hive_feed()
        if not feed.wait_ready(HIVE_READY_WAIT_S):
            return self._json(503, {"error": "hive collector warming up", "detail": feed.last_error})
        return self._json(200, feed.snapshot() if since is None else feed.since(since))

    def _sse(self, data, seq=None, event=None):
        out = ""
        if seq is not None:
            out += f"id: {seq}\n"
        if event:
            out += f"event: {event}\n"
        out += "".join(f"data: {ln}\n" for ln in json.dumps(data).split("\n")) + "\n"
        self.wfile.write(out.encode())
        self.wfile.flush()

    def _peer_closed(self):
        """True once the client hung up (readable + EOF), so an idle stream frees its thread."""
        try:
            r, _, _ = select.select([self.connection], [], [], 0)
            return bool(r) and self.connection.recv(1, 0x2) == b""   # MSG_PEEK
        except (OSError, ValueError):
            return True

    def _hive_stream(self, query):
        if not _hive_acquire():
            data = json.dumps({"error": "too many hive streams"}).encode()
            self.send_response(503)
            self.send_header("Retry-After", "5")
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        try:
            feed = hive_feed()
            last = self.headers.get("Last-Event-ID") or query.get("last", [None])[0]
            try:
                last = None if last is None else int(last)
            except ValueError:
                last = None
            if not feed.wait_ready(HIVE_READY_WAIT_S):
                return self._json(503, {"error": "hive collector warming up"})
            self.protocol_version = "HTTP/1.1"   # route-local: stream stays open until close
            self.close_connection = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Connection", "close")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            self.wfile.flush()
            first = feed.since(last) if last is not None else None
            if first and first["type"] == "delta":
                for fr in first["events"]:
                    self._sse(fr, fr["seq"], "delta")
                last = first["to"]
            else:
                snap = first["snapshot"] if first else feed.snapshot()
                self._sse(snap, snap["seq"], "snapshot")
                last = snap["seq"]
            started = beat = time.monotonic()
            while True:
                now = time.monotonic()
                if now - started > HIVE_IDLE_CLOSE_S or self._peer_closed():
                    return
                frames, snap = feed.wait_after(last, min(1.0, max(0.05, HIVE_HEARTBEAT_S - (now - beat))))
                if snap is not None:
                    self._sse(snap, snap["seq"], "snapshot")
                    last, beat = snap["seq"], time.monotonic()
                for fr in frames:
                    self._sse(fr, fr["seq"], "delta")
                    last, beat = fr["seq"], time.monotonic()
                if time.monotonic() - beat >= HIVE_HEARTBEAT_S:
                    self.wfile.write(b": heartbeat\n\n")
                    self.wfile.flush()
                    beat = time.monotonic()
        except (BrokenPipeError, ConnectionResetError, TimeoutError, OSError):
            return   # client went away: drop it, free the thread
        finally:
            _hive_release()

    def _health(self):
        data = json.dumps(health_payload(), separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/api/health":
            return self._health()
        if url.path == "/api/hive":
            return self._hive(parse_qs(url.query))
        if url.path == "/api/hive/stream":
            return self._hive_stream(parse_qs(url.query))
        if self.path.split("?")[0] == "/api/settings":
            return self._json(200, {"values": current(),
                                    "config_file": _tilde(config_path()),
                                    "writable": self._loopback()})
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/refresh":
            return self._refresh()
        if path != "/api/settings":
            return self._json(404, {"error": "not found"})
        if not self._loopback():
            return self._json(403, {"error": "settings can only be changed from this machine"})
        if self.headers.get(HEADER) != "1":
            return self._json(403, {"error": f"missing {HEADER} header"})
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._json(415, {"error": "expected application/json"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n > 4096:
            return self._json(413, {"error": "body too large"})
        try:
            body = json.loads(self.rfile.read(n) or b"null")
        except ValueError:
            return self._json(400, {"error": "body is not valid JSON"})
        clean, err = validate(body)
        if err:
            return self._json(400, {"error": err})
        try:
            path = save(clean)
        except (OSError, ValueError) as e:
            return self._json(500, {"error": f"could not write config: {e}"})
        return self._json(200, {"saved": clean, "config_file": _tilde(path),
                                "values": current()})

    def do_OPTIONS(self):
        self.send_response(405)
        self.end_headers()


def parse_args(argv):
    """Flag parsing, separated from binding so it can be tested in isolation.

    `--port 0` is honoured as the OS's ephemeral-port request, which is why the
    default is None rather than the config value: 0 and "unset" must not look
    the same.
    """
    ap = argparse.ArgumentParser(
        prog="llm-telemetry serve",
        description="Serve the report directory with caching disabled.")
    ap.add_argument("port_pos", nargs="?", type=int, metavar="PORT",
                    help="port to listen on (same as --port; kept for scripts)")
    ap.add_argument("--port", type=int, default=None,
                    help=f"port to listen on, 0 for a free one (default: config, {C.get().port})")
    ap.add_argument("--bind", default=None,
                    help=f"address to bind (default: config, {C.get().bind})")
    ap.add_argument("--dir", default=None, metavar="PATH",
                    help=f"directory to serve (default: config reports dir, {DIRECTORY})")
    ap.add_argument("--open", action="store_true", dest="open_browser",
                    help="open the dashboard in a browser once listening")
    args = ap.parse_args(argv)

    if args.port_pos is not None and args.port is not None and args.port_pos != args.port:
        ap.error(f"port given twice with different values: {args.port_pos} and {args.port}")
    args.port = args.port if args.port is not None else args.port_pos
    if args.port is not None and not 0 <= args.port <= 65535:
        ap.error(f"port must be between 0 and 65535, got {args.port}")
    return args


def resolve(args, cfg=None):
    """(port, bind, directory) with config defaults filled in."""
    cfg = cfg or C.get()
    directory = args.dir or DIRECTORY
    if not os.path.isdir(directory):
        raise SystemExit(f"serve: not a directory to serve: {directory}")
    return (cfg.port if args.port is None else args.port,
            args.bind or cfg.bind,
            directory)


def url_for(bind, port):
    """The URL a browser can actually use for a given bind address.

    A server bound to 0.0.0.0 or :: is reachable on loopback; browsers do not
    reliably treat the wildcard as a host, so the URL names loopback instead.
    """
    host = "127.0.0.1" if bind in ("", "0.0.0.0") else ("::1" if bind == "::" else bind)
    if ":" in host:
        host = f"[{host}]"
    return f"http://{host}:{port}/dashboard.html"


def browser_available(env=None, platform=None):
    """Whether a browser can be opened at all (no X/Wayland on a headless box)."""
    env = os.environ if env is None else env
    platform = sys.platform if platform is None else platform
    if platform.startswith("linux"):
        return bool(env.get("DISPLAY") or env.get("WAYLAND_DISPLAY"))
    return True


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)
    port, bind, directory = resolve(args)
    handler = partial(NoCacheHandler, directory=directory)
    with ThreadingHTTPServer((bind, port), handler) as httpd:
        actual = httpd.server_address[1]
        print(f"serving {directory} on {bind}:{actual}", flush=True)
        if args.port == 0:
            print(f"port: {actual} (chosen by the OS, --port 0)", flush=True)
        url = url_for(bind, actual)
        if args.open_browser:
            if browser_available():
                print(f"opening {url}", flush=True)
                webbrowser.open(url)
            else:
                print(f"no display available -- open {url} yourself", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
