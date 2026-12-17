# Shared PostgreSQL preparation

The Python analytics store now supports real PostgreSQL. Its SQLite behavior
and default path are unchanged. Set `LLM_TELEMETRY_BACKEND=postgres` to choose
PostgreSQL, with the optional `psycopg[binary]>=3,<4` dependency installed.
Supply `LLM_TELEMETRY_PG_DATABASE`, `LLM_TELEMETRY_PG_USER`, and
`LLM_TELEMETRY_PG_PASSWORD_FILE`. Host and port default to `127.0.0.1:55440`;
override them with `LLM_TELEMETRY_PG_HOST` and `LLM_TELEMETRY_PG_PORT`.
`LLM_TELEMETRY_PG_SCHEMA` defaults to `telemetry_analytics`. The password
file must have mode 600. No secret is logged.

The Node collector still uses synchronous `node:sqlite` and has no PostgreSQL
runtime backend. It also defaults to a separate `analytics-node.db` store.
Do not switch the Telemetry app as a whole to PostgreSQL yet. The Hermes-owned
`shared_metrics/metrics.sqlite3` is an external read-only source and is not
part of this copy.

For a future Python store cutover, stop writes, take a SQLite backup, then
run this one copy command from the repo root with the PostgreSQL variables
set in the invoking shell:

```sh
python3 scripts/copy_analytics_to_postgres.py "$HOME/.local/share/llm-telemetry/analytics.db"
```

The copy requires an empty destination, compares every row, and advances ID
sequences. It rolls back all inserted rows if any check fails. The current
default SQLite analytics file is absent, so this command is for a future
store with real data. The Node store needs its own adapter and copy procedure
before a whole-app cutover command can be written.

After a future verified copy and a production smoke check, set
`LLM_TELEMETRY_BACKEND=postgres` in the Python runtime environment. To roll
back, remove that setting and restore the original SQLite path. Copy any
events written only to PostgreSQL back to SQLite before rollback if they must
be kept. No service configuration was changed here.
