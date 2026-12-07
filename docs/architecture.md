# Architecture

## Principle

Python collects; the browser renders; a versioned JSON contract sits between
them. This is the decision recorded in
[ADR 0001](adr/0001-language-and-runtime-split.md) (status in the file:
*proposed*; the code follows it). There is no application server: collectors run
on timers and write static JSON and HTML, and any HTTP server (or `file://`)
can show the result.

**Current state (Node/Next.js migration in progress).** The
[migration plan](plans/node-nextjs-migration.md) adds a second stack beside
this one: Node ports of the collectors in `packages/collectors/` and a Next.js
15 TypeScript app in `apps/web/`. Both read the same versioned JSON contract
(same `SCHEMA_VERSION`, same `schema/*.schema.json`). Today the Python stack
described below is the **only live dashboard** (port 8477). The Next app runs
only locally (8480 `npm run dev`, 8481 `npm run start` preview) and is checked
for parity against Python, but it is **not cut over**. The Node collectors write
to their own non-production directory (see [data-sources.md](data-sources.md)).
Merging to `main` deploys neither stack. Deploying is a manual local step
([setup-and-deploy.md](setup-and-deploy.md#deploy-after-a-merge-to-main)).

### Where each subsystem lives

| Subsystem | Location | Status |
|---|---|---|
| Python collectors, builder, server, CLI | `src/llm_telemetry/` | Live (port 8477) |
| Legacy front end (inlined into one HTML page) | `src/llm_telemetry/web/` | Live |
| Next.js app (pages, `app/api/*` routes, `lib/` loaders) | `apps/web/` | Dual-run; not cut over |
| Next app tests | `apps/web/tests/` (vitest, jsdom), `apps/web/e2e/` (Playwright) | CI-gated |
| Node collectors + CLI (`dist/cli.js`) | `packages/collectors/src/` | Dual-run; writes a separate reports dir |
| Python↔Node collector parity harness | `packages/collectors/parity/` | CI-gated (Python is the oracle) |
| Test entrypoint | `scripts/run-tests.mjs` (vitest → parity → leak gate → pytest) | CI `web` job |
| Leak gate | `scripts/check-leaks.mjs` (Node), `examples/check_no_leaks.py` (Python) | CI |
| Legacy suites | `tests/` (`run-all.js` DOM suites, `test_*.py`) | CI |

The rest of this page documents the Python stack, which is still the source of
truth for behaviour. The Node and Next code ports it and is held to it by the
parity suites.

## Components

| Component | Location | Role |
|---|---|---|
| Config | `src/llm_telemetry/config.py` | Resolves config file, agent home, profiles (autodiscovery + config + exclude) |
| Collectors | `src/llm_telemetry/collect_*.py` (16 modules), `probe_hosts.py`, `pricing.py` | Read sources, write JSON payloads to the reports dir |
| Pure helpers | `alerts.py`, `bandwidth.py`, `context_compaction.py`, `cost_attribution.py`, `delegations.py`, `energy.py`, `failures.py`, `latency.py`, `session_timeline.py`, `tool_outcomes.py`, `agents_alive.py`, `projects.py` | Math and rules, unit-tested without a database |
| Analytics store | `analytics_store.py`, `ingest_all.py`, `ingest_pi.py` | Durable SQLite store filled by the `ingest` commands |
| Schema | `src/llm_telemetry/schema.py`, `schema/*.schema.json`, `schema_check.py` | `SCHEMA_VERSION = 3`; JSON-schema subset validated at write time |
| Builder | `build_dashboard.py`, `webassets.py` | Inlines CSS, JS and payloads into one HTML file |
| Front end | `src/llm_telemetry/web/` (`dashboard.html` shell, `css/`, `js/`) | Static assets; ES modules in `web/js/` |
| Server | `serve.py` | Static server with no-store headers, one settings write endpoint, and the read-only Hive endpoints `/api/hive` (snapshot, `?since=` replay) and `/api/hive/stream` (SSE, at most 8 streams) |
| Hive collector | `src/llm_telemetry/hive.py` | Stdlib-only reader of the family graph, live workers, comms and per-face model/spend; feeds the Hive page through `serve.py` (not a timer-driven report file) |
| CLI | `cli.py` (`llm-telemetry`) | One entry point mapping subcommands to modules |
| Preflight | `doctor.py` | Read-only health check of the whole chain |
| Timers | `systemd/*.service`, `*.timer` | Schedules for build, probe, router, quota, rankings, serve |

Front-end modules (`web/js/`, the authoritative list and order is
`web/js/order.json`) include `palette`, `charts`, `views`, `flow`, `drawer`,
`diffdom`, `live`, `routerview`, `quotaview`, `router` and `main`. They are plain
ES modules; `webassets.py` inlines them in the order in
`web/js/order.json`, dropping imports and `export` keywords, so the shipped page
is one file with no bundler and no network dependency for its own code.

## Data flow

```mermaid
flowchart LR
  subgraph Sources
    H[Hermes profiles<br/>state.db + errors.log + config.yaml]
    P[PI workers<br/>~/.pi/agent-*/sessions JSONL]
    C[Claude Code / Codex<br/>JSONL transcripts]
    O[Ollama endpoints<br/>HTTP API]
    R[Router config<br/>config.yaml, auth.json, agent log]
    Q[Quota cache<br/>quota_cache.json]
    PR[Pricing catalogue<br/>OpenRouter, Nous]
    RK[OpenRouter rankings<br/>rankings-daily dataset]
  end

  subgraph Collectors
    CA[collect_analytics]
    CL[collect_live<br/>+ collect_pi_live<br/>+ collect_agent_worker_live]
    PH[probe_hosts]
    CR[collect_router]
    CQ[collect_quota]
    BC[build_costs / pricing]
    BR[build_rankings /<br/>collect_rankings]
    CLG[collect_logs, collect_transcripts,<br/>collect_session_timeline]
    HV[hive.py<br/>snapshot + frame ring]
  end

  H --> CA & CL & CLG
  P --> CL
  C --> CL
  O --> PH
  R --> CR
  Q --> CQ
  PR --> BC
  RK --> BR
  PH -->|ollama-data.json| CL
  H & P --> HV
  CL -->|live-data.json| HV
  CA -->|analytics-data.json| HV
  BC -->|costs-data.json| HV

  CA -->|analytics-data.json| BD[build_dashboard]
  CR -->|router-data.json| BD
  CQ -->|quota-data.json| BD
  BC -->|costs-data.json| BD
  BR -->|rankings-data.json| BD
  BD -->|inlines CSS, JS, payloads| HTML[(dashboard.html)]
  CL -->|live-data.json| SRV
  CLG -->|logs-data.json, transcripts.json,<br/>sessions/*.json| SRV
  HTML --> SRV[serve.py :8477]
  SRV --> B[Browser]
  B -->|polls live-data.json every 5s| SRV
  HV -->|/api/hive snapshot, ?since= replay| SRV
  SRV -->|/api/hive/stream SSE frames| B
```

### Two refresh paths

1. **Full rebuild** (about every 60 s, `llm-telemetry-build.timer`): the build
   unit runs `dashboard`, `quota`, `live`, `logs`, `costs`, `rankings`,
   `transcripts`, `session-timeline` in order (`systemd/llm-telemetry-build.service`).
   `build_dashboard` embeds `analytics-data.json`, `router-data.json`,
   `quota-data.json`, `costs-data.json` and `rankings-data.json` straight into
   `dashboard.html`.
2. **Fast live poll** (default every 5 s, `live_poll_interval_s`): the page
   fetches the small `live-data.json` and repaints only the live parts, so
   charts built from the full payload are not rebuilt on each tick
   (`web/js/live.js`, `LIVE_MS_DEFAULT = 5000`). The page also swaps in fresh
   full data in place (no page reload, so tab, profile and range survive) every
   `analytics_rebuild_interval_s` (default 60 s). Note: in the shipped systemd
   setup the *file* `live-data.json` is rewritten by the one-minute build
   cycle (the `live` step), so a 5 s poll sees new content at most once a minute
   unless `llm-telemetry live` is also run more often (**to confirm** for any
   given deployment). The Ollama host data inside it is the 5 s probe cache.

The host probe (`probe_hosts`) runs on its own 5-second timer because GPU
residency and queue depth change inside a single request. Telemetry carries an
`age`, so a dead probe shows as stale rather than as a confident old snapshot.

## Payload contract

- Every payload carries `schema_version` (`src/llm_telemetry/schema.py`).
  `build_dashboard.py` refuses to build from a payload with a different version
  and the page refuses to render a mismatch (`schemaProblem` in `views.js`).
- Collectors validate a payload against `schema/<tag>.schema.json` before
  writing, using a stdlib validator (`schema_check.py`) that implements `type`,
  `required`, `properties`, `items`, `additionalProperties` and errors on any
  other keyword. Schemas exist for `analytics`, `live`, `ollama`, `router`.
- `tests/bless.js --check` compares the structural signature of the committed
  sample payloads against frozen golden copies in `tests/fixtures/golden/`.
- Numbers are `number`, never `integer`; fields only some records carry are
  typed when present but not `required`.

## Privacy and safety choices (verified in code)

- Quota collector copies a whitelist of fields only and scrubs credential-shaped
  strings (`collect_quota.py`); the router collector copies only descriptive
  auth fields (`collect_router.py`).
- Claude/Codex/PI live collectors extract metadata only (session id, model,
  timestamps, token counts, coarse phase); message text and tool arguments are
  not copied (`collect_agent_worker_live.py`).
- Hermes live titles may come from the first user message (only when the
  session has no real title); credential-shaped strings are redacted before the
  text is cleaned and cut to 80 characters (`collect_live.py` `clean_title`).
  Claude/Codex/PI titles are the working-directory basename only.
- `serve.py` accepts config writes only from loopback clients, requires a custom
  header, whitelists numeric keys and writes atomically.
- `examples/check_no_leaks.py` scans committed samples, rendered pages and the
  schema directory for identifying patterns; CI runs it.

## Why static files

ADR 0001 rejected a dynamic server (FastAPI/Flask), a bundler and a Node
rewrite. That still describes the live Python stack. The later migration plan
([plans/node-nextjs-migration.md](plans/node-nextjs-migration.md)) reopened
the Node question, and that work is the dual-run described at the top of this
page. Collectors are fast (the ADR measured 0.36 s for analytics against a
2.2 GB database), so there is no need for request-time queries, and a static
artifact keeps "clone and open" true.
