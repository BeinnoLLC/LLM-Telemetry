"""Collect telemetry from Hermes profiles and ingest into analytics store.

Hermes keeps session data in PostgreSQL (database "hermes" on pg-main, one schema per
profile store: h_state for the default profile, h_profiles_<name>_state for named ones).
The frozen SQLite files are only read for a profile that has no PostgreSQL schema:
  - ~/.hermes/state.db (default profile sessions)
  - ~/.hermes/profiles/*/state.db (named profile sessions)

This module:
  - Discovers all profiles and their state.db files
  - Reads session records from the state.db schema
  - Extracts usage metrics (tokens, cost, model, profile)
  - Detects orchestration signals (subagent spawns, cross-profile calls, etc.)
  - Writes raw events to the analytics store
"""

from __future__ import annotations

import logging
import os
import re
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from .analytics_store import (
    AnalyticsStore,
    EventSource,
    EventType,
    RawEvent,
    get_store,
)

logger = logging.getLogger(__name__)

DEFAULT_PG_DSN = "postgresql://hermes@127.0.0.1:55440/hermes"
DEFAULT_PG_PASSWORD_FILE = "~/.hermes/postgres/pg_password"
_SQLITE_ERRORS: tuple[type[BaseException], ...] = (sqlite3.Error,)
try:  # psycopg is optional: without it every profile falls back to SQLite
    import psycopg
    from psycopg.rows import dict_row

    _SQLITE_ERRORS = (sqlite3.Error, psycopg.Error)
except ImportError:  # pragma: no cover
    psycopg = None  # type: ignore[assignment,unused-ignore]
    dict_row = None  # type: ignore[assignment,unused-ignore]


@dataclass
class HermesSession:
    """Parsed Hermes session metadata from state.db."""
    profile_name: str  # e.g., "default", "research"
    session_id: str  # Session ID from Hermes
    timestamp: float  # Unix timestamp
    workspace_id: Optional[str] = None  # Workspace ID if recorded
    model: Optional[str] = None  # Model used
    provider: Optional[str] = None  # Provider (ollama, openai, etc.)
    total_tokens: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    total_cost: float = 0.0
    message_count: int = 0
    tool_calls: int = 0
    errors: int = 0


def discover_hermes_profiles() -> list[tuple[str, Path]]:
    """Discover all Hermes profiles with state.db.
    
    Returns:
        List of (profile_name, state_db_path) tuples.
    """
    hermes_home = Path.home() / ".hermes"
    profiles = []

    # Default profile
    default_db = hermes_home / "state.db"
    if default_db.exists():
        profiles.append(("default", default_db))

    # Named profiles
    profiles_dir = hermes_home / "profiles"
    if profiles_dir.exists():
        for profile_dir in profiles_dir.iterdir():
            if profile_dir.is_dir():
                state_db = profile_dir / "state.db"
                if state_db.exists():
                    profiles.append((profile_dir.name, state_db))

    return sorted(profiles)


def hermes_schema_for_profile(profile_name: str) -> str:
    """The PostgreSQL schema Hermes assigns to a profile's state store (persistence.postgres.config.schema_name)."""
    rel = "state" if profile_name == "default" else f"profiles/{profile_name}/state"
    text = re.sub(r"[^a-z0-9]+", "_", rel.lower()).strip("_")
    return ("h_" + (text or "state"))[:63]


def _profile_name_for_schema(schema: str) -> str:
    # S170: a profile's directory name (``sp-video``) maps to ``h_profiles_sp_video_state``; take the real
    # name from disk so a profile whose state.db moved to PostgreSQL keeps the name its old rows carry.
    profiles_dir = Path.home() / ".hermes" / "profiles"
    try:
        for entry in profiles_dir.iterdir():
            if entry.is_dir() and hermes_schema_for_profile(entry.name) == schema:
                return entry.name
    except OSError:
        pass
    name = schema[2:] if schema.startswith("h_") else schema
    if name == "state":
        return "default"
    if name.startswith("profiles_"):
        name = name[len("profiles_"):]
    if name.endswith("_state"):
        name = name[: -len("_state")]
    return name


def _pg_settings() -> tuple[str, str | None]:
    """DSN and password exactly where Hermes keeps them (config.yaml persistence.postgres, password file)."""
    dsn, pw_file = DEFAULT_PG_DSN, os.environ.get("HERMES_PG_PASSWORD_FILE") or DEFAULT_PG_PASSWORD_FILE
    try:
        import yaml

        cfg = yaml.safe_load((Path.home() / ".hermes" / "config.yaml").read_text(encoding="utf-8")) or {}
        section = ((cfg.get("persistence") or {}).get("postgres")) or {}
        dsn = str(section.get("dsn") or dsn)
        pw_file = str(section.get("password_file") or pw_file)
    except Exception as exc:  # health: allow BLE001 -- config is optional, defaults are Hermes's own
        logger.debug(f"Hermes config not read for PostgreSQL settings: {exc}")
    try:
        password = Path(pw_file).expanduser().read_text(encoding="utf-8").strip()
    except OSError:
        password = None
    return dsn, password


def connect_hermes_postgres():
    """Autocommit psycopg connection to the Hermes database, or None when PostgreSQL is unreachable."""
    if psycopg is None:
        return None
    dsn, password = _pg_settings()
    try:
        kwargs: dict[str, Any] = {"autocommit": True, "row_factory": dict_row, "connect_timeout": 10, "prepare_threshold": None}
        if password:
            kwargs["password"] = password
        return psycopg.connect(dsn, **kwargs)
    except psycopg.Error as exc:
        logger.warning(f"Hermes PostgreSQL unavailable, falling back to SQLite: {exc}")
        return None


def discover_postgres_profiles(conn) -> dict[str, str]:
    """profile name -> schema for every Hermes state schema that has a sessions table."""
    rows = conn.execute(
        "SELECT table_schema FROM information_schema.tables "
        "WHERE table_name = 'sessions' AND table_schema LIKE 'h\\_%'"
    ).fetchall()
    found: dict[str, str] = {}
    for row in rows:
        schema = row["table_schema"]
        if schema.endswith("_state") and "recovered" not in schema and schema != "h_shared_state":
            found[_profile_name_for_schema(schema)] = schema
    return found


class _PgCursor:
    """The two cursor calls the orchestration detector makes, answered from one PostgreSQL schema."""

    def __init__(self, conn, schema: str) -> None:
        self._conn, self._schema = conn, schema
        self._rows: list[dict[str, Any]] = []

    def execute(self, sql: str, params: tuple = ()) -> "_PgCursor":
        self._conn.execute(f'SET search_path TO "{self._schema}", public')
        self._rows = self._conn.execute(sql.replace("?", "%s"), params).fetchall()
        return self

    def fetchall(self) -> list[dict[str, Any]]:
        return self._rows


def ingest_hermes_profiles(store: AnalyticsStore | None = None) -> int:
    """Discover and ingest all Hermes profile sessions into the analytics store.
    
    Args:
        store: AnalyticsStore instance. If None, uses the global singleton.
    
    Returns:
        Total number of events written to the store.
    """
    if store is None:
        store = get_store()

    sqlite_profiles = dict(discover_hermes_profiles())
    pg = connect_hermes_postgres()
    schemas: dict[str, str] = {}  # schema -> derived profile name
    if pg is not None:
        try:
            schemas = {schema: name for name, schema in discover_postgres_profiles(pg).items()}
        except _SQLITE_ERRORS as exc:
            logger.warning(f"Could not list Hermes PostgreSQL schemas: {exc}")
    # profile name (as on disk) -> its PostgreSQL schema, when it has one
    pg_profiles: dict[str, str] = {}
    for name in sqlite_profiles:
        schema = hermes_schema_for_profile(name)
        if schema in schemas:
            pg_profiles[name] = schema
    for schema, name in schemas.items():  # schemas whose profile has no state.db on disk any more
        if schema not in pg_profiles.values():
            pg_profiles[name] = schema
    if not sqlite_profiles and not pg_profiles:
        logger.info("No Hermes profiles found in ~/.hermes/")
        if pg is not None:
            pg.close()
        return 0

    total_events = 0
    try:
        for profile_name in sorted(set(pg_profiles) | set(sqlite_profiles)):
            pg_schema = pg_profiles.get(profile_name)
            try:
                if pg_schema is not None:
                    total_events += _ingest_one(store, profile_name, _PgCursor(pg, pg_schema), _pg_rows(pg, pg_schema), f"postgres:{pg_schema}")
                else:
                    total_events += _ingest_sqlite_profile(store, profile_name, sqlite_profiles[profile_name])
            except _SQLITE_ERRORS + (OSError,) as e:
                logger.warning(f"Failed to ingest from {profile_name}: {e}")
                continue
    finally:
        if pg is not None:
            pg.close()

    return total_events


def _pg_rows(conn, schema: str) -> list[dict[str, Any]]:
    conn.execute(f'SET search_path TO "{schema}", public')
    return conn.execute("SELECT * FROM sessions ORDER BY started_at DESC LIMIT 1000").fetchall()


def _ingest_sqlite_profile(store: AnalyticsStore, profile_name: str, state_db_path: Path) -> int:
    conn = sqlite3.connect(state_db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    try:
        try:
            cursor.execute("SELECT * FROM sessions ORDER BY started_at DESC LIMIT 1000")
            rows = [dict(r) for r in cursor.fetchall()]
        except sqlite3.OperationalError as e:
            logger.debug(f"No sessions table in {profile_name}: {e}")
            return 0
        return _ingest_one(store, profile_name, cursor, rows, f"sqlite:{state_db_path}")
    finally:
        conn.close()


def _ingest_one(store: AnalyticsStore, profile_name: str, cursor: Any, rows: list[dict[str, Any]], origin: str) -> int:
    events_this_profile = 0
    for row_dict in rows:
        session = _parse_hermes_session_row(profile_name, row_dict)
        if not session:
            continue
        event = RawEvent(
            source=EventSource.HERMES,
            profile_or_agent=profile_name,
            session_id=session.session_id,
            timestamp=session.timestamp,
            event_type=EventType.SESSION_START,
            payload={
                "workspace_id": session.workspace_id,
                "model": session.model,
                "provider": session.provider,
                "tokens": {
                    "input": session.input_tokens,
                    "output": session.output_tokens,
                    "total": session.total_tokens,
                },
                "cost": {"total": session.total_cost},
                "message_count": session.message_count,
                "tool_calls": session.tool_calls,
                "errors": session.errors,
            },
            workspace_id=session.workspace_id,
        )
        row_id = store.write_event(event)
        if row_id is not None:
            events_this_profile += 1
            logger.debug(f"Ingested Hermes session {profile_name}/{session.session_id}")
        _detect_hermes_orchestration_signals(session, store, cursor)
    if events_this_profile > 0:
        logger.info(f"Ingested {events_this_profile} sessions from {profile_name} profile ({origin})")
    return events_this_profile


def _parse_hermes_session_row(profile_name: str, row: dict[str, Any]) -> Optional[HermesSession]:
    """Parse a single session row from Hermes state.db.
    
    Hermes sessions table has detailed schema with: id, started_at, model,
    message_count, tool_call_count, input/output/cache/reasoning tokens,
    actual_cost_usd, profile_name, etc.
    """
    try:
        session_id = row.get("id") or row.get("session_id") or ""
        if not session_id:
            return None

        # Parse timestamp - Hermes uses started_at
        timestamp = None
        if "started_at" in row and row["started_at"]:
            try:
                val = row["started_at"]
                if isinstance(val, (int, float)):
                    timestamp = float(val)
                else:
                    dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
                    timestamp = dt.timestamp()
            except (ValueError, TypeError):
                timestamp = datetime.now(timezone.utc).timestamp()
        else:
            timestamp = datetime.now(timezone.utc).timestamp()

        session = HermesSession(
            profile_name=profile_name,
            session_id=session_id,
            timestamp=timestamp,
            workspace_id=row.get("chat_id"),  # Hermes uses chat_id for workspace-like grouping
            model=row.get("model"),
            provider=row.get("billing_provider") or "unknown",
        )

        # Extract token usage if available
        if "input_tokens" in row and row["input_tokens"]:
            session.input_tokens = int(row["input_tokens"])
        if "output_tokens" in row and row["output_tokens"]:
            session.output_tokens = int(row["output_tokens"])
        if "cache_read_tokens" in row and row["cache_read_tokens"]:
            session.total_tokens += int(row["cache_read_tokens"])
        if "cache_write_tokens" in row and row["cache_write_tokens"]:
            session.total_tokens += int(row["cache_write_tokens"])

        # Total = input + output + cache
        session.total_tokens = session.input_tokens + session.output_tokens

        # Extract cost
        if "actual_cost_usd" in row and row["actual_cost_usd"]:
            session.total_cost = float(row["actual_cost_usd"])

        # Extract message/tool counts
        if "message_count" in row and row["message_count"]:
            session.message_count = int(row["message_count"])
        if "tool_call_count" in row and row["tool_call_count"]:
            session.tool_calls = int(row["tool_call_count"])

        return session

    except (ValueError, TypeError, KeyError) as e:
        logger.debug(f"Failed to parse Hermes session row: {e}")
        return None


def _detect_hermes_orchestration_signals(
    session: HermesSession,
    store: AnalyticsStore,
    cursor: sqlite3.Cursor,
) -> None:
    """Analyze a Hermes session for orchestration signals.
    
    Look for:
    - Subagent spawns (delegate_task calls)
    - Cross-profile calls (profile switching)
    - Hermes→PI triggers
    
    Args:
        session: The parsed Hermes session.
        store: The analytics store to write edges to.
        cursor: Database cursor for querying related data.
    """
    # Try to query session_model_usage or other related tables for tool calls
    try:
        cursor.execute("""
            SELECT * FROM session_model_usage
            WHERE session_id = ?
            LIMIT 100
        """, (session.session_id,))
        tool_rows = cursor.fetchall()

        for tool_row in tool_rows:
            row_dict = dict(tool_row)
            tool_name = row_dict.get("tool_name") or row_dict.get("name") or ""

            # Detect subagent spawn (delegate_task)
            if "delegate" in tool_name.lower() or "subagent" in tool_name.lower():
                store.write_orchestration_edge(
                    timestamp=session.timestamp,
                    trigger_source=EventSource.HERMES,
                    trigger_profile_or_agent=session.profile_name,
                    trigger_session_id=session.session_id,
                    triggered_target="hermes:*",
                    signal_type="subagent_spawn",
                    payload={
                        "tool_name": tool_name,
                        "model": session.model,
                    },
                )

            # Detect cross-profile calls
            if "profile" in tool_name.lower() or "switch" in tool_name.lower():
                store.write_orchestration_edge(
                    timestamp=session.timestamp,
                    trigger_source=EventSource.HERMES,
                    trigger_profile_or_agent=session.profile_name,
                    trigger_session_id=session.session_id,
                    triggered_target="hermes:*",
                    signal_type="cross_profile_call",
                    payload={
                        "tool_name": tool_name,
                        "model": session.model,
                    },
                )

    except _SQLITE_ERRORS:
        # Table doesn't exist in this version
        pass
