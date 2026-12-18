#!/usr/bin/env python3
"""Probe every configured Ollama endpoint and summarise load + capabilities.

Output: reports/ollama-data.json, consumed by the dashboard's Live tab.

WHY A SEPARATE COLLECTOR
------------------------
collect_live.py runs every 5s. Probing four endpoints (two of them over HTTPS at
~450ms each) inside that loop would make the live panel stall on network I/O, so
this runs on its own slower timer and collect_live.py just reads the cached file.

PHYSICAL HOSTS vs URLS
----------------------
Several URLs can be the SAME machine (an alias hostname and the box's LAN IP
both resolving to one host). Reporting them as separate servers would
triple-count VRAM and hide the fact that "spreading load across endpoints" is
really hammering one GPU. Endpoints are therefore fingerprinted and grouped:
identical (model list + loaded-model expiry) == same box.

OLLAMA JSON IS NOT ALWAYS VALID
-------------------------------
/api/show embeds the prompt template with RAW newlines inside a JSON string, so
json.loads() rejects it (even strict=False). Capabilities are pulled with jq,
which tolerates it, and cached — they are static per model.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

from .config import get as _cfg
from . import hermes_store as _hs
from .schema import stamp
from .schema_check import check

CFG = _cfg()


def _named_local(url: str) -> bool:
    """A configured local host that is not on the default Ollama port."""
    return any(h in (url or "") for h in CFG.local_host_patterns)
OUT = str(CFG.reports_dir / "ollama-data.json")


LOCAL_WORK_SQL = """
select u.billing_base_url, coalesce(nullif(u.task,''),'main') task, u.model,
       sum(u.api_call_count), sum(u.input_tokens+u.output_tokens),
       max(u.last_seen)
from session_model_usage u
where u.billing_base_url != '' and u.last_seen > strftime('%s','now') - 86400
group by u.billing_base_url, task, u.model
"""

INFLIGHT_SQL = """
select u.billing_base_url, count(*)
from session_model_usage u join sessions s on s.id = u.session_id
where s.ended_at is null and u.billing_base_url != ''
  and u.last_seen > strftime('%s','now') - 90
group by u.billing_base_url
"""
CAPS_CACHE = str(CFG.reports_dir / ".ollama-caps.json")
TIMEOUT = 6
CAPS_TTL = 24 * 3600

CONFIGS = [str(p.config) for p in CFG.live_profiles()]


def discover():
    """Every distinct Ollama base URL mentioned in any profile config.

    Loopback URLs (localhost/127.0.0.1) are NOT dropped: a profile may say
    localhost while others say the LAN IP or an alias hostname, and under the
    old drop-rule the machine was invisible on days when only the loopback
    spelling appeared. Instead each loopback URL is dynamically expanded into
    this box's real LAN identities (local_ips -> hostname -I, no hardcoded
    addresses) with the port preserved; group() then collapses the variants
    into one physical host by fingerprint.
    """
    seen, out = set(), []
    pat = re.compile(r"https?://[\w.\-]+(?::\d+)?(?=/v1|/?\s*$)")
    lan = [ip for ip in local_ips()
           if ip.count(".") == 3 and not ip.startswith("169.254.")
           and ip not in ("127.0.0.1",)]
    for cfg in CONFIGS:
        try:
            txt = open(cfg).read()
        except OSError:
            continue
        for line in txt.splitlines():
            if "base_url" not in line and "api:" not in line:
                continue
            for m in pat.findall(line):
                base = m.rstrip("/")
                if ":11434" not in base and not _named_local(base):
                    continue
                variants = [base]
                lo = re.match(r"(https?://)(?:localhost|127\.0\.0\.1)(:\d+)?", base)
                if lo:
                    for ip in lan:
                        variants.append(f"{lo.group(1)}{ip}{lo.group(2) or ':11434'}")
                for v in variants:
                    if v not in seen:
                        seen.add(v)
                        out.append(v)
    return out


def get(url, timeout=TIMEOUT):
    t0 = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": "hermes-dash"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read().decode("utf-8", "replace")
    return body, (time.time() - t0) * 1000


def jget(url, timeout=TIMEOUT):
    body, ms = get(url, timeout)
    return json.loads(body), ms


def caps_for(base, model, cache):
    """Model capabilities via jq (see module docstring on invalid JSON)."""
    key = model
    now = time.time()
    hit = cache.get(key)
    if hit and now - hit.get("ts", 0) < CAPS_TTL:
        return hit.get("caps", [])
    try:
        p = subprocess.run(
            ["curl", "-s", "-m", str(TIMEOUT), f"{base}/api/show",
             "-d", json.dumps({"model": model})],
            capture_output=True, text=True, timeout=TIMEOUT + 3)
        q = subprocess.run(["jq", "-c", ".capabilities // []"],
                           input=p.stdout, capture_output=True, text=True, timeout=10)
        caps = json.loads(q.stdout or "[]")
    except Exception:
        caps = []
    cache[key] = {"ts": now, "caps": caps}
    return caps


def probe(base, cache):
    """One endpoint: liveness, latency, loaded models, installed catalogue."""
    e = {"base": base, "up": False, "err": None, "ms": None, "version": None,
         "loaded": [], "installed": 0, "catalog": [], "vram": 0, "spill": 0}
    try:
        v, ms = jget(f"{base}/api/version")
        e["up"], e["version"], e["ms"] = True, v.get("version"), round(ms)
    except urllib.error.URLError as ex:
        e["err"] = str(getattr(ex, "reason", ex))[:80]
        return e
    except Exception as ex:
        e["err"] = str(ex)[:80]
        return e

    try:
        ps, ps_ms = jget(f"{base}/api/ps")
        e["ps_ms"] = round(ps_ms)
        for m in ps.get("models", []):
            size = m.get("size", 0) or 0
            vram = m.get("size_vram", 0) or 0
            e["loaded"].append({
                "name": m.get("name") or m.get("model"),
                "size": size, "vram": vram,
                "res": round(vram / size * 100) if size else 0,
                "ctx": m.get("context_length"),
                "expires": m.get("expires_at"),
                "caps": caps_for(base, m.get("name") or "", cache),
            })
        e["vram"] = sum(x["vram"] for x in e["loaded"])
        e["spill"] = sum(max(0, x["size"] - x["vram"]) for x in e["loaded"])
    except Exception as ex:
        e["err"] = f"ps: {str(ex)[:60]}"

    try:
        tags, _ = jget(f"{base}/api/tags")
        models = tags.get("models", [])
        e["installed"] = len(models)
        e["catalog"] = sorted(
            [{"name": m["name"], "size": m.get("size", 0),
              "par": (m.get("details") or {}).get("parameter_size"),
              "quant": (m.get("details") or {}).get("quantization_level")}
             for m in models], key=lambda x: -x["size"])
        e["fp"] = ",".join(sorted(m["name"] for m in models))
    except Exception:
        e["fp"] = ""
    return e


def _url_host(base):
    m = re.search(r"//([^/:]+)", base)
    return m.group(1).lower() if m else base


def group(endpoints):
    """Collapse endpoints that are demonstrably the same machine.

    Two rules, in order:
      1. Every URL whose host is one of THIS box's own addresses (local_ips():
         loopback, the LAN IP, docker/libvirt bridge IPs) is the same physical
         machine by definition, up or down, whatever the probe said. The
         fingerprint cannot be trusted here: a single timed-out or mid-reload
         probe used to split one box into a dozen "172.x.0.1" cards.
      2. Everything else is fingerprinted: installed model list + the loaded
         models' exact expiry timestamps. Two genuinely separate boxes will not
         share a keep-alive expiry down to the second, so this does not
         over-merge; when nothing is loaded it falls back to the model list.
    """
    mine = {ip.lower() for ip in local_ips()}
    hosts = {}
    for e in endpoints:
        if _url_host(e["base"]) in mine:
            key = "self"
        elif e["up"]:
            exp = "|".join(sorted(str(m.get("expires")) for m in e["loaded"]))
            key = f"{e.get('fp','')}##{exp}"
        else:
            key = f"down::{e['base']}"
        h = hosts.get(key)
        if h is None or (e["up"] and not h["up"]):
            # first endpoint seeds the card; an up probe always beats a down seed
            prev_urls = h["urls"] if h else []
            h = hosts[key] = {"urls": prev_urls, **{k: v for k, v in e.items()}}
        h["urls"].append({"base": e["base"], "ms": e["ms"], "up": e["up"]})
        if e["up"] and (h.get("ms") is None or (e["ms"] or 9e9) < h["ms"]):
            h["ms"] = e["ms"]
    out = []
    for h in hosts.values():
        h.pop("base", None)
        h["up"] = any(u["up"] for u in h["urls"])
        h["urls"].sort(key=lambda u: (not u["up"], u["ms"] if u["ms"] is not None else 9e9))
        h["label"] = short_label(h["urls"], mine)
        out.append(h)
    out.sort(key=lambda h: (not h["up"], h["label"]))
    return out


def short_label(urls, mine=None):
    """Human name for a host: its primary LAN IP if we have one, else the hostname.

    For this box, "primary" is the first address `hostname -I` reports (the real
    LAN interface) -- never a docker/libvirt bridge like 172.18.0.1 that merely
    happens to sort first among the card's URLs.
    """
    if mine:
        for ip in _primary_ips():
            if ip in mine and any(_url_host(u["base"]) == ip for u in urls):
                return ip
    for u in urls:
        m = re.search(r"//(\d+\.\d+\.\d+\.\d+)", u["base"])
        if m and not m.group(1).startswith("127."):
            return m.group(1)
    m = re.search(r"//([\w.\-]+)", urls[0]["base"])
    return m.group(1).split(".")[0] if m else urls[0]["base"]


def _primary_ips():
    """`hostname -I` order: the real LAN interface comes first, bridges after."""
    try:
        r = subprocess.run(["hostname", "-I"], capture_output=True, text=True, timeout=4)
        return [ip for ip in r.stdout.split() if ip.count(".") == 3 and not ip.startswith("169.254.")]
    except Exception:
        return []


def _open_store(db):
    """PostgreSQL-first read of a Hermes profile store, SQLite for fixtures.

    hermes_store.schema_for() maps ANY path outside ~/.hermes named state.db to
    the default profile's h_state schema, so a test fixture would silently read
    the live default profile. Stores outside HERMES_HOME therefore stay SQLite.
    """
    import sqlite3
    try:
        from pathlib import Path
        Path(db).expanduser().resolve(strict=False).relative_to(_hs.HERMES_HOME.resolve(strict=False))
    except ValueError:
        return sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=4)
    return _hs.open_ro(db)


def local_work():
    """Recent local task volume per base URL, straight from the usage tables.

    Answers "what has actually been done locally", which /api/ps cannot: Ollama
    keeps no history once a model unloads.
    """
    out = {}
    dbs = [(str(p.db), p.name) for p in CFG.live_profiles()]
    for db, prof in dbs:
        try:
            con = _open_store(db)
            for url, task, model, calls, toks, last in con.execute(LOCAL_WORK_SQL):
                host = re.sub(r"/v1/?$", "", (url or "").rstrip("/"))
                if ":11434" not in host and not _named_local(host):
                    continue
                d = out.setdefault(host, {"calls": 0, "tokens": 0, "last": 0,
                                          "tasks": {}, "models": {}, "profiles": set()})
                d["calls"] += calls or 0
                d["tokens"] += toks or 0
                d["last"] = max(d["last"], last or 0)
                d["tasks"][task] = d["tasks"].get(task, 0) + (calls or 0)
                d["models"][model] = d["models"].get(model, 0) + (calls or 0)
                d["profiles"].add(prof)
            con.close()
        except Exception:
            continue
    for d in out.values():
        d["profiles"] = sorted(d["profiles"])
    return out


def inflight():
    """Requests currently in flight per host, from Hermes's own session tables.

    Ollama exposes NO queue depth (/api/ps lists resident models, /metrics is
    404), so the earlier "queue" bar had no data source at all and was pinned
    to zero forever. Hermes knows what it dispatched and has not finished, so
    the depth is derived here instead of invented.
    """
    out = {}
    dbs = [str(p.db) for p in CFG.live_profiles()]
    for db in dbs:
        try:
            con = _open_store(db)
            for url, n in con.execute(INFLIGHT_SQL):
                host = re.sub(r"/v1/?$", "", (url or "").rstrip("/"))
                out[host] = out.get(host, 0) + (n or 0)
            con.close()
        except Exception:
            continue
    return out


FLEET_STATUS_URL = os.environ.get("LLM_TELEMETRY_FLEET_STATUS_URL", "http://127.0.0.1:11434/status")


def fleet_queue():
    """The fleet hub's own admission queue (openjev-ollama :11434 /status).

    This is the background queue list: requests the hub holds while every
    eligible GPU slot is busy, per host. Ollama itself exposes no queue, and
    the old Hermes-session estimate counted requests already RUNNING, not
    waiting. Returns None when the hub is unreachable so the UI can fall back.
    """
    st = None
    err = None
    # The hub is sometimes busy for several seconds (single event loop serving
    # streaming generations); retry, then reuse the last good snapshot briefly
    # so the Queue lane does not flap to the old estimate.
    for timeout in (4, 8):
        try:
            st, _ = jget(FLEET_STATUS_URL, timeout=timeout)
            break
        except Exception as ex:
            err = str(ex)[:80]
    if st is None:
        try:
            prev = json.load(open(OUT))
            pf = prev.get("fleet") or {}
            age = int(time.time()) - int(pf.get("fetched_ts") or prev.get("ts") or 0)
            if pf.get("ok") and age <= 120:
                pf = dict(pf, stale_s=age, err=err)
                return pf
        except Exception:
            pass
        return {"ok": False, "err": err, "hosts": []}
    q = st.get("queue") or {}
    by_host = q.get("by_host") or {}
    hosts = []
    for h in st.get("hosts") or []:
        url = h.get("url") or ""
        bq = by_host.get(url) or {}
        hosts.append({
            "name": h.get("name") or url,
            "url": url,
            "state": h.get("state"),
            "queued": int(h.get("queued") or bq.get("depth") or 0),
            "inflight": int(h.get("inflight") or 0),
            "slots": h.get("slots"),
            "oldest_wait_s": bq.get("oldest_wait_s"),
            "by_priority": bq.get("by_priority") or {},
            "secondary": bool(h.get("secondary")),
        })
    return {
        "ok": True,
        "fetched_ts": int(time.time()),
        "source": FLEET_STATUS_URL,
        "depth": int(q.get("depth") or sum(h["queued"] for h in hosts)),
        "hosts_total": st.get("hosts_total", len(hosts)),
        "hosts_up": st.get("hosts_up"),
        "clients_waiting": q.get("clients_waiting") or [],
        "hosts": hosts,
    }


def local_ips():
    """IPs of THIS machine, so a host we can measure directly is recognised."""
    ips = {"127.0.0.1", "localhost"}
    try:
        r = subprocess.run(["hostname", "-I"], capture_output=True, text=True, timeout=4)
        ips.update(r.stdout.split())
    except Exception:
        pass
    return ips


def machine_load():
    """CPU + GPU utilisation for the LOCAL box only.

    Remote Ollama hosts expose no telemetry, so rather than guess, they simply
    carry no cpu/gpu fields and the UI omits those bars for them.
    """
    out = {}
    try:
        with open("/proc/loadavg") as f:
            la = float(f.read().split()[0])
        ncpu = os.cpu_count() or 1
        out["cpu"] = round(min(100.0, la / ncpu * 100), 1)
        out["load1"] = la
        out["ncpu"] = ncpu
    except Exception:
        pass
    try:
        r = subprocess.run(
            ["nvidia-smi", "--query-gpu=index,name,utilization.gpu,memory.used,"
             "memory.total,temperature.gpu",
             "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=6)
        gpus = []
        for line in r.stdout.strip().splitlines():
            parts = [x.strip() for x in line.split(",")]
            if len(parts) < 6:
                continue
            gpus.append({"i": int(parts[0]), "name": parts[1],
                         "util": float(parts[2]), "used": float(parts[3]),
                         "total": float(parts[4]), "temp": float(parts[5])})
        if gpus:
            out["gpus"] = gpus
            out["gpu"] = round(sum(g["util"] for g in gpus) / len(gpus), 1)
            tot = sum(g["total"] for g in gpus) or 1
            out["gpu_mem"] = round(sum(g["used"] for g in gpus) / tot * 100, 1)
    except Exception:
        pass
    return out


def _spellings(base, lan):
    """Same machine, different spelling: loopback <-> this box's LAN IPs."""
    m = re.match(r"(https?://)([^/:]+)(:\d+)", base)
    if not m:
        return set()
    sch, host, port = m.groups()
    if host in ("localhost", "127.0.0.1"):
        return {f"{sch}{ip}{port}" for ip in lan}
    if host in lan:
        return {f"{sch}localhost{port}", f"{sch}127.0.0.1{port}"}
    return set()


def _collapse_loopback_twins(hosts):
    """Fold a fully-down host card whose every URL is an alternate spelling of
    a machine that is already up under another card.

    Ollama binds to 127.0.0.1 by default, so after discover() expands loopback
    URLs into LAN spellings, the LAN twin of a loopback-bound server fails TCP.
    group() keys down endpoints by base URL, which would surface a phantom
    "down" card for a machine that is demonstrably alive. Up/up twins need no
    help: the fingerprint merge in group() already collapses those.
    """
    if len(hosts) < 2:
        return hosts
    up_urls = [u["base"] for h in hosts if h["up"] for u in h["urls"]]
    if not up_urls:
        return hosts
    lan = {ip for ip in local_ips()
           if ip.count(".") == 3 and not ip.startswith("169.254.")
           and ip not in ("127.0.0.1", "localhost")}
    keep = []
    for h in hosts:
        if h["up"]:
            keep.append(h)
            continue
        if all(_spellings(u["base"], lan) & set(up_urls) for u in h["urls"]):
            continue
        keep.append(h)
    return keep


def main():
    try:
        cache = json.load(open(CAPS_CACHE))
    except Exception:
        cache = {}

    eps = [probe(b, cache) for b in discover()]
    hosts = _collapse_loopback_twins(group(eps))
    work = local_work()

    for h in hosts:
        agg = {"calls": 0, "tokens": 0, "last": 0, "tasks": {}, "models": {}, "profiles": []}
        for u in h["urls"]:
            w = work.get(u["base"])
            if not w:
                continue
            agg["calls"] += w["calls"]
            agg["tokens"] += w["tokens"]
            agg["last"] = max(agg["last"], w["last"])
            for k, v in w["tasks"].items():
                agg["tasks"][k] = agg["tasks"].get(k, 0) + v
            for k, v in w["models"].items():
                agg["models"][k] = agg["models"].get(k, 0) + v
            agg["profiles"] = sorted(set(agg["profiles"]) | set(w["profiles"]))
        h["work"] = agg

    flying = inflight()
    mine = local_ips()
    load = machine_load()
    for h in hosts:
        h["queue"] = sum(flying.get(u["base"], 0) for u in h["urls"])
        is_local = any(
            re.sub(r"^https?://", "", u["base"]).split(":")[0] in mine
            for u in h["urls"])
        h["is_self"] = is_local
        if is_local and load:
            h["load"] = load

    data = stamp({"ts": int(time.time()), "hosts": hosts,
                  "endpoints": len(eps), "physical": len(hosts),
                  "fleet": fleet_queue()})
    check("ollama", data)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f, separators=(",", ":"), default=str)
    os.replace(tmp, OUT)
    try:
        json.dump(cache, open(CAPS_CACHE, "w"))
    except OSError:
        pass
    up = sum(1 for h in hosts if h["up"])
    print(f"{OUT}  ({len(eps)} endpoints -> {len(hosts)} hosts, {up} up)")


if __name__ == "__main__":
    sys.exit(main())
