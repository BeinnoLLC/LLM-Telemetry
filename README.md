# LLM Telemetry

Observability for a mixed LLM fleet — local Ollama boxes and hosted APIs on one
dashboard. Reads agent telemetry from SQLite, probes inference hosts, and
renders a single self-contained HTML page: live sessions, usage and spend by
model and provider, and an OpenRouter-style model price list. Deliberately
lightweight: orchestration, kanban, Hive, flow-graph, router, quota, rankings,
health, sessions and logs pages were removed (Hive lives in its standalone app).

![dashboard](docs/screenshot.png)

**Full documentation:** [docs/README.md](docs/README.md) — overview, architecture, data sources, dashboard guide, setup and deploy, development, glossary, roadmap.

> **Two stacks, one live.** The repo is midway through the Node/Next.js
> migration ([plan](docs/plans/node-nextjs-migration.md)). The Python stack
> (`src/llm_telemetry/`) is the only live dashboard, served on port 8477. The
> Next.js 15 app (`apps/web/`, ports 8480 dev / 8481 preview) and the Node
> collectors (`packages/collectors/`) run side by side for parity but are
> **not cut over**. A merge to `main` deploys nothing by itself. See
> [Repository layout](#repository-layout) and
> [docs/architecture.md](docs/architecture.md).

## Repository layout

| Path | What lives there |
|---|---|
| `src/llm_telemetry/` | Python collectors, dashboard builder, `serve.py`, CLI, schemas (`schema/*.schema.json`): the live stack |
| `apps/web/` | Next.js 15 + TypeScript app (the successor dashboard), `lib/` loaders reading the same JSON artifacts |
| `apps/web/tests/`, `apps/web/e2e/` | Vitest (jsdom) unit and legacy-suite ports; Playwright smoke and parity specs |
| `packages/collectors/` | Node ports of the collectors (`src/`), the Python↔Node parity harness (`parity/`), scheduler examples (`scheduler/`) |
| `scripts/run-tests.mjs` | One test entrypoint: apps/web vitest → test:parity → leak gate → `pytest -q tests` |
| `scripts/check-leaks.mjs` | Leak gate over committed samples and build outputs |
| `tests/` | Legacy JS DOM suites (`run-all.js`) and Python `test_*.py` suites |
| `examples/` | Synthetic sample config, agent home, payloads and generators |
| `.github/workflows/ci.yml` | `test` job (Python stack) and `web` job (Node/Next + all pytest) |

## Why

If you run models across several providers and a couple of GPU boxes, the
questions that matter are annoying to answer: *what is running right now, which
host is saturated, what did last week cost, and why did that request fail?*
This answers them from data you already have — no agent instrumentation, no
sidecar, no external service.

## What you get

- **Home** — the live board: KPIs, in-flight sessions, host load.
- **Live** — task queue, workers and provider headroom right now.
- **Usage / Cost** — calls, tokens, cache hits, spend by model, provider and task.
  Self-hosted models are costed from electricity, hosted ones from live rates.
- **Models** — every model's per-1M-token input / output / cache rates, pulled
  from OpenRouter's public models API (refreshed on a TTL and by
  `llm-telemetry-prices.timer`), with a what-if cost calculator.
- **Activity** — the per-model table and activity calendar, CSV export.
- **Live tail** — a drawer of tool calls and failures, colour-coded.

Every model, provider and tool has one stable colour across every chart,
verified perceptually (CIE76 ΔE) rather than by eye.

## Install

```bash
git clone git@github.com:BeinnoLLC/LLM-Telemetry.git
cd LLM-Telemetry
pip install -e .
```

Python 3.10+. Only dependency is PyYAML (to read agent configs).
`nvidia-smi` is used when present for GPU telemetry; absent is fine.

## Quick start

```bash
llm-telemetry config      # show what was autodiscovered
llm-telemetry dashboard   # collect + render
llm-telemetry serve       # http://localhost:8477/dashboard.html
```

### Fleet bar

The strip under the header is the fleet bar:

- **Kind filter** (All / Hermes / PI / Claude / Codex) with live-session counts.
  It narrows the Live tiles only; a kind with no sessions is dimmed, not hidden.
  The counts and the tiles come from the same list (profiles that are on, plus
  PI and Claude/Codex sessions), so "All N" is the number of tiles shown.
- **Profile chips** are the Hermes profile selector: click to show/hide a
  profile (at least one stays on). The kind filter and the chip strip are each a
  single Tab stop; use Left/Right/Home/End to move within them.
- **Manage** (or press **F**) opens a dialog that lists profiles and bots in
  groups with a group checkbox, plus per-profile colour and logo. Esc, the close
  button or a click outside returns focus to Manage. F is ignored while typing,
  while another dialog is open and on key repeat.

Profiles are autodiscovered from `~/.hermes`. To point it somewhere else, write
`~/.config/llm-telemetry/config.json`:

```json
{
  "profiles": [
    {"name": "work", "home": "~/.hermes"},
    {"name": "personal", "home": "~/.hermes/profiles/personal"}
  ],
  "reports_dir": "~/.local/share/llm-telemetry/reports",
  "port": 8477,
  "electricity_rate_kwh": 0.047,
  "gpu_draw_watts": 350,
  "host_overhead_watts": 90,
  "local_host_patterns": ["192.168.", "10.", "gpu-01"]
}
```

`LLM_TELEMETRY_CONFIG=/path/to.json` overrides the location.

## Commands

| Command | Does |
|---|---|
| `llm-telemetry config` | Print the resolved configuration and exit |
| `llm-telemetry doctor` | Read-only preflight — config, agent DBs, artifact ages vs their timer cadence, installed timers, payload schema, hosts; `--json`, `--offline`; exits 1 on any `fail` (#143) |
| `llm-telemetry dashboard` | Collect + render `dashboard.html` |
| `llm-telemetry analytics` | Write `analytics-data.json` from the agent DBs |
| `llm-telemetry live` | Write `live-data.json` (fast, for polling) |
| `llm-telemetry logs` | Write `logs-data.json` (event feed) |
| `llm-telemetry transcripts` | Write `transcripts.json` — windowed per-session chat for the transcript modal (#79) |
| `llm-telemetry session-timeline` | Write `sessions/<profile>/<id>.json` — one session's timeline (#94) |
| `llm-telemetry probe` | Probe inference hosts → `ollama-data.json` |
| `llm-telemetry costs` | Render the per-1M rate reference page |
| `llm-telemetry pricing` | Refresh the OpenRouter price-catalogue cache in place (`--force` bypasses the TTL) — owned by `llm-telemetry-prices.timer` (LST-209) |
| `llm-telemetry router` | Export router config, tiers, auth and routing decisions (read by the live feed) |
| `llm-telemetry quota` | Export per-profile provider quota headroom from the Hermes quota cache (Live view headroom) |
| `llm-telemetry ingest` | Ingest PI agent sessions and Hermes profile sessions into the durable analytics store, resolving orchestration edges (LST-240/LST-241) |
| `llm-telemetry ingest-pi` | Ingest PI agent sessions only into the analytics store (LST-241) |
| `llm-telemetry serve` | Serve reports with caching disabled (`--port N`, `--bind ADDR`, `--dir PATH`, `--open`; `--port 0` picks a free port and prints it) |

## Continuous updates

`systemd/` has user units: a 1-minute dashboard rebuild, a 5-second host probe,
an hourly router refresh, an hourly quota refresh, a daily OpenRouter price
refresh, and the HTTP server.
Install with:

```bash
cp systemd/*.service systemd/*.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now llm-telemetry-build.timer llm-telemetry-probe.timer \
  llm-telemetry-router.timer llm-telemetry-quota.timer \
  llm-telemetry-prices.timer llm-telemetry-serve
```

No systemd (e.g. a container)? Run `llm-telemetry router` and
`llm-telemetry quota` hourly from cron (`0 * * * * llm-telemetry router quota`).
If you skip the router one, the dashboard build re-collects router data whenever
`router-data.json` is more than 65 minutes old.

Quota headroom comes from the Hermes quota plugin's own cache — this repo never
holds a provider credential, so there is nothing here to re-authenticate. Run the
Hermes quota plugin's refresh first; a stale cache just means stale bars.

Host probing runs on its own fast timer because GPU residency and queue depth
change within a single request; the telemetry carries an `age` so a dead probe
shows as stale instead of silently serving a confident old snapshot.

## Versioning & Releases

This project uses **Semantic Versioning** (`MAJOR.MINOR.PATCH`) plus a separate,
monotonically increasing **build number**.

- **Single source of truth:** `version.json` at the repo root
  (`{"version": "MAJOR.MINOR.PATCH", "build": <int>}`). `scripts/bump-version.mjs`
  syncs it into `pyproject.toml`, `src/llm_telemetry/__init__.py` (`__version__` +
  `BUILD`), the three `package.json` files, and the generated
  `apps/web/lib/version.ts`. CI enforces alignment (`node scripts/bump-version.mjs check`).
- **SemVer rules:** `MAJOR` = breaking/contract change, `MINOR` = backwards-compatible
  feature, `PATCH` = backwards-compatible fix. Pre-`1.0` (`0.y.z`) may still change.
- **Build number:** an integer that increments on **every** bump (including `bump build`),
  tracked separately from the SemVer string. It is exposed by `/api/health` and the
  Settings page so a running instance can be identified precisely.
- **`lastUpdated`:** `/api/health` returns the build/commit time (ISO-8601), injected at
  build time (the Python build writes `reports/.buildstamp.json`; the Next build writes
  `apps/web/.buildstamp.json` via `prebuild`). It is never a live clock.

### Bump & release commands

```bash
node scripts/bump-version.mjs show          # print current version + build
node scripts/bump-version.mjs check         # verify every file matches version.json
node scripts/bump-version.mjs bump patch    # X.Y.Z -> X.Y.(Z+1), build +1
node scripts/bump-version.mjs bump minor    # X.Y.Z -> X.(Y+1).0, build +1
node scripts/bump-version.mjs bump major    # X.Y.Z -> (X+1).0.0, build +1
node scripts/bump-version.mjs bump build    # version unchanged, build +1
node scripts/bump-version.mjs set X.Y.Z     # set an explicit SemVer, build +1
```

Bumping does **not** create or push a git tag. After the release commit is merged,
create the tag manually (never pushed automatically by this repo):

```bash
VERSION=$(node scripts/bump-version.mjs show --version-only)
git tag -a "v${VERSION}" -m "v${VERSION}"
# push the tag ONLY when Hazem approves:
# git push origin "v${VERSION}"
```

`/api/health` (both the Python server and the Next app) is unauthenticated and returns:

```json
{"status":"ok","service":"llm-telemetry-<env>","version":"0.2.0","build":1,"lastUpdated":"2026-12-31T00:00:00Z"}
```

## Development

```bash
python3 examples/make_sample_data.py   # synthetic payloads
npm ci && npm ci --prefix tests        # workspace deps + pinned jsdom
node scripts/run-tests.mjs             # vitest + parity + leak gate + pytest
NODE_PATH=tests/node_modules node tests/run-all.js   # legacy DOM suites (jsdom)
python3 examples/check_no_leaks.py     # nothing identifying in samples
```

The `apps/web` gates are `npm run lint|typecheck|build|test|test:parity|test:e2e
-w apps/web`; see [apps/web/README.md](apps/web/README.md).

### Rendering the samples without touching your real data

The committed dashboard under `examples/reports/` is rendered from committed
fixture payloads only. Build it like this, on any machine, whether or not you
have a real agent home:

```bash
LLM_TELEMETRY_NO_COLLECT=1 \
LLM_TELEMETRY_CONFIG=examples/sample-config.json \
LLM_TELEMETRY_AGENT_HOME=examples/agent-home \
python3 -m llm_telemetry.build_dashboard examples/reports/dashboard.html
```

The price sheet builds the same way, from a pinned sample catalogue so it
needs no network and does not churn when OpenRouter's prices move. The
standalone `costs.html` page is gone — the dashboard embeds the
_prices-data_ payload as its in-app Models view:

```bash
LLM_TELEMETRY_NO_COLLECT=1 \
LLM_TELEMETRY_CONFIG=examples/sample-config.json \
LLM_TELEMETRY_AGENT_HOME=examples/agent-home \
LLM_TELEMETRY_CATALOG=examples/reports/sample-catalog.json \
python3 -m llm_telemetry.build_dashboard examples/reports/dashboard.html
```

`examples/make_sample_catalog.py` regenerates that catalogue from a real
cache: the aliased models, one `:batch` SKU and every `-1` router sentinel,
so the edge cases stay covered.

- `LLM_TELEMETRY_NO_COLLECT=1` renders from the JSON already on disk; no
  collector runs.
- `examples/sample-config.json` sets `"profiles": []`, which now means **no
  profiles** (it used to mean "discover everything").
- `LLM_TELEMETRY_AGENT_HOME` points at an empty fixture directory, so nothing
  can be discovered even if a collector did run.

`tests/test_sample_isolation.py` enforces this: it builds the sample twice,
against an empty home and against a home holding a decoy profile, and fails
unless the two outputs are byte-identical. `tests/test_sample_artifacts.py`
closes the other half — it rebuilds every committed page from these same inputs
into a temporary directory and diffs it against the committed file, so a page
cannot silently fall behind the code. The only forgiven field is the
`Generated <date>` line, normalised in one place.

### Artifact weight

Every committed page carries a budget in `tests/test_page_weight.py`, just above
its current size, so growth is a decision rather than a surprise. Raise the
number here and in that file in the same commit, or trim the page:

| Artifact | Budget (bytes) |
|---|---|
| `examples/reports/dashboard.html` | 970,000 |
| `examples/reports/analytics-data.json` | 200,000 |

### The payload contract

Every payload a collector writes has a schema in
`src/llm_telemetry/schema/<tag>.schema.json`, and the collector validates the
payload before it writes it — a payload the page cannot read is never written.
The subset is deliberately small: `type`, `required`, `properties`, `items`
and `additionalProperties`, implemented by a stdlib validator
(`schema_check.py`) with no dependency and no network. A keyword the validator
does not implement is an error, not a silent no-op, so a schema can never stop
enforcing something quietly.

Two rules keep it from being too tight or too loose:

- `required` means *every payload we have seen has the key and the page reads
  it*. Fields only some records carry are typed when present, not required, so
  adding a field is never a breaking change and the schema does not fail on a
  legitimate collection.
- Numbers are `number`, never `integer`. JSON has one number type, and a field
  that holds `12` in one payload holds `12.4` in the next.

A schema is derived from *real* payloads, so its property names are data too: a
dict keyed by data — profile, model, provider or route names — becomes
`additionalProperties` rather than a list of pinned names, and
`examples/check_no_leaks.py` scans the schema directory for the same identity
patterns it applies to the samples.

Check it from both ends:

```bash
python3 -m llm_telemetry.schema_check   # the committed samples
node tests/check_schema.js              # the same samples, consumer side
```

`tools/gen_schemas.py` re-derives the schemas from the committed sample plus a
payload from a real run — its header documents the rules and why each one is
there:

```bash
CUR_OUT=/dir/with/fresh/payloads python3 tools/gen_schemas.py
```

### Choosing which profiles are read

Profiles are discovered under the agent home (`$LLM_TELEMETRY_AGENT_HOME`, else
`agent_home` in the config, else `~/.hermes`). The config narrows or extends
that list, never silently replaces it:

| config | result |
|---|---|
| no `profiles` key | every discovered profile |
| `"profiles": []` | none |
| `"profiles": [{"name": "x", "home": "..."}]` | `x` from config, plus every other discovered profile |
| `"exclude": ["scratch"]` | drops `scratch`; the only way to omit one |

The header shows `N profiles · M excluded · K unreadable`; click it for the
full list. An unreadable `state.db` is shown as a warning, not dropped.

Tests run the real built HTML in jsdom and assert on the rendered DOM — colour
distinctness, bar geometry, tooltip contents, tree structure. They exist
because several bugs here were invisible to unit tests and only showed up in
pixels: bars rendering `0x0` because an inline `<i>` ignores `width`, grey
0%-success bars indistinguishable from the track, a palette that reshuffled
whenever a new tool appeared.

`reports/` is gitignored — real telemetry contains chat titles and spend.
`examples/reports/` holds synthetic equivalents so a fresh clone renders
something, and `check_no_leaks.py` runs in CI to keep it that way.

## Licence

MIT
