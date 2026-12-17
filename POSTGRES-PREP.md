# Shared PostgreSQL preparation

The Python analytics store defaults to
`~/.local/share/llm-telemetry/analytics.db`; this file is absent. The Node
collector has a separate `analytics-node.db` default, also absent. The
`~/.config/llm-telemetry/config.json` file contains endpoint aliases and a
report path, not a database setting. Hermes's
`~/.hermes/telemetry/shared_metrics/metrics.sqlite3` is a separate
Hermes-owned database and was not copied into this app's database.

`scripts/copy_sqlite_to_postgres.py` is a read-only SQLite snapshot copier with
row-count verification. It was exercised against a synthetic analytics store
fixture into `llm_telemetry_test` (one raw event, zero edges). It does not
install the production schema constraints or provide a PostgreSQL runtime
backend. Telemetry remains on SQLite until those pieces and a live data source
are identified and tested.
