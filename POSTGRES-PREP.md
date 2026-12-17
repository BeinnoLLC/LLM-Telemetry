# Shared PostgreSQL preparation

The Python analytics store defaults to
`~/.local/share/llm-telemetry/analytics.db`; this file is absent. The Node
collector has a separate `analytics-node.db` default, also absent. The
`~/.config/llm-telemetry/config.json` file contains endpoint aliases and a
report path, not a database setting. Hermes's
`~/.hermes/telemetry/shared_metrics/metrics.sqlite3` is a separate
Hermes-owned database and was not copied into this app's database.

The Node `AnalyticsStore` now selects PostgreSQL when
`LLM_TELEMETRY_BACKEND=postgres`. It uses the same `telemetry_analytics` schema
as the Python store from commit `d213141`. Configure
`LLM_TELEMETRY_PG_DATABASE`, `LLM_TELEMETRY_PG_USER` (default
`app_llm_telemetry`), `LLM_TELEMETRY_PG_PASSWORD_FILE` (default
`~/.config/llm-telemetry/postgres_password`), and optionally host and port.
The password file must have mode 600. Without the backend setting, Node still
uses SQLite. The Node backend test passed against `llm_telemetry_test`.

At a later authorized cutover, stop both Python and Node collector writes,
identify the actual analytics SQLite file, and take a SQLite online backup.
The current default `analytics-node.db` is absent, so there is no live Node
data to copy. With a snapshot at `SNAPSHOT.db`, run the existing verified
Python copier and then enable both collectors:

```sh
export LLM_TELEMETRY_BACKEND=postgres
export LLM_TELEMETRY_PG_DATABASE=llm_telemetry
export LLM_TELEMETRY_PG_USER=app_llm_telemetry
export LLM_TELEMETRY_PG_PASSWORD_FILE="$HOME/.config/llm-telemetry/postgres_password"
export LLM_TELEMETRY_PG_HOST=127.0.0.1
export LLM_TELEMETRY_PG_PORT=55440
../../.venv/bin/python -m pip install 'psycopg[binary]>=3,<4'
../../.venv/bin/python scripts/copy_analytics_to_postgres.py SNAPSHOT.db
# Configure the same variables for the Python and Node collector services and restart them.
```

The copier requires empty target tables. If both SQLite files contain distinct
data, merge and verify them before this step. Removing
`LLM_TELEMETRY_BACKEND` restores SQLite runtime selection; any later
PostgreSQL writes need a reverse copy to keep them.
