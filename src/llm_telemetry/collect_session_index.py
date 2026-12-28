#!/usr/bin/env python3
"""P10-12 (#100): session_index — one small row per session in range, for
the Session Finder command palette. This is the ONE new SQL-touching
module for the ticket; everything else (matching, ranking, highlighting)
is pure client-side JS over this payload.

Deliberately excludes message CONTENT (full-text search over transcript
bodies is explicitly out of scope for this ticket -- the palette itself
says so and points at the existing but unused `messages_fts`/
`messages_fts_trigram` indexes as the real follow-up, never pretends to
cover it).
"""
from . import hermes_store as _hs


SESSION_INDEX_SQL = """
select s.id,
       coalesce(nullif(s.title,''),'(untitled)') as title,
       s.model,
       coalesce(s.source,'') as source,
       coalesce(s.git_branch,'') as branch,
       coalesce(s.cwd,'') as cwd,
       coalesce(s.end_reason,'') as end,
       coalesce(s.actual_cost_usd, s.estimated_cost_usd, 0) as cost,
       cast(coalesce(s.ended_at, s.last_activity_at, s.started_at) - s.started_at as integer) as dur_s,
       (select group_concat(distinct m.tool_name) from messages m
         where m.session_id = s.id and m.tool_name is not null and m.tool_name != '') as tools
from sessions s
where s.started_at >= ? and s.started_at <= ?
order by s.started_at desc
limit 2000
"""


# HERMES_S154: cache of per-session tool lists for the Session Finder index; default OFF (marker file ~/.cache/llm-telemetry/s154.on
# or HERMES_S154=1 enables, HERMES_S154=0 always disables). See patches/s154_session_index_patch.py.
import json as _s154_json  # noqa: E402
import os as _s154_os  # noqa: E402
import time as _s154_time  # noqa: E402
import zlib as _s154_zlib  # noqa: E402

_S154_BASE = _s154_os.path.join(_s154_os.path.expanduser("~/.cache/llm-telemetry"))
_S154_STATS = {"hit": 0, "miss": 0}
_S154_SQL = SESSION_INDEX_SQL.replace(
    """(select group_concat(distinct m.tool_name) from messages m
         where m.session_id = s.id and m.tool_name is not null and m.tool_name != '') as tools""",
    "(select max(m.id) from messages m where m.session_id = s.id) as mx,\n"
    "       coalesce(s.last_activity_at, s.ended_at, s.started_at) as la")


def _s154_enabled():
    v = _s154_os.environ.get("HERMES_S154", "").strip().lower()
    if v in ("0", "false", "no", "off"):
        return False
    if v in ("1", "true", "yes", "on"):
        return True
    return _s154_os.path.exists(_s154_os.path.join(_S154_BASE, "s154.on"))


def _s154_rows(con, from_ts, to_ts):
    """Rows shaped exactly like SESSION_INDEX_SQL's (10 columns, last = comma-joined tool names or None)."""
    schema = getattr(con, "schema", None)
    if not schema or _S154_SQL == SESSION_INDEX_SQL or not _s154_enabled():
        return con.execute(SESSION_INDEX_SQL, (from_ts, to_ts))
    try:
        ttl = float(_s154_os.environ.get("HERMES_S154_TTL", "300"))
        old_ttl = float(_s154_os.environ.get("HERMES_S154_OLD_TTL", "3600"))
        d = _s154_os.path.join(_S154_BASE, "s154")
        path = _s154_os.path.join(d, "%s.tools.json" % schema)
        try:
            with open(path) as fh:
                cache = _s154_json.load(fh)
            if not isinstance(cache, dict):
                cache = {}
        except (OSError, ValueError):
            cache = {}
        base = [tuple(r) for r in con.execute(_S154_SQL, (from_ts, to_ts))]
        now = _s154_time.time()
        new, need = {}, []
        mxmap = {r[0]: r[9] for r in base}
        for r in base:
            sid, mx = r[0], r[9]
            ent = cache.get(sid)
            la = r[10]
            base_ttl = ttl if (la is None or now - float(la) < 3600) else max(ttl, old_ttl)  # idle > 1 h: long TTL
            life = base_ttl * (0.5 + 0.5 * (_s154_zlib.crc32(sid.encode()) % 1000) / 1000.0)
            if (isinstance(ent, list) and len(ent) == 3 and ent[0] == mx and now - ent[1] < life):
                new[sid] = ent
            else:
                need.append(sid)
        _S154_STATS["hit"] += len(new)
        _S154_STATS["miss"] += len(need)
        for i in range(0, len(need), 400):
            chunk = need[i:i + 400]
            got = {}
            for sid, tools in con.execute(
                    "select m.session_id, group_concat(distinct m.tool_name) from messages m where m.session_id in (%s)"
                    " and m.tool_name is not null and m.tool_name != '' group by m.session_id" % ",".join("?" * len(chunk)),
                    tuple(chunk)):
                got[sid] = tools
            for sid in chunk:
                new[sid] = [mxmap[sid], now, got.get(sid)]
        if need or len(new) != len(cache):
            _s154_os.makedirs(d, mode=0o700, exist_ok=True)
            tmp = path + ".tmp%d" % _s154_os.getpid()
            fd = _s154_os.open(tmp, _s154_os.O_WRONLY | _s154_os.O_CREAT | _s154_os.O_TRUNC, 0o600)
            with _s154_os.fdopen(fd, "w") as fh:
                _s154_json.dump(new, fh)
            _s154_os.replace(tmp, path)
        return [r[:9] + (new[r[0]][2],) for r in base]
    except Exception:
        return con.execute(SESSION_INDEX_SQL, (from_ts, to_ts))


def _cwd_tail(cwd):
    """The last 1-2 path segments -- enough to recognize the project
    without a full path dominating the result row."""
    if not cwd:
        return ""
    parts = [p for p in cwd.rstrip("/").split("/") if p]
    return "/".join(parts[-2:]) if parts else ""


def build_session_index_payload(con, from_ts, to_ts):
    """con: a profile's state.db connection. from_ts/to_ts: unix seconds,
    the SAME range the rest of the payload is already scoped to (the
    date-range inputs on the page, converted to a day boundary by the
    caller) -- never a second, disagreeing range.

    Returns [{id, title, model, source, tools:[...], branch, cwd_tail,
    end, cost, dur}], exactly the shape the ticket's own Payload section
    specifies.
    """
    out = []
    for row in _s154_rows(con, from_ts, to_ts):
        sid, title, model, source, branch, cwd, end, cost, dur_s, tools = row
        out.append({
            "id": sid,
            "title": title,
            "model": model or "",
            "source": source,
            "tools": sorted(tools.split(",")) if tools else [],
            "branch": branch,
            "cwd_tail": _cwd_tail(cwd),
            "end": end,
            "cost": round(float(cost or 0), 4),
            "dur": int(dur_s) if dur_s is not None and dur_s >= 0 else 0,
        })
    return out


def build_session_index_by_profile(reports_dir=None):
    """Reads every profile's session_index over the full retained window
    (matches recent_sessions' own 48h lookback pattern generalized to
    the whole range the rest of the payload covers -- 90 days is the
    same horizon RECENT_ENDED and other long-lookback queries in this
    module use elsewhere, so the palette never disagrees with what the
    date-range picker can already select).
    """
    import time

    from . import collect_analytics as EA

    now = time.time()
    from_ts = now - 90 * 86400
    out = {}
    for name, db in EA.PROFILES.items():
        if not _hs.exists(db) or EA.unreadable(db):
            continue
        con = _hs.open_ro(db)
        try:
            out[name] = build_session_index_payload(con, from_ts, now)
        finally:
            con.close()
    return out
