"""Read-only connections to a Hermes profile's state store.

Hermes moved its session stores from SQLite (state.db) to PostgreSQL (database
"hermes" on pg-main, one schema per profile: h_state for the default profile,
h_profiles_<name>_state for named ones).  The frozen state.db files stay on disk
but stop changing, so every collector opens its store through open_ro(): the
PostgreSQL schema when it exists, the SQLite file otherwise.

The PostgreSQL connection mimics the small sqlite3 surface the collectors use
(execute/fetchone/fetchall/iteration/close, qmark parameters) and translates the
SQLite-only SQL they contain.  Database errors are re-raised as
sqlite3.OperationalError ("no such table" for a missing table) so the existing
error handling keeps working unchanged.
"""
from __future__ import annotations

import os
import re
import sqlite3
import time
from decimal import Decimal
from pathlib import Path

HERMES_HOME = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes")
DEFAULT_PG_DSN = "postgresql://hermes@127.0.0.1:55440/hermes"
DEFAULT_PG_PASSWORD_FILE = "~/.hermes/postgres/pg_password"

try:
    import psycopg
    from psycopg import sql as _pg_sql
except ImportError:  # pragma: no cover - SQLite-only installs
    psycopg = None  # type: ignore[assignment,unused-ignore]
    _pg_sql = None  # type: ignore[assignment,unused-ignore]

_SCHEMAS: tuple[float, set[str]] | None = None
_DISABLED = os.environ.get("LLM_TELEMETRY_HERMES_SQLITE_ONLY") == "1"


def schema_for(db) -> str:
    """Hermes's schema name for a state.db path (persistence.postgres.config.schema_name)."""
    path = Path(db).expanduser().resolve(strict=False)
    try:
        rel = path.relative_to(HERMES_HOME.resolve(strict=False))
    except ValueError:
        rel = Path(path.name)
    text = re.sub(r"[^a-z0-9]+", "_", str(rel.with_suffix("")).lower()).strip("_")
    return ("h_" + (text or "state"))[:63]


def _pg_settings():
    dsn = DEFAULT_PG_DSN
    pw_file = os.environ.get("HERMES_PG_PASSWORD_FILE") or DEFAULT_PG_PASSWORD_FILE
    try:
        import yaml

        cfg = yaml.safe_load((HERMES_HOME / "config.yaml").read_text(encoding="utf-8")) or {}
        section = ((cfg.get("persistence") or {}).get("postgres")) or {}
        dsn = str(section.get("dsn") or dsn)
        pw_file = str(section.get("password_file") or pw_file)
    except Exception:  # config is optional; the defaults are Hermes's own
        pass
    try:
        password = Path(pw_file).expanduser().read_text(encoding="utf-8").strip()
    except OSError:
        password = None
    return dsn, password


def _raw_connect():
    dsn, password = _pg_settings()
    kwargs = {"autocommit": True, "connect_timeout": 10, "prepare_threshold": None}
    if password:
        kwargs["password"] = password
    con = psycopg.connect(dsn, **kwargs)
    del password
    con.read_only = True
    zone = os.environ.get("TZ") or Path("/etc/localtime").resolve().as_posix().split("/zoneinfo/", 1)[-1]
    try:
        con.execute(_pg_sql.SQL("SET TIME ZONE {}").format(_pg_sql.Literal(zone)))
    except psycopg.Error:
        pass
    return con


def pg_schemas() -> set[str]:
    """Hermes state schemas that have a sessions table (cached for 60 s)."""
    global _SCHEMAS
    if _DISABLED or psycopg is None:
        return set()
    if _SCHEMAS and time.time() - _SCHEMAS[0] < 60:
        return _SCHEMAS[1]
    found: set[str] = set()
    try:
        con = _raw_connect()
        try:
            rows = con.execute("SELECT table_schema FROM information_schema.tables "
                               "WHERE table_name = 'sessions' AND table_schema LIKE 'h\\_%'").fetchall()
            found = {r[0] for r in rows}
        finally:
            con.close()
    except Exception:
        found = set()
    _SCHEMAS = (time.time(), found)
    return found


def backend_for(db) -> str:
    return "postgres" if schema_for(db) in pg_schemas() else "sqlite"


def exists(db) -> bool:
    """True when the profile has a readable store (PostgreSQL schema or state.db file)."""
    return backend_for(db) == "postgres" or os.path.exists(db)


_EXPR = r"(?:coalesce\([^)]*\)|[A-Za-z_][A-Za-z0-9_.]*)"


def _placeholders(sql: str) -> str:
    out, quote, i = [], None, 0
    while i < len(sql):
        ch = sql[i]
        if quote:
            out.append("%%" if ch == "%" else ch)
            if ch == quote:
                if i + 1 < len(sql) and sql[i + 1] == quote:
                    out.append(sql[i + 1])
                    i += 1
                else:
                    quote = None
        elif ch in ("'", '"'):
            quote = ch
            out.append(ch)
        elif ch == "?":
            out.append("%s")
        elif ch == "%":
            out.append("%%")
        elif ch == "-" and sql[i:i + 2] == "--":  # line comment: copy through, escaping %
            j = sql.find("\n", i)
            j = len(sql) if j < 0 else j
            out.append(sql[i:j].replace("%", "%%").replace("?", ""))
            i = j
            continue
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def translate(sql: str) -> str:
    """SQLite dialect used by the collectors -> PostgreSQL."""
    sql = re.sub(r"strftime\(\s*'%s'\s*,\s*'now'\s*\)", "EXTRACT(EPOCH FROM CURRENT_TIMESTAMP)::float8", sql, flags=re.I)
    sql = re.sub(rf"date\(\s*({_EXPR})\s*,\s*'unixepoch'\s*,\s*'localtime'\s*\)",
                 r"to_char(to_timestamp(\1), 'YYYY-MM-DD')", sql, flags=re.I)
    sql = re.sub(rf"strftime\(\s*'%H'\s*,\s*({_EXPR})\s*,\s*'unixepoch'\s*,\s*'localtime'\s*\)",
                 r"to_char(to_timestamp(\1), 'HH24')", sql, flags=re.I)
    sql = re.sub(r"group_concat\(\s*distinct\s+([A-Za-z_][A-Za-z0-9_.]*)\s*\)",
                 r"string_agg(distinct (\1)::text, ',')", sql, flags=re.I)
    if re.search(r"group_concat\(\s*tn\s*\)", sql, re.I):
        sql = re.sub(r"group_concat\(\s*tn\s*\)", "string_agg(tn::text, ',')", sql, flags=re.I)
        sql = re.sub(r"(limit\s+12\s*)\)\s*\)", r"\1) AS _grouped_tools)", sql, count=1, flags=re.I)
    sql = re.sub(r"group_concat\(\s*([A-Za-z_][A-Za-z0-9_.]*)\s*\)",
                 r"string_agg((\1)::text, ',')", sql, flags=re.I)
    return _placeholders(sql)


def _value(v):
    if isinstance(v, Decimal):
        return int(v) if v == v.to_integral_value() else float(v)
    return v


class _Cursor:
    def __init__(self, raw):
        self._raw = raw

    def fetchone(self):
        row = self._raw.fetchone()
        return None if row is None else tuple(_value(v) for v in row)

    def fetchall(self):
        return [tuple(_value(v) for v in row) for row in self._raw.fetchall()]

    def __iter__(self):
        for row in self._raw:
            yield tuple(_value(v) for v in row)

    @property
    def description(self):
        return self._raw.description


class PgConnection:
    """sqlite3-shaped, read-only view of one Hermes profile schema."""
    backend = "postgres"

    def __init__(self, schema: str):
        self.schema = schema
        self._raw = _raw_connect()
        self._raw.execute(_pg_sql.SQL("SET search_path TO {}, pg_catalog").format(_pg_sql.Identifier(schema)))

    def execute(self, sql, params=()):
        text = str(sql)
        if text.lstrip().lower().startswith("pragma"):
            return _Cursor(self._raw.execute("SELECT 1 WHERE false"))
        try:
            return _Cursor(self._raw.execute(translate(text), tuple(params or ())))
        except psycopg.errors.UndefinedTable as e:
            raise sqlite3.OperationalError(f"no such table: {e}") from e
        except psycopg.errors.UndefinedColumn as e:
            raise sqlite3.OperationalError(f"no such column: {e}") from e
        except psycopg.Error as e:
            raise sqlite3.OperationalError(f"postgres: {e}") from e

    def cursor(self):
        return self

    def close(self):
        try:
            self._raw.close()
        except Exception:
            pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
        return False


def open_ro(db):
    """Read-only connection to the store behind a state.db path (PostgreSQL first)."""
    schema = schema_for(db)
    if schema in pg_schemas():
        try:
            return PgConnection(schema)
        except Exception as e:  # pg-main down: fall back to the frozen SQLite copy
            if not os.path.exists(db):
                raise sqlite3.OperationalError(f"postgres unavailable: {e}") from e
    return sqlite3.connect(f"file:{db}?mode=ro", uri=True)
