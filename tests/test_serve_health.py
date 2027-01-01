#!/usr/bin/env python3
"""GET /api/health: public {"status","service","version"} liveness probe.

Drives the real NoCacheHandler on an ephemeral port (no mocks of the route),
plus the pure health_payload() for the env-label rules.
"""
import json
import os
import sys
import tempfile
import threading
import urllib.request
from functools import partial
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

tmp = tempfile.mkdtemp(prefix="serve-health-")
cfg = os.path.join(tmp, "config.json")
with open(cfg, "w") as fh:
    json.dump({"reports_dir": tmp}, fh)
os.environ["LLM_TELEMETRY_CONFIG"] = cfg

import llm_telemetry  # noqa: E402
from llm_telemetry import serve as S  # noqa: E402

p = f = 0


def chk(ok, label, note=None):
    global p, f
    if ok:
        p += 1
        print(f"  OK   {label}")
    else:
        f += 1
        print(f"  FAIL {label}" + (f"  ({note})" if note else ""))


# ---- pure payload ---------------------------------------------------------
v = llm_telemetry.__version__
build = llm_telemetry.BUILD
# Deterministic lastUpdated: write a build stamp into the served reports dir (tmp).
stamp = {"lastUpdated": "2026-12-31T00:00:00Z", "version": v, "build": build}
with open(os.path.join(tmp, ".buildstamp.json"), "w") as fh:
    json.dump(stamp, fh)

payload = S.health_payload({}, reports_dir=tmp)
chk(payload["status"] == "ok", "status ok")
chk(payload["service"] == "llm-telemetry-dev", "no env var set -> llm-telemetry-dev", payload["service"])
chk(payload["version"] == v, "version from llm_telemetry.__version__", payload["version"])
chk(payload["build"] == build, "build from llm_telemetry.BUILD", payload["build"])
chk(payload["lastUpdated"] == "2026-12-31T00:00:00Z", "lastUpdated from build stamp", payload["lastUpdated"])
chk(set(payload) == {"status", "service", "version", "build", "lastUpdated"},
    "exactly status/service/version/build/lastUpdated, nothing else", sorted(payload.keys()))
chk(isinstance(payload["build"], int) and payload["build"] >= 1, "build is a positive int", payload["build"])

chk(S.health_payload({"APP_ENV": "prod"}, reports_dir=tmp)["service"] == "llm-telemetry-prod", "APP_ENV=prod -> -prod")
chk(S.health_payload({"NODE_ENV": "production"}, reports_dir=tmp)["service"] == "llm-telemetry-prod", "NODE_ENV=production -> -prod")
chk(S.health_payload({"NODE_ENV": "development"}, reports_dir=tmp)["service"] == "llm-telemetry-dev", "NODE_ENV=development -> -dev")
chk(S.health_payload({"APP_ENV": "staging", "NODE_ENV": "production"}, reports_dir=tmp)["service"] == "llm-telemetry-staging",
    "APP_ENV wins over NODE_ENV")
chk(S.health_payload({"APP_ENV": "a/b c\n"}, reports_dir=tmp)["service"] == "llm-telemetry-abc",
    "env label is sanitised (no separators or whitespace)", S.health_payload({"APP_ENV": "a/b c\n"}, reports_dir=tmp))

# ---- real HTTP ------------------------------------------------------------
os.environ["APP_ENV"] = "prod"
httpd = ThreadingHTTPServer(("127.0.0.1", 0), partial(S.NoCacheHandler, directory=tmp))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{httpd.server_address[1]}"
try:
    with urllib.request.urlopen(base + "/api/health", timeout=5) as r:
        body = r.read().decode()
        chk(r.status == 200, "GET /api/health -> 200")
        chk(r.headers.get_content_type() == "application/json", "Content-Type application/json")
        chk(r.headers.get("Cache-Control") == "no-store", "Cache-Control: no-store", r.headers.get("Cache-Control"))
        chk(r.headers.get("Set-Cookie") is None, "no cookies set")
        print("  body:", body)
        expected = {"status": "ok", "service": "llm-telemetry-prod", "version": v, "build": build, "lastUpdated": "2026-12-31T00:00:00Z"}
        chk(json.loads(body) == expected, "body matches spec", body)
    with urllib.request.urlopen(base + "/api/health?x=1", timeout=5) as r:
        chk(r.status == 200 and json.loads(r.read())["status"] == "ok", "a query string still reaches the route")
finally:
    httpd.shutdown()
    httpd.server_close()

print(f"\n{p} passed, {f} failed")
if __name__ == "__main__":
    sys.exit(1 if f else 0)


def test_checks():
    """When pytest imports this script directly, run the same checks."""
    assert not f, str(f)
