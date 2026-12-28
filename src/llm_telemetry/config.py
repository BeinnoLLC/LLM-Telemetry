"""Runtime configuration for llm-telemetry.

Everything the collectors need to know about THIS machine lives here: which
agent profiles to read, which inference hosts to probe, where to write reports.
Nothing else in the codebase may hardcode a profile name, a home directory or
an IP address -- that was the main thing blocking this from being a shareable
project rather than one person's setup.

Resolution order (first hit wins):
  1. $LLM_TELEMETRY_CONFIG                     -- explicit path, for tests/CI
  2. $XDG_CONFIG_HOME/llm-telemetry/config.json
  3. ~/.config/llm-telemetry/config.json
  4. built-in defaults + autodiscovery

Autodiscovery exists so `pip install && run` does something useful on a stock
Hermes install without writing a config first: it finds the default profile at
~/.hermes and any profile under ~/.hermes/profiles/*. Custom display names
(the labels you actually recognise) still require a config file, because a
directory called "research-2" cannot tell us you label it "Research".
"""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass, field, asdict, fields
from pathlib import Path
from typing import Any


def _expand(p: str) -> str:
    return os.path.abspath(os.path.expanduser(os.path.expandvars(p)))


def _s190_pg_enabled() -> bool:
    """S190-TELPG: LLM_TELEMETRY_S190_PG=1 turns on PostgreSQL-backed profile discovery (default off)."""
    return os.environ.get("LLM_TELEMETRY_S190_PG", "").lower() in ("1", "true", "yes", "on")


def _s190_pg_schemas() -> set:
    try:
        from . import hermes_store as _hs
        return _hs.pg_schemas()
    except Exception:
        return set()


def _s190_has_schema(db: str) -> bool:
    try:
        from . import hermes_store as _hs
        return _hs.schema_for(db) in _s190_pg_schemas()
    except Exception:
        return False


@dataclass
class Profile:
    """One agent profile: a display name plus the directory holding its state.

    `home` is the profile root, NOT the database path -- the collectors derive
    state.db, config.yaml and logs/errors.log from it, so a profile that is
    missing one of those still works for the others.
    """

    name: str
    home: str

    def __post_init__(self) -> None:
        self.home = _expand(self.home)

    @property
    def db(self) -> str:
        return os.path.join(self.home, "state.db")

    @property
    def config(self) -> str:
        return os.path.join(self.home, "config.yaml")

    @property
    def errors_log(self) -> str:
        return os.path.join(self.home, "logs", "errors.log")

    def exists(self) -> bool:
        if os.path.exists(self.db):
            return True
        # S190-TELPG: the state.db was archived but the profile's PostgreSQL schema is live
        return _s190_pg_enabled() and _s190_has_schema(self.db)


@dataclass
class Config:
    profiles: list[Profile] = field(default_factory=list)
    inference_endpoints: list[str] = field(default_factory=list)
    local_host_patterns: list[str] = field(default_factory=lambda: [
        "127.0.0.1", "localhost", "::1",
        "192.168.", "10.", "172.16.", "172.17.", "172.18.", "172.19.",
        "172.2", "172.30.", "172.31.", ".local", ".internal", ".lan",
    ])
    reports_dir: Path = Path("~/.local/share/llm-telemetry/reports")
    endpoint_aliases: dict[str, str] = field(default_factory=dict)
    port: int = 8477
    bind: str = "0.0.0.0"
    electricity_rate_kwh: float = 0.047
    gpu_draw_watts: float = 350
    host_overhead_watts: float = 90
    live_poll_interval_s: float = 5.0
    analytics_rebuild_interval_s: float = 60.0
    agent_home: str = ""
    exclude: list[str] = field(default_factory=list)
    resolution: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.reports_dir = Path(_expand(str(self.reports_dir)))
        self.reports_dir.mkdir(parents=True, exist_ok=True)
        self.profiles = [
            p if isinstance(p, Profile) else Profile(**p) for p in self.profiles
        ]
        # LLM_TELEMETRY_S190_PG may contain sensitive DB credentials; ensure it's never logged or exposed

    def profile(self, name: str) -> Profile | None:
        return next((p for p in self.profiles if p.name == name), None)

    def live_profiles(self) -> list[Profile]:
        """Profiles that actually have a database on disk.

        A configured-but-absent profile is skipped rather than fatal: people
        copy a config between machines and a missing profile should degrade to
        "not shown", not crash the collector.
        """
        return [p for p in self.profiles if p.exists()]

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["reports_dir"] = str(self.reports_dir)
        d["profiles"] = [{"name": p.name, "home": p.home} for p in self.profiles]
        return d


def _candidate_paths() -> list[str]:
    out = []
    env = os.environ.get("LLM_TELEMETRY_CONFIG")
    if env:
        out.append(_expand(env))
    xdg = os.environ.get("XDG_CONFIG_HOME")
    if xdg:
        out.append(_expand(f"{xdg}/llm-telemetry/config.json"))
    out.append(_expand("~/.config/llm-telemetry/config.json"))
    return out


def autodiscover_profiles(agent_home: str = "~/.hermes") -> list[Profile]:
    """Find agent profiles without being told where they are.

    The default profile lives at the agent home itself; named profiles live one
    level down under profiles/. Only directories containing a state.db count,
    which keeps stray folders (caches, backups) out of the list.
    """
    home = _expand(agent_home)
    found: list[Profile] = []
    s190 = _s190_pg_enabled()  # S190-TELPG
    has_root_db = os.path.exists(os.path.join(home, "state.db")) or (
        s190 and _s190_has_schema(os.path.join(home, "state.db")))
    if has_root_db:
        found.append(Profile(name="default", home=home))
    pdir = os.path.join(home, "profiles")
    if os.path.isdir(pdir):
        for entry in sorted(os.listdir(pdir)):
            sub = os.path.join(pdir, entry)
            if s190 and (entry.startswith(".") or not os.path.isdir(sub)):
                continue  # S190-TELPG: .deleted/ and stray files are not profiles
            if os.path.exists(os.path.join(sub, "state.db")) or (
                    s190 and _s190_has_schema(os.path.join(sub, "state.db"))):
                # profiles/default/ is a stale stub when the root home
                # already holds the real state.db — the root IS the
                # default profile. Shadowing it with an empty DB makes
                # every collector crash on "no such table: sessions".
                if entry == "default" and has_root_db:
                    continue
                found.append(Profile(name=entry, home=sub))
    return found


def resolve_agent_home(configured=None):
    """Where the agent keeps its profiles (P5-03, #52).

    Precedence: $LLM_TELEMETRY_AGENT_HOME, then config agent_home, then
    ~/.hermes. Relative paths resolve against the current directory and ~ is
    expanded, so the same value means the same place wherever it is read.
    """
    env = os.environ.get("LLM_TELEMETRY_AGENT_HOME")
    if env:
        return _expand(env)
    if configured:
        return _expand(configured)
    return _expand("~/.hermes")


def resolve_profiles(configured, agent_home, exclude=()):
    """Merge configured profiles with discovered ones (P5-01/02, #50 #51).

    configured is None when the config file has no "profiles" key: pure
    autodiscovery. An empty list is an explicit request for zero profiles and
    is honoured (the old truthiness check turned [] into "discover
    everything", which is how the sample build read the real ~/.hermes).

    A non-empty list is a MODIFIER on discovery, not a replacement: configured
    entries win on a name collision, discovered profiles not named are
    appended, and exclude is the only way to drop one. The tool never
    silently omits a profile that exists on disk.

    Returns (profiles, report); the report is what P5-04 renders.
    """
    report = {"agent_home": agent_home, "discovered": [], "configured": [],
              "excluded": [], "failed": [], "mode": ""}
    exclude = set(exclude or ())

    if configured is not None and len(configured) == 0:
        report["mode"] = "explicit-empty"
        return [], report

    discovered = autodiscover_profiles(agent_home)
    report["discovered"] = [p.name for p in discovered]

    if configured is None:
        report["mode"] = "discovered"
        merged = list(discovered)
    else:
        report["mode"] = "merged"
        conf = [p if isinstance(p, Profile) else Profile(**p) for p in configured]
        report["configured"] = [p.name for p in conf]
        names = {p.name for p in conf}
        merged = conf + [p for p in discovered if p.name not in names]

    out = []
    for p in merged:
        if p.name in exclude:
            report["excluded"].append({"name": p.name, "reason": "listed in config exclude"})
            continue
        out.append(p)
    return out, report


def load(path=None):
    """Load config from disk; profiles come from resolve_profiles()."""
    paths = [_expand(path)] if path else _candidate_paths()
    raw = {}
    src = None
    for p in paths:
        if os.path.exists(p):
            with open(p) as f:
                raw = json.load(f)
            src = p
            break
    known = {f.name for f in fields(Config)}
    unknown = [k for k in raw if k not in known]
    if unknown:
        print(f"config: ignoring unknown key(s) in {src}: "
              f"{', '.join(sorted(unknown))}", file=sys.stderr)
    configured = raw.get("profiles") if "profiles" in raw else None
    kwargs = {k: v for k, v in raw.items() if k in known and k != "profiles"}
    cfg = Config(**kwargs)
    cfg.agent_home = resolve_agent_home(raw.get("agent_home"))
    if not os.path.isdir(cfg.agent_home) and configured != []:
        print(f"config: agent home not found: {cfg.agent_home} "
              f"(set LLM_TELEMETRY_AGENT_HOME or agent_home in the config)",
              file=sys.stderr)
    cfg.profiles, cfg.resolution = resolve_profiles(
        configured, cfg.agent_home, raw.get("exclude"))
    cfg.resolution["config_file"] = src
    if configured == []:
        print(f"config: {src} sets \"profiles\": [] -- no profiles will be read",
              file=sys.stderr)
    return cfg


_cached: Config | None = None


def get() -> Config:
    """Process-wide config singleton."""
    global _cached
    if _cached is None:
        _cached = load()
    return _cached
